// Parkeren: kaart met alle busparkings als P-borden, zoeken, filters, eigen locatie
// en onderaan de parkings die nu in beeld zijn.
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Keyboard, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import MapView, { Marker, Polygon, Polyline, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabOverlap } from '../../lib/tabbar';
import { LimitSign } from '../../components/LimitSign';
import { Chip, Glass, Icon, PSign, type IconName } from '../../components/ui';
import { BUS_DEFAULT, busLine, euroLabel, useBus } from '../../lib/bus';
import { fmtLimit, inPolygon, LIMIT_NL, limitHits, loadLimits, loadZones, useNdw, zoneEnds, zoneFuture, zoneOk, type LatLng, type Zone } from '../../lib/ndw';
import { fmtDur, incidents as loadIncidents, INCIDENT, reach as loadReach, type Incident } from '../../lib/tomtom';
import { COUNTRIES_NL, FILTER_SVC, fmtKm, isStop, kindOf, km, SVC, type Parking } from '../../lib/domain';
import { useParkings } from '../../lib/parkings';
import { useSettings } from '../../lib/settings';
import { C, FONT, R, shadowFloat, T } from '../../lib/theme';

const START: Region = { latitude: 51.9, longitude: 5.3, latitudeDelta: 4.5, longitudeDelta: 4.5 };

const norm = (s?: string) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const tab = useTabOverlap();
  const map = useRef<MapView>(null);
  const [sat, setSat] = useState(false);
  const { parkings, closureOf, ratingOf } = useParkings();
  const { tomtomKey } = useSettings(); // tekent ook opnieuw als beheerders voorzieningen aanpassen
  const { bus } = useBus();
  // Kaartlagen
  const [panel, setPanel] = useState(false);
  const [traffic, setTraffic] = useState(false);
  const [zonesOn, setZonesOn] = useState(false);
  const [signsOn, setSignsOn] = useState(false);
  const [askReach, setAskReach] = useState(false);
  const [reach, setReach] = useState<{ min: number; poly: LatLng[] } | null>(null);
  const [reachBusy, setReachBusy] = useState(false);
  const [selZone, setSelZone] = useState<Zone | null>(null);
  const [selInc, setSelInc] = useState<Incident | null>(null);
  const [incs, setIncs] = useState<Incident[]>([]);
  const zones = useNdw(zonesOn, loadZones);
  // Een tik op een zone kan ook als tik op de kaart doorkomen; die negeren we even.
  const overlayTap = useRef(0);
  const limits = useNdw(signsOn, loadLimits);
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const [filters, setFilters] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [region, setRegion] = useState<Region>(START);
  const [me, setMe] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const shown = useMemo(
    () =>
      parkings.filter(
        (p) => filters.every((f) => (p.svc || []).includes(f)) && (!reach || inPolygon({ latitude: p.lat, longitude: p.lon }, reach.poly)),
      ),
    [parkings, filters, reach],
  );

  // Borden die voor jouw bus gelden, alleen ingezoomd en in beeld (anders wordt de kaart te druk).
  const signs = useMemo(() => {
    if (!signsOn || !limits.data || region.latitudeDelta > 0.12) return [];
    const b = bus || BUS_DEFAULT;
    const h = region.latitudeDelta / 2, w = region.longitudeDelta / 2;
    return limits.data
      .filter((it) => Math.abs(it[0] - region.latitude) < h && Math.abs(it[1] - region.longitude) < w && limitHits(it, b))
      .slice(0, 150);
  }, [signsOn, limits.data, region, bus]);

  // Verkeersmeldingen van TomTom voor het gebied in beeld (max. ~10.000 km²), even wachten na het schuiven.
  useEffect(() => {
    if (!traffic || !tomtomKey || region.latitudeDelta > 0.8) {
      setIncs([]);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      const h = region.latitudeDelta / 2, w = region.longitudeDelta / 2;
      loadIncidents(tomtomKey, { minLat: region.latitude - h, maxLat: region.latitude + h, minLon: region.longitude - w, maxLon: region.longitude + w })
        .then((list) => live && setIncs(list.filter((x) => INCIDENT[x.cat]).slice(0, 120)))
        .catch(() => {});
    }, 600);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [traffic, tomtomKey, region]);

  async function startReach(min: number) {
    setAskReach(false);
    setPanel(false);
    if (!tomtomKey) return Alert.alert('TomTom is nog niet gekoppeld', 'Een beheerder voegt de sleutel toe in Beheer › Koppelingen.');
    setReachBusy(true);
    try {
      let from = me;
      if (!from) {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') throw new Error('Geef de app toegang tot je locatie');
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        from = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setMe(from);
      }
      const poly = await loadReach(tomtomKey, { latitude: from.lat, longitude: from.lon }, min, bus);
      setReach({ min, poly });
      setSel(null);
      setTimeout(() => map.current?.fitToCoordinates(poly, { edgePadding: { top: 80, left: 24, right: 24, bottom: 140 }, animated: true }), 200);
    } catch (e: any) {
      Alert.alert('Bereik berekenen lukte niet', e?.message || String(e));
    } finally {
      setReachBusy(false);
    }
  }

  // Parkings in beeld, dichtstbijzijnde (bij jou of bij het midden van de kaart) eerst.
  const inView = useMemo(() => {
    if (reach) {
      const from = me || { lat: region.latitude, lon: region.longitude };
      return shown.map((p) => ({ p, d: km(from, p) })).sort((a, b) => a.d - b.d).slice(0, 30);
    }
    if (region.latitudeDelta > 3) return [];
    const from = me || { lat: region.latitude, lon: region.longitude };
    return shown
      .filter((p) => Math.abs(p.lat - region.latitude) < region.latitudeDelta / 2 && Math.abs(p.lon - region.longitude) < region.longitudeDelta / 2)
      .map((p) => ({ p, d: km(from, p) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 20);
  }, [shown, region, me, reach]);

  const hits = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return [];
    return parkings.filter((p) => norm(p.name).includes(n) || norm(p.city).includes(n) || norm(p.address).includes(n)).slice(0, 12);
  }, [parkings, q]);
  const selected = sel ? parkings.find((p) => p.id === sel) : undefined;

  function closeSearch() {
    Keyboard.dismiss();
    setFocus(false);
  }

  function goTo(p: Parking) {
    closeSearch();
    setSel(p.id);
    map.current?.animateToRegion({ latitude: p.lat, longitude: p.lon, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 400);
  }

  async function locate() {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setMe({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      map.current?.animateToRegion({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, latitudeDelta: 0.3, longitudeDelta: 0.3 }, 400);
    } finally {
      setLocating(false);
    }
  }

  const toggle = (k: string) => setFilters((f) => (f.includes(k) ? f.filter((x) => x !== k) : [...f, k]));
  const showResults = focus && q.trim().length > 0;

  return (
    <View style={{ flex: 1 }} onLayout={tab.onLayout}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={START}
        showsUserLocation={!!me}
        showsPointsOfInterests={false}
        showsTraffic={traffic}
        mapType={sat ? 'hybrid' : 'standard'}
        onPress={() => {
          if (Date.now() - overlayTap.current < 400) return;
          closeSearch();
          setSel(null);
          setSelZone(null);
          setSelInc(null);
          setPanel(false);
        }}
        onRegionChangeComplete={setRegion}
        mapPadding={{ top: insets.top + 104, bottom: tab.overlap + (selected || selZone || selInc ? 260 : 96), left: 0, right: 0 }}
      >
        {reach && <Polygon coordinates={reach.poly} fillColor="rgba(191,85,33,0.10)" strokeColor="rgba(191,85,33,0.85)" strokeWidth={2} />}
        {zonesOn &&
          zones.data?.map((z) =>
            z.polys.map((q, i) => (
              <Polygon
                key={z.id + i}
                coordinates={q.outer}
                holes={q.holes}
                tappable
                onPress={(e) => {
                  e.stopPropagation();
                  overlayTap.current = Date.now();
                  setSel(null);
                  setSelInc(null);
                  setSelZone(z);
                }}
                fillColor={selZone?.id === z.id ? 'rgba(124,58,237,0.30)' : zoneFuture(z) ? 'rgba(124,58,237,0.08)' : 'rgba(124,58,237,0.18)'}
                strokeColor="rgba(109,40,217,0.9)"
                strokeWidth={selZone?.id === z.id ? 3 : 1.5}
              />
            )),
          )}
        {selInc && selInc.line.length > 1 && <Polyline coordinates={selInc.line} strokeColor={C.danger} strokeWidth={6} lineCap="round" zIndex={3} />}
        {incs.map((x) => (
          <Marker
            key={'i' + x.id}
            coordinate={x.at}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false}
            zIndex={4}
            onPress={(e) => {
              e.stopPropagation();
              setSel(null);
              setSelZone(null);
              setSelInc(x);
            }}
            accessibilityLabel={INCIDENT[x.cat]?.[0]}
          >
            <View style={[st.inc, { backgroundColor: x.cat === 8 ? '#7F1D1D' : x.cat === 9 || x.cat === 7 ? '#C2410C' : C.danger }]}>
              <Icon name={(INCIDENT[x.cat]?.[1] || 'warning') as IconName} size={13} color={C.white} />
            </View>
          </Marker>
        ))}
        {signs.map((it) => (
          <Marker
            key={'s' + it.join('|')}
            coordinate={{ latitude: it[0], longitude: it[1] }}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false}
            zIndex={3}
            onPress={(e) => {
              e.stopPropagation();
              Alert.alert(
                `${LIMIT_NL[it[2]]} ${fmtLimit(it)}`,
                `Voertuigen ${it[2] === 'h' ? 'hoger' : it[2] === 't' ? 'zwaarder' : 'langer'} dan ${fmtLimit(it)} mogen hier niet door.${it[4] ? '\n' + it[4] : ''}\n\nBron: NDW verkeersborden`,
              );
            }}
          >
            <LimitSign it={it} size={28} />
          </Marker>
        ))}
        {shown.map((p) => {
          const closed = !!closureOf(p);
          const on = p.id === sel;
          return (
            <Marker
              key={p.id + (on ? '-on' : '') + (closed ? '-x' : '')}
              coordinate={{ latitude: p.lat, longitude: p.lon }}
              onPress={(e) => {
                e.stopPropagation();
                closeSearch();
                setSel(p.id);
              }}
              tracksViewChanges={false}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={on ? 10 : 1}
              accessibilityLabel={p.name}
            >
              <PSign size={on ? 36 : 26} stop={isStop(p)} closed={closed} ring={on} />
            </Marker>
          );
        })}
      </MapView>

      {!focus && (
        <Pressable
          style={[st.layer, { top: insets.top + 120 }]}
          onPress={() => {
            setPanel((v) => !v);
            setAskReach(false);
          }}
          accessibilityLabel="Kaartlagen"
          accessibilityRole="button"
        >
          <Glass style={st.iconBtn} interactive float>
            {reachBusy || zones.busy || limits.busy ? (
              <ActivityIndicator color={C.accent} />
            ) : (
              <Icon name={panel ? 'close' : 'layers-outline'} size={20} color={traffic || zonesOn || signsOn || sat ? C.accentText : C.ink} />
            )}
          </Glass>
        </Pressable>
      )}
      {!focus && panel && (
        <View style={[st.panelPos, { top: insets.top + 176 }]}>
          <Glass style={st.panel} float>
            {askReach ? (
              <View style={{ gap: 10 }}>
                <Text style={T.bodyM}>Hoe lang mag je nog rijden?</Text>
                <View style={st.minWrap}>
                  {[30, 60, 90, 120, 180, 270].map((m) => (
                    <Pressable key={m} onPress={() => startReach(m)} style={({ pressed }) => [st.minBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                      <Text style={T.smallM}>{Math.floor(m / 60)}:{String(m % 60).padStart(2, '0')}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={T.meta}>Met actueel verkeer en jouw busafmetingen. Bron: TomTom</Text>
              </View>
            ) : (
              <>
                <LayerRow icon="earth-outline" label="Satelliet" on={sat} onChange={setSat} />
                <LayerRow icon="car-outline" label="Verkeer" sub={tomtomKey ? 'Drukte en meldingen' : 'Drukte'} on={traffic} onChange={setTraffic} />
                <LayerRow icon="leaf-outline" label="Milieuzones" sub={zones.err ? 'Laden lukte niet' : 'Paarse zones voor bussen'} on={zonesOn} onChange={setZonesOn} />
                <LayerRow icon="warning-outline" label="Borden voor mijn bus" sub={limits.err ? 'Laden lukte niet' : 'Hoogte, gewicht en lengte'} on={signsOn} onChange={setSignsOn} />
                <Pressable onPress={() => setAskReach(true)} style={({ pressed }) => [st.reachBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                  <Icon name="timer-outline" size={18} color={C.white} />
                  <Text style={[T.smallM, { color: C.white }]}>Waar kom ik nog?</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/bus')} style={st.busLink} accessibilityRole="button">
                  <Icon name="bus" size={15} color={C.sign} />
                  <Text style={[T.meta, { flex: 1, color: C.ink2 }]} numberOfLines={1}>
                    {bus ? busLine(bus) : 'Vul Mijn bus in'}
                  </Text>
                  <Icon name="chevron-forward" size={14} color={C.muted} />
                </Pressable>
              </>
            )}
          </Glass>
        </View>
      )}

      {/* zoeken + filters */}
      <View style={[st.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={st.searchRow}>
          <Glass style={st.search} float>
            <Icon name="search" />
            <TextInput
              value={q}
              onChangeText={setQ}
              onFocus={() => setFocus(true)}
              placeholder="Zoek parking of plaats"
              placeholderTextColor={C.muted}
              style={st.searchInput}
              returnKeyType="search"
              clearButtonMode="while-editing"
              accessibilityLabel="Zoek parking of plaats"
            />
            {focus && (
              <Pressable onPress={closeSearch} hitSlop={8} accessibilityRole="button">
                <Text style={[T.smallM, { color: C.accentText }]}>Annuleer</Text>
              </Pressable>
            )}
          </Glass>
          {!focus && (
            <Pressable
              onPress={() =>
                router.push({ pathname: '/parking/edit', params: region.latitudeDelta < 0.5 ? { lat: String(region.latitude), lon: String(region.longitude) } : {} })
              }
              accessibilityLabel="Parking doorgeven"
              accessibilityRole="button"
            >
              <Glass style={st.iconBtn} interactive float>
                <Icon name="add" size={22} color={C.ink} />
              </Glass>
            </Pressable>
          )}
          {!focus && (
            <Pressable onPress={locate} accessibilityLabel="Toon mijn locatie" accessibilityRole="button">
              <Glass style={st.iconBtn} interactive float>
                <Icon name={me ? 'navigate' : 'navigate-outline'} size={20} color={me ? C.accentText : C.ink} />
              </Glass>
            </Pressable>
          )}
        </View>

        {showResults ? (
          <View style={st.results}>
            {hits.length ? (
              <FlatList
                keyboardShouldPersistTaps="handled"
                data={hits}
                keyExtractor={(p) => p.id}
                ItemSeparatorComponent={() => <View style={st.sep} />}
                renderItem={({ item: p }) => (
                  <Pressable style={({ pressed }) => [st.hit, pressed && { backgroundColor: C.raised }]} onPress={() => goTo(p)}>
                    <PSign size={28} stop={isStop(p)} closed={!!closureOf(p)} />
                    <View style={{ flex: 1 }}>
                      <Text style={T.bodyM} numberOfLines={1}>{p.name}</Text>
                      <Text style={T.meta} numberOfLines={1}>
                        {[p.city, COUNTRIES_NL[p.country || ''] || p.country].filter(Boolean).join(', ')}
                      </Text>
                    </View>
                  </Pressable>
                )}
              />
            ) : (
              <View style={{ padding: 16, gap: 4 }}>
                <Text style={T.bodyM}>Geen parkings gevonden</Text>
                <Text style={T.small}>Probeer een plaatsnaam, zoals Utrecht of Praag</Text>
              </View>
            )}
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
            {FILTER_SVC.filter((k) => SVC[k]).map((k) => (
              <Chip key={k} floating label={SVC[k][0]} icon={SVC[k][1]} on={filters.includes(k)} onPress={() => toggle(k)} />
            ))}
          </ScrollView>
        )}
        {!focus && reach && (
          <Glass style={st.banner} float>
            <Icon name="timer-outline" size={16} color={C.accentText} />
            <Text style={[T.smallM, { flex: 1 }]} numberOfLines={1}>
              Binnen {fmtDur(reach.min * 60)} rijden · {shown.length} {shown.length === 1 ? 'parking' : 'parkings'}
            </Text>
            <Pressable onPress={() => setReach(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Bereik wissen">
              <Icon name="close" size={18} color={C.ink2} />
            </Pressable>
          </Glass>
        )}
        {!focus && !reach && signsOn && limits.data && region.latitudeDelta > 0.12 && (
          <Glass style={st.banner} float>
            <Icon name="search-outline" size={16} color={C.ink2} />
            <Text style={[T.small, { flex: 1 }]}>Zoom verder in om de borden te zien</Text>
          </Glass>
        )}
      </View>

      {/* onderkant: geselecteerde parking, of de parkings in beeld */}
      {!focus &&
        (selZone ? (
          <ZoneCard z={selZone} />
        ) : selInc ? (
          <IncidentCard x={selInc} />
        ) : selected ? (
          <SelectedCard p={selected} />
        ) : (
          <View style={[st.bottom, { bottom: tab.overlap + 10 }]} pointerEvents="box-none">
            {inView.length ? (
              <FlatList
                horizontal
                data={inView}
                keyExtractor={(x) => x.p.id}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
                snapToInterval={232}
                decelerationRate="fast"
                renderItem={({ item: { p, d } }) => {
                  const r = ratingOf(p.id);
                  return (
                    <Pressable style={({ pressed }) => [pressed && { opacity: 0.85 }]} onPress={() => goTo(p)}>
                      <Glass style={st.mini} interactive float>
                      <PSign size={32} stop={isStop(p)} closed={!!closureOf(p)} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={T.smallM} numberOfLines={1}>{p.name}</Text>
                        <Text style={T.meta} numberOfLines={1}>
                          {fmtKm(d)}
                          {r.n ? ` · ★ ${r.avg.toFixed(1).replace('.', ',')}` : ''}
                        </Text>
                      </View>
                      </Glass>
                    </Pressable>
                  );
                }}
              />
            ) : (
              <Glass style={st.hint} float>
                <Icon name={region.latitudeDelta > 3 ? 'search-outline' : 'information-circle-outline'} size={16} />
                <Text style={T.small}>
                  {reach
                    ? 'Geen parkings binnen bereik'
                    : region.latitudeDelta > 3
                    ? `Zoom in of zoek een plaats · ${shown.length} parkings`
                    : filters.length
                      ? 'Geen parkings met deze voorzieningen in beeld'
                      : 'Geen parkings in beeld'}
                </Text>
              </Glass>
            )}
          </View>
        ))}
    </View>
  );

  function ZoneCard({ z }: { z: Zone }) {
    const ok = zoneOk(z, bus);
    const ends = zoneEnds(z);
    const d = (s?: string) => (s ? new Date(s).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
    return (
      <View style={[st.cardPos, { bottom: tab.overlap + 10 }]}>
        <Glass style={st.card} float>
          <View style={st.cardTop}>
            <View style={[st.zIcon]}>
              <Icon name="leaf" size={22} color={C.white} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[T.bodyM, { fontFamily: FONT.sb }]}>Milieuzone {z.town}</Text>
              <Text style={T.meta}>{zoneFuture(z) ? 'Gaat in op ' + d(z.from) : 'Paarse zone · nu van kracht'}</Text>
            </View>
            <Pressable onPress={() => setSelZone(null)} hitSlop={10} style={st.close} accessibilityRole="button" accessibilityLabel="Sluiten">
              <Icon name="close" size={18} color={C.ink2} />
            </Pressable>
          </View>
          <View style={[st.verdict, { backgroundColor: ok === false ? C.dangerSoft : ok ? '#E8F6EC' : C.raised }]}>
            <Icon name={ok === false ? 'close-circle' : ok ? 'checkmark-circle' : 'help-circle'} size={18} color={ok === false ? C.danger : ok ? C.ok : C.ink2} />
            <Text style={[T.small, { flex: 1, color: C.ink }]}>
              {ok === false
                ? `Jouw bus (${euroLabel(bus?.euro)}) mag er niet in zonder ontheffing van de gemeente.`
                : ok
                  ? `Jouw bus (${euroLabel(bus?.euro)}) mag erin.`
                  : 'Vul je euroklasse in bij Mijn bus, dan zie je of je erin mag.'}
            </Text>
          </View>
          <View style={{ gap: 4 }}>
            <View style={st.rowGap}>
              <Icon name="bus-outline" size={15} color={C.ink2} />
              <Text style={[T.small, { flex: 1 }]}>Dieselbussen vanaf Euro {z.min}, elektrisch altijd</Text>
            </View>
            {ends && (
              <View style={st.rowGap}>
                <Icon name="calendar-outline" size={15} color={C.ink2} />
                <Text style={[T.small, { flex: 1 }]}>Deze regel geldt t/m {d(ends)}</Text>
              </View>
            )}
          </View>
          <View style={st.acts}>
            {!bus?.euro && bus?.euro !== 0 && (
              <Pressable onPress={() => router.push('/bus')} style={({ pressed }) => [st.act, st.actMain, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Icon name="bus" size={16} color={C.white} />
                <Text style={[T.smallM, { color: C.white }]}>Mijn bus</Text>
              </Pressable>
            )}
            <Pressable onPress={() => Linking.openURL(z.url || 'https://www.milieuzones.nl/autobussen').catch(() => {})} style={({ pressed }) => [st.act, pressed && { opacity: 0.7 }]} accessibilityRole="link">
              <Text style={T.smallM}>Alle regels</Text>
              <Icon name="open-outline" size={15} color={C.ink} />
            </Pressable>
          </View>
          <Text style={T.meta}>Bron: NDW en milieuzones.nl</Text>
        </Glass>
      </View>
    );
  }

  function IncidentCard({ x }: { x: Incident }) {
    const [label, ic] = INCIDENT[x.cat] || ['Verkeersmelding', 'warning'];
    return (
      <View style={[st.cardPos, { bottom: tab.overlap + 10 }]}>
        <Glass style={st.card} float>
          <View style={st.cardTop}>
            <View style={[st.zIcon, { backgroundColor: x.cat === 8 ? '#7F1D1D' : C.danger }]}>
              <Icon name={ic as IconName} size={22} color={C.white} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[T.bodyM, { fontFamily: FONT.sb }]} numberOfLines={2}>
                {x.road ? x.road + ' · ' : ''}
                {label}
              </Text>
              <Text style={T.meta} numberOfLines={2}>{x.where || x.title}</Text>
            </View>
            <Pressable onPress={() => setSelInc(null)} hitSlop={10} style={st.close} accessibilityRole="button" accessibilityLabel="Sluiten">
              <Icon name="close" size={18} color={C.ink2} />
            </Pressable>
          </View>
          {x.title !== label && <Text style={T.small}>{x.title}</Text>}
          <View style={{ gap: 4 }}>
            {x.delay >= 60 && (
              <View style={st.rowGap}>
                <Icon name="time-outline" size={15} color={C.danger} />
                <Text style={[T.small, { flex: 1, color: C.danger }]}>{fmtDur(x.delay)} vertraging</Text>
              </View>
            )}
            {!!x.until && (
              <View style={st.rowGap}>
                <Icon name="calendar-outline" size={15} color={C.ink2} />
                <Text style={[T.small, { flex: 1 }]}>
                  Verwacht tot {new Date(x.until).toLocaleString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
            )}
          </View>
          <Text style={T.meta}>Bron: TomTom</Text>
        </Glass>
      </View>
    );
  }

  function SelectedCard({ p }: { p: Parking }) {
    const c = closureOf(p);
    const r = ratingOf(p.id);
    const svc = (p.svc || []).filter((k) => SVC[k] && k !== 'parkeren');
    // Adres alleen als het iets toevoegt (vaak is de naam al de straat).
    const low = (x?: string) => (x || '').trim().toLowerCase();
    const addr = p.address && !low(p.name).includes(low(p.address)) && !low(p.address).includes(low(p.name)) ? p.address : '';
    const facts = ([
      ['location-outline', addr],
      ['bus-outline', p.spots ? `${p.spots} plekken` : ''],
      ['resize-outline', p.maxh ? 'max. ' + p.maxh : ''],
      ['cash-outline', p.price || ''],
      ['time-outline', p.hours || ''],
    ] as const).filter(([, t]) => !!t);
    const route = () => router.push({ pathname: '/route', params: { lat: String(p.lat), lon: String(p.lon), name: p.name } });
    const street = () =>
      Linking.openURL(`comgooglemaps://?center=${p.lat},${p.lon}&mapmode=streetview`).catch(() =>
        Linking.openURL(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p.lat},${p.lon}`).catch(() => {}),
      );
    return (
      <View style={[st.cardPos, { bottom: tab.overlap + 10 }]}>
        <Glass style={st.card} float>
          <Pressable onPress={() => router.push(`/parking/${p.id}`)} style={st.cardTop} accessibilityRole="button" accessibilityHint="Opent de details">
            <PSign size={44} stop={isStop(p)} closed={!!c} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[T.bodyM, { fontFamily: FONT.sb }]} numberOfLines={2}>{p.name}</Text>
              <Text style={T.meta} numberOfLines={1}>
                {kindOf(p)}
                {p.city ? ' · ' + p.city : ''}
                {me ? ' · ' + fmtKm(km(me, p)) : ''}
              </Text>
              {r.n > 0 && (
                <View style={[st.rowGap, { gap: 4 }]} accessibilityLabel={`${r.avg.toFixed(1)} sterren uit ${r.n} beoordelingen`}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Icon key={i} name={r.avg >= i - 0.25 ? 'star' : r.avg >= i - 0.75 ? 'star-half' : 'star-outline'} size={13} color={C.star} />
                  ))}
                  <Text style={[T.meta, { color: C.ink, marginLeft: 2 }]}>{r.avg.toFixed(1).replace('.', ',')}</Text>
                  <Text style={T.meta}>({r.n})</Text>
                </View>
              )}
            </View>
            <Pressable onPress={() => setSel(null)} hitSlop={10} style={st.close} accessibilityRole="button" accessibilityLabel="Sluiten">
              <Icon name="close" size={18} color={C.ink2} />
            </Pressable>
          </Pressable>

          {c && (
            <View style={st.closed}>
              <Icon name="alert-circle" size={16} color={C.danger} />
              <Text style={[T.small, { color: C.danger, flex: 1 }]} numberOfLines={2}>
                {[c.type === 'perm' ? 'Gesloten' : 'Tijdelijk gesloten', c.reason, c.until && c.type !== 'perm' ? 't/m ' + c.until : ''].filter(Boolean).join(' · ')}
              </Text>
            </View>
          )}

          {facts.length > 0 && (
            <View style={{ gap: 4 }}>
              {facts.map(([ic, t]) => (
                <View key={ic} style={st.rowGap}>
                  <Icon name={ic} size={15} color={C.ink2} />
                  <Text style={[T.small, { flex: 1 }]} numberOfLines={1}>{t}</Text>
                </View>
              ))}
            </View>
          )}

          {svc.length > 0 && (
            <View style={st.svcWrap}>
              {svc.slice(0, 6).map((k) => (
                <View key={k} style={st.svc}>
                  <Icon name={SVC[k][1]} size={14} color={C.ink2} />
                  <Text style={[T.meta, { color: C.ink }]}>{SVC[k][0]}</Text>
                </View>
              ))}
              {svc.length > 6 && <Text style={[T.meta, { alignSelf: 'center' }]}>+{svc.length - 6}</Text>}
            </View>
          )}

          <View style={st.acts}>
            <Pressable onPress={route} style={({ pressed }) => [st.act, st.actMain, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Icon name="navigate" size={16} color={C.white} />
              <Text style={[T.smallM, { color: C.white }]}>Route</Text>
            </Pressable>
            <Pressable onPress={street} style={({ pressed }) => [st.act, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <Icon name="walk-outline" size={16} color={C.ink} />
              <Text style={T.smallM}>Street View</Text>
            </Pressable>
            <Pressable onPress={() => router.push(`/parking/${p.id}`)} style={({ pressed }) => [st.act, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <Text style={T.smallM}>Details</Text>
              <Icon name="chevron-forward" size={16} color={C.ink} />
            </Pressable>
          </View>
        </Glass>
      </View>
    );
  }
}

function LayerRow({ icon, label, sub, on, onChange }: { icon: IconName; label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!on)} style={st.lrow} accessibilityRole="switch" accessibilityState={{ checked: on }}>
      <Icon name={icon} size={18} color={on ? C.accentText : C.ink2} />
      <View style={{ flex: 1 }}>
        <Text style={T.smallM}>{label}</Text>
        {!!sub && <Text style={T.meta} numberOfLines={1}>{sub}</Text>}
      </View>
      <Switch value={on} onValueChange={onChange} trackColor={{ true: C.accent }} style={{ transform: [{ scale: 0.8 }] }} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  panelPos: { position: 'absolute', right: 16, width: 268 },
  panel: { borderRadius: R.card, borderCurve: 'continuous', padding: 12, gap: 4 },
  lrow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  reachBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 40, borderRadius: 20, backgroundColor: C.accent, marginTop: 6 },
  busLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 10, paddingHorizontal: 2 },
  minWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  minBtn: { width: 70, height: 40, borderRadius: 20, backgroundColor: 'rgba(20,22,31,0.06)', alignItems: 'center', justifyContent: 'center' },
  banner: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 20, paddingHorizontal: 14, height: 40 },
  inc: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.white },
  zIcon: { width: 44, height: 44, borderRadius: 12, borderCurve: 'continuous', backgroundColor: '#6D28D9', alignItems: 'center', justifyContent: 'center' },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  top: { position: 'absolute', left: 0, right: 0, top: 0, gap: 8 },
  searchRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 24, paddingHorizontal: 16, height: 48 },
  searchInput: { flex: 1, height: 48, fontSize: 16, fontFamily: 'PlusJakartaSans_400Regular', color: C.ink },
  layer: { position: 'absolute', right: 16 },
  iconBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  results: { marginHorizontal: 16, backgroundColor: C.card, borderRadius: R.card, borderCurve: 'continuous', maxHeight: 360, overflow: 'hidden', ...shadowFloat },
  hit: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginLeft: 56 },
  bottom: { position: 'absolute', left: 0, right: 0 },
  mini: { width: 224, height: 64, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: R.card, borderCurve: 'continuous', paddingHorizontal: 12 },
  hint: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 20, paddingHorizontal: 14, height: 40 },
  cardPos: { position: 'absolute', left: 16, right: 16 },
  card: { gap: 12, borderRadius: R.card, borderCurve: 'continuous', padding: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(20,22,31,0.06)', alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  closed: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FCE8E6', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  svcWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  svc: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 8, borderRadius: 13, backgroundColor: 'rgba(20,22,31,0.06)' },
  acts: { flexDirection: 'row', gap: 8 },
  act: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 20, backgroundColor: 'rgba(20,22,31,0.06)' },
  actMain: { backgroundColor: C.accent },
  cardRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  svcDot: { width: 28, height: 28, borderRadius: R.tag, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
});
