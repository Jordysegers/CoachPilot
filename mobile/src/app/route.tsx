// Busroute: TomTom rekent de route uit met de afmetingen en het gewicht van jouw bus, inclusief actueel verkeer.
// Daarna controleren we de route op milieuzones en verkeersborden (NDW) en tonen we files en afsluitingen.
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polygon, Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LimitSign } from '../components/LimitSign';
import { Button, Icon, PSign, type IconName } from '../components/ui';
import { BUS_DEFAULT, busLine, euroLabel, n1, useBus } from '../lib/bus';
import { openNavigation } from '../lib/nav';
import { addRecent } from '../lib/recent';
import { insideS100, loadS100, S100_FINE, type S100, CLOSURE_NL, loadClosures, loadRoads, routeUsesRoad, type Closure, distToSeg, fmtLimit, inZone, LIMIT_NL, limitHits, loadLimits, loadZones, zoneOk, type LatLng, type Limit, type Zone } from '../lib/ndw';
import { useSettings } from '../lib/settings';
import { C, FONT, R, T } from '../lib/theme';
import { busRoute, fmtClock, fmtDist, fmtDur, navHandoff, type Route, type TrafficPart } from '../lib/tomtom';

const KIND: Record<TrafficPart['kind'], [string, IconName]> = {
  JAM: ['File', 'car'],
  ROAD_WORK: ['Wegwerkzaamheden', 'construct'],
  ROAD_CLOSURE: ['Afsluiting', 'close-circle'],
  OTHER: ['Vertraging', 'time'],
};

export default function RouteScreen() {
  const insets = useSafeAreaInsets();
  const { lat, lon, name, place } = useLocalSearchParams<{ lat: string; lon: string; name?: string; place?: string }>();
  const to = useMemo(() => ({ latitude: Number(lat), longitude: Number(lon) }), [lat, lon]);
  const { tomtomKey } = useSettings();
  const { bus, ready } = useBus();
  const map = useRef<MapView>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [step, setStep] = useState('Je locatie bepalen…');
  const [zones, setZones] = useState<Zone[]>([]);
  const [limits, setLimits] = useState<Limit[]>([]);
  const [run, setRun] = useState(0);
  const [s100, setS100] = useState<S100 | null>(null);

  useEffect(() => {
    if (name) addRecent({ id: lat + ',' + lon, name, sub: place ? '' : 'Parking', lat: Number(lat), lon: Number(lon), kind: place ? 'address' : 'poi' });
    loadZones().then(setZones).catch(() => {});
    loadLimits().then(setLimits).catch(() => {});
    loadS100().then(setS100).catch(() => {});
  }, []);

  useEffect(() => {
    if (!ready || !tomtomKey) return;
    let live = true;
    setErr(null);
    setRoute(null);
    (async () => {
      try {
        setStep('Je locatie bepalen…');
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') throw new Error('Geef de app toegang tot je locatie om een route te berekenen');
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!live) return;
        setStep('Route berekenen voor jouw bus…');
        const r = await busRoute(tomtomKey, { latitude: pos.coords.latitude, longitude: pos.coords.longitude }, to, bus);
        if (!live) return;
        setRoute(r);
        setTimeout(() => map.current?.fitToCoordinates(r.points, { edgePadding: { top: 48, left: 40, right: 40, bottom: 48 }, animated: true }), 300);
      } catch (e: any) {
        if (live) setErr(e?.message || 'Route berekenen lukte niet');
      }
    })();
    return () => {
      live = false;
    };
  }, [ready, tomtomKey, to, run]); // eslint-disable-line react-hooks/exhaustive-deps

  // Controles op de route: milieuzones en borden die voor jouw bus gelden.
  const check = useMemo(() => {
    if (!route) return null;
    const pts = route.points;
    const crossed = zones.filter((z) => pts.some((p, i) => i % 3 === 0 && inZone(p, z)));
    const b = bus || BUS_DEFAULT;
    const box = pts.reduce((a, p) => [Math.min(a[0], p.latitude), Math.min(a[1], p.longitude), Math.max(a[2], p.latitude), Math.max(a[3], p.longitude)], [90, 180, -90, -180]);
    const near = limits.filter((it) => limitHits(it, b) && it[0] > box[0] - 0.001 && it[0] < box[2] + 0.001 && it[1] > box[1] - 0.001 && it[1] < box[3] + 0.001);
    const signs = near.filter((it) => {
      const p = { latitude: it[0], longitude: it[1] };
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], c = pts[i];
        if (Math.abs(a.latitude - p.latitude) > 0.01 && Math.abs(c.latitude - p.latitude) > 0.01) continue;
        if (distToSeg(p, a, c) < 30) return true;
      }
      return false;
    });
    // Amsterdam: zware touringcars niet binnen de S100 (de corridor en de ring zelf mogen wel).
    const ams = !!s100 && b.t > 7.5 && box[0] < 52.4 && box[2] > 52.35 && box[1] < 4.94 && box[3] > 4.87 && pts.some((p) => p.latitude > 52.355 && p.latitude < 52.395 && insideS100(p, s100));
    return { crossed, near: signs, ams };
  }, [route, zones, limits, bus, s100]);

  // Alleen borden op een weg die je route echt rijdt: koppel elk bord aan zijn wegvak (NWB) en vergelijk.
  // Geslotenverklaringen (C1, C7a, C12) halen we op rond het begin en het eind van de route (daar zitten de steden).
  const [verified, setVerified] = useState<{ signs: Limit[]; closures: Closure[] } | null>(null);
  useEffect(() => {
    setVerified(null);
    if (!route || !check) return;
    let live = true;
    (async () => {
      const pts = route.points;
      const total = route.cum[route.cum.length - 1] || 0;
      const ends = pts.filter((_, i) => route.cum[i] < 4000 || route.cum[i] > total - 4000);
      const box = (list: LatLng[]): [number, number, number, number] =>
        list.reduce((a, p) => [Math.min(a[0], p.latitude), Math.min(a[1], p.longitude), Math.max(a[2], p.latitude), Math.max(a[3], p.longitude)], [90, 180, -90, -180] as [number, number, number, number]);
      const startPts = pts.filter((_, i) => route.cum[i] < 4000), endPts = pts.filter((_, i) => route.cum[i] > total - 4000);
      const boxes = [startPts, endPts].filter((l) => l.length).map((l) => {
        const b = box(l);
        return [b[0] - 0.003, b[1] - 0.005, b[2] + 0.003, b[3] + 0.005] as [number, number, number, number];
      });
      const closuresAll = (await Promise.all(boxes.map((b) => loadClosures(b).catch(() => [] as Closure[])))).flat();
      const near = (c: { lat: number; lon: number }) =>
        ends.some((p, i) => i > 0 && distToSeg({ latitude: c.lat, longitude: c.lon }, ends[i - 1], p) < 30);
      const closures = closuresAll.filter(near);
      const items = [
        ...check.near.map((it) => ({ wvk: Number(it[5]) || 0, lat: it[0], lon: it[1] })),
        ...closures.map((c) => ({ wvk: c.wvk, lat: c.lat, lon: c.lon })),
      ];
      const roads = await loadRoads(items);
      const uses = (wvk: number, lat: number, lon: number) => {
        const r = wvk ? roads.get(wvk) : null;
        return !!r && routeUsesRoad(pts, r, { latitude: lat, longitude: lon });
      };
      const seen = new Set<string>();
      const once = (k: string) => (seen.has(k) ? false : (seen.add(k), true));
      if (!live) return;
      setVerified({
        signs: check.near.filter((it) => uses(Number(it[5]) || 0, it[0], it[1]) && once(it[2] + it[3] + it[5])),
        closures: closures.filter((c) => uses(c.wvk, c.lat, c.lon) && once(c.code + c.wvk)),
      });
    })().catch(() => live && setVerified({ signs: [], closures: [] }));
    return () => {
      live = false;
    };
  }, [route, check]);

  const busOf = bus || BUS_DEFAULT;
  const traffic = (route?.traffic || []).filter((x) => x.delay >= 60 || x.kind === 'ROAD_CLOSURE');

  if (!tomtomKey)
    return (
      <View style={[st.center, { paddingBottom: insets.bottom + 24 }]}>
        <Icon name="map-outline" size={32} color={C.muted} />
        <Text style={[T.h3, { textAlign: 'center' }]}>TomTom is nog niet gekoppeld</Text>
        <Text style={[T.small, { textAlign: 'center' }]}>Een beheerder voegt de TomTom-sleutel toe in Beheer › Koppelingen. Tot die tijd kun je navigeren met een andere app.</Text>
        <Button title="Navigeer met andere app" icon="navigate" onPress={() => openNavigation(to.latitude, to.longitude)} />
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <MapView ref={map} style={{ flex: 1 }} initialRegion={{ ...to, latitudeDelta: 1.2, longitudeDelta: 1.2 }} showsUserLocation showsPointsOfInterests={false} showsTraffic={false}>
        {check?.crossed.map((z) =>
          z.polys.map((p, i) => (
            <Polygon key={z.id + i} coordinates={p.outer} holes={p.holes} fillColor="rgba(124,58,237,0.14)" strokeColor="rgba(109,40,217,0.8)" strokeWidth={1.5} />
          )),
        )}
        {route && <Polyline coordinates={route.points} strokeColor={C.accent} strokeWidth={6} lineCap="round" lineJoin="round" />}
        {route &&
          traffic.map((x, i) => (
            <Polyline key={i} coordinates={route.points.slice(x.from, x.to + 1)} strokeColor={x.kind === 'ROAD_CLOSURE' ? '#7F1D1D' : C.danger} strokeWidth={6} lineCap="round" zIndex={2} />
          ))}
        {verified?.closures.map((c, i) => (
          <Marker key={'c' + i} coordinate={{ latitude: c.lat, longitude: c.lon }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={st.c1} />
          </Marker>
        ))}
        {verified?.signs.map((it, i) => (
          <Marker key={'s' + i} coordinate={{ latitude: it[0], longitude: it[1] }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <LimitSign it={it} size={30} />
          </Marker>
        ))}
        {place ? (
          <Marker coordinate={to} pinColor={C.accent} zIndex={5} />
        ) : (
          <Marker coordinate={to} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={5}>
            <PSign size={32} />
          </Marker>
        )}
      </MapView>

      <ScrollView style={st.sheet} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24 }}>
        {!!name && (
          <Text style={T.meta} numberOfLines={1}>
            Naar {name}
          </Text>
        )}
        {err ? (
          <View style={{ gap: 12 }}>
            <View style={st.warn}>
              <Icon name="alert-circle" size={18} color={C.danger} />
              <Text style={[T.small, { flex: 1, color: C.ink }]}>{err}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Opnieuw" kind="soft" onPress={() => setRun((n) => n + 1)} style={{ flex: 1 }} />
              <Button title="Andere app" icon="navigate" onPress={() => openNavigation(to.latitude, to.longitude)} style={{ flex: 1 }} />
            </View>
          </View>
        ) : !route ? (
          <View style={st.loading}>
            <ActivityIndicator color={C.accent} />
            <Text style={T.small}>{step}</Text>
          </View>
        ) : (
          <>
            <View style={st.sumRow}>
              <Text style={st.big}>{fmtDur(route.seconds)}</Text>
              <Text style={[T.body, { color: C.ink2 }]}>
                {fmtDist(route.meters)} · aankomst {fmtClock(route.arrival)}
              </Text>
            </View>
            {route.delay >= 60 ? (
              <Text style={[T.smallM, { color: C.danger }]}>{fmtDur(route.delay)} vertraging door verkeer, al meegerekend</Text>
            ) : (
              <Text style={[T.small, { color: C.ok }]}>Geen noemenswaardige vertraging</Text>
            )}

            <Pressable onPress={() => router.push('/bus')} style={({ pressed }) => [st.busRow, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <Icon name="bus" size={16} color={C.sign} />
              <Text style={[T.small, { flex: 1 }]} numberOfLines={2}>
                {bus ? 'Berekend voor jouw bus: ' + busLine(bus) : 'Berekend voor een gewone touringcar (' + busLine(BUS_DEFAULT) + '). Vul Mijn bus in.'}
              </Text>
              <Icon name="chevron-forward" size={16} color={C.muted} />
            </Pressable>

            {/* milieuzones */}
            {check?.crossed.map((z) => {
              const ok = zoneOk(z, bus);
              return (
                <Item
                  key={z.id}
                  icon="leaf"
                  tone={ok === false ? 'bad' : ok ? 'ok' : 'warn'}
                  title={`Milieuzone ${z.town}`}
                  text={
                    ok === false
                      ? `Dieselbussen vanaf Euro ${z.min}. Jouw bus (${euroLabel(bus?.euro)}) heeft een ontheffing nodig.`
                      : ok
                        ? `Jouw bus (${euroLabel(bus?.euro)}) mag erin.`
                        : `Dieselbussen vanaf Euro ${z.min}. Vul je euroklasse in bij Mijn bus om dit te controleren.`
                  }
                />
              );
            })}

            {check?.ams && (
              <Item
                icon="ban"
                tone="bad"
                title="Binnen de S100 in Amsterdam"
                text={`Je route gaat de binnenstad in. Zonder ontheffing is dat verboden voor bussen boven 7,5 ton: ${S100_FINE} boete. Kies een bestemming of parking buiten de ring.`}
              />
            )}

            {/* files en afsluitingen */}
            {traffic.map((x, i) => (
              <Item
                key={'t' + i}
                icon={KIND[x.kind][1]}
                tone={x.kind === 'ROAD_CLOSURE' ? 'bad' : 'warn'}
                title={KIND[x.kind][0] + (x.delay >= 60 ? ` · +${fmtDur(x.delay)}` : '')}
                text={x.speed ? `Gemiddeld ${Math.round(x.speed)} km/u op dit stuk` : 'Op je route'}
              />
            ))}

            {/* borden en afsluitingen op de route zelf */}
            {!verified ? (
              <View style={st.loading}>
                <ActivityIndicator color={C.muted} />
                <Text style={T.small}>Borden op je route controleren…</Text>
              </View>
            ) : (
              <>
                {verified.signs.map((it, i) => (
                  <Item
                    key={'v' + i}
                    icon="warning"
                    tone="bad"
                    title={`Op je route: ${LIMIT_NL[it[2]].toLowerCase()} ${fmtLimit(it)}`}
                    text={`${it[4] || 'Onbekende straat'}. Jouw bus is ${it[2] === 'h' ? n1(busOf.h) + ' m hoog' : it[2] === 't' ? n1(busOf.t) + ' t' : n1(busOf.l) + ' m lang'}. Controleer ter plaatse of het bord voor jouw rijstrook geldt.`}
                  />
                ))}
                {verified.closures.map((c, i) => (
                  <Item
                    key={'k' + i}
                    icon="remove-circle"
                    tone="bad"
                    title={`Op je route: ${CLOSURE_NL[c.code].toLowerCase()}`}
                    text={[[c.road, c.town].filter(Boolean).join(', '), ...c.texts].filter(Boolean).join(' · ')}
                  />
                ))}
                {!verified.signs.length && !verified.closures.length && (
                  <Text style={[T.small, { color: C.ok }]}>Geen borden voor hoogte, gewicht, lengte of afsluiting op je route gevonden</Text>
                )}
              </>
            )}

            <Button
              title="Start navigatie"
              icon="navigate"
              onPress={() => {
                navHandoff.route = route;
                navHandoff.to = to;
                navHandoff.name = name || '';
                navHandoff.place = !!place;
                router.push('/navigate');
              }}
            />
            <Button title="Navigeer met andere app" kind="soft" onPress={() => openNavigation(to.latitude, to.longitude)} />
            <Text style={T.meta}>De navigatie werkt alleen met de app open; het scherm blijft aan. Apple Kaarten, Google Maps en Waze rekenen met een personenauto. Route en verkeer: TomTom. Zones en borden: NDW.</Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Item({ icon, tone, title, text }: { icon: IconName; tone: 'ok' | 'warn' | 'bad'; title: string; text: string }) {
  const c = tone === 'ok' ? C.ok : tone === 'bad' ? C.danger : C.gold;
  const bg = tone === 'ok' ? '#E8F6EC' : tone === 'bad' ? C.dangerSoft : C.goldSoft;
  return (
    <View style={[st.item, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={c} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={T.smallM}>{title}</Text>
        <Text style={T.small}>{text}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, backgroundColor: C.bg },
  sheet: { maxHeight: '50%', backgroundColor: C.card, borderTopLeftRadius: R.card, borderTopRightRadius: R.card, marginTop: -16 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  sumRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' },
  big: { fontFamily: FONT.sb, fontSize: 28, lineHeight: 34, color: C.ink, fontVariant: ['tabular-nums'] },
  busRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.raised, borderRadius: R.tag, paddingHorizontal: 12, paddingVertical: 10 },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.dangerSoft, borderRadius: R.tag, padding: 12 },
  c1: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.white, borderWidth: 3.5, borderColor: '#D7262E' },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: R.tag, padding: 12 },
});
