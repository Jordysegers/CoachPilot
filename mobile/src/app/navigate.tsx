// Navigeren: de kaart rijdt met je mee over de busroute, met aanwijzingen per afslag (in beeld en gesproken).
// Werkt alleen met de app open en het scherm aan. Bij een verkeerde afslag rekent TomTom een nieuwe busroute uit.
import { setAudioModeAsync } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, PSign } from '../components/ui';
import { useBus } from '../lib/bus';
import { bearing, between, cue, maneuverIcon, navCamera, nextStep, sayDist, showDist, snap } from '../lib/navcore';
import type { LatLng } from '../lib/ndw';
import { useSettings } from '../lib/settings';
import { C, FONT, R, T } from '../lib/theme';
import { busRoute, fmtClock, fmtDist, fmtDur, meters, navHandoff, type Route } from '../lib/tomtom';

const DARK = '#1D2939';
const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

export default function Navigate() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { tomtomKey } = useSettings();
  const { bus } = useBus();
  const map = useRef<MapView>(null);
  const to = useRef<LatLng | null>(navHandoff.to).current;
  const name = navHandoff.name;
  const isPlace = useRef(!!navHandoff.place).current;
  const [route, setRoute] = useState<Route | null>(navHandoff.route);
  const [pos, setPos] = useState<LatLng | null>(null);
  const [st8, setSt8] = useState({ idx: 1, along: 0, off: 0, speed: 0 });
  const [follow, setFollow] = useState(true);
  const [muted, setMuted] = useState(false);
  const [rerouting, setRerouting] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [gpsErr, setGpsErr] = useState<string | null>(null);

  // Alles wat de GPS-callback nodig heeft, zonder telkens opnieuw te abonneren.
  const live = useRef({ route, idx: 1, offCount: 0, lastReroute: 0, said: new Map<number, Set<number>>(), muted, follow, arrived, last: null as LatLng | null, heading: 0 });
  live.current.route = route;
  live.current.muted = muted;
  live.current.follow = follow;
  live.current.arrived = arrived;
  const cfg = useRef({ key: tomtomKey, bus });
  cfg.current = { key: tomtomKey, bus };

  function say(text: string) {
    if (live.current.muted || !text) return;
    Speech.stop();
    Speech.speak(text, { language: 'nl-NL', rate: 1.0 });
  }

  // Geluid ook als de telefoon op stil staat, en muziek even zachter tijdens een aanwijzing.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' }).catch(() => {});
    return () => {
      Speech.stop();
      navHandoff.route = null;
    };
  }, []);

  async function reroute(from: LatLng) {
    const { key, bus: b } = cfg.current;
    if (!to || !key) return;
    live.current.lastReroute = Date.now();
    setRerouting(true);
    try {
      const r = await busRoute(key, from, to, b);
      live.current.idx = 1;
      live.current.offCount = 0;
      live.current.said = new Map();
      setRoute(r);
      say('Nieuwe route berekend');
    } catch {
      // Geen bereik of een fout: gewoon later opnieuw proberen.
    } finally {
      setRerouting(false);
    }
  }

  // Geen route meegekregen (bijv. na herstarten van de app): zelf uitrekenen.
  useEffect(() => {
    if (route || !to) return;
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
      .then((p) => reroute({ latitude: p.coords.latitude, longitude: p.coords.longitude }))
      .catch(() => setGpsErr('Je locatie bepalen lukte niet'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Eerste aanwijzing uitspreken zodra de route er is.
  const started = useRef(false);
  useEffect(() => {
    if (!route || started.current) return;
    started.current = true;
    const n = nextStep(route, 0);
    say(n ? `Route gestart. Over ${sayDist(n.dist)}, ${lowerFirst(n.step.text)}` : 'Route gestart');
  }, [route]); // eslint-disable-line react-hooks/exhaustive-deps

  // GPS volgen.
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return setGpsErr('Geef de app toegang tot je locatie om te navigeren');
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 3 }, (loc) => {
        const L = live.current;
        const p = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
        const speed = Math.max(0, (loc.coords.speed || 0) * 3.6);
        // Rijrichting: van de GPS als je rijdt, anders uit je laatste twee posities.
        if (loc.coords.heading != null && loc.coords.heading >= 0 && speed > 5) L.heading = loc.coords.heading;
        else if (L.last && meters(L.last, p) > 8) L.heading = bearing(L.last, p);
        L.last = p;
        setPos(p);
        const r = L.route;
        if (!r || L.arrived) return;

        const s = snap(r, p, L.idx);
        L.idx = s.idx;
        setSt8({ ...s, speed });

        // Aangekomen?
        const total = r.cum[r.cum.length - 1] || 0;
        if (total - s.along < 30 || (to && meters(p, to) < 30)) {
          setArrived(true);
          say('Je bent aangekomen' + (navHandoff.name ? ' bij ' + navHandoff.name : ''));
          return;
        }

        // Van de route af: na drie metingen op meer dan 50 meter een nieuwe route (hooguit eens per 20 seconden).
        L.offCount = s.off > 50 ? L.offCount + 1 : 0;
        if (L.offCount >= 3 && Date.now() - L.lastReroute > 20000) {
          reroute(p);
          return;
        }

        // Aanwijzing uitspreken op het juiste moment.
        const n = nextStep(r, s.along);
        if (n && s.off < 50) {
          const set = L.said.get(n.i) || new Set<number>();
          L.said.set(n.i, set);
          const m = cue(n.dist, speed, set);
          if (m != null) say(m <= 40 ? n.step.text : `Over ${sayDist(n.dist)}, ${lowerFirst(n.step.text)}`);
        }

        if (L.follow)
          map.current?.animateCamera(navCamera(p, L.heading, speed), { duration: 900 });
      });
    })();
    return () => sub?.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function stop() {
    Speech.stop();
    router.back();
  }
  function confirmStop() {
    if (arrived) return stop();
    Alert.alert('Navigatie stoppen?', undefined, [
      { text: 'Doorgaan', style: 'cancel' },
      { text: 'Stoppen', style: 'destructive', onPress: stop },
    ]);
  }
  function overview() {
    setFollow(false);
    if (route) map.current?.fitToCoordinates(route.points.slice(st8.idx - 1), { edgePadding: { top: 200, left: 40, right: 40, bottom: 160 }, animated: true });
  }
  function recenter() {
    setFollow(true);
    if (pos) map.current?.animateCamera(navCamera(pos, live.current.heading, st8.speed), { duration: 500 });
  }

  const total = route ? route.cum[route.cum.length - 1] || 1 : 1;
  const left = Math.max(0, total - st8.along);
  const leftSec = route ? route.seconds * (left / total) : 0;
  const n = route ? nextStep(route, st8.along) : null;
  const ahead = route ? [...(pos && st8.off < 50 ? [pos] : []), ...route.points.slice(st8.idx)] : [];
  const behind = route ? route.points.slice(0, st8.idx) : [];
  // De volgende afslag oplichten: 35 m ervoor tot 35 m erna, donker met een witte rand.
  const turn = route && n && n.dist < 1500 && !/ARRIVE|STRAIGHT|FOLLOW/.test(n.step.maneuver) ? between(route, n.step.at - 35, n.step.at + 35) : [];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="light" />
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={to ? { ...to, latitudeDelta: 0.4, longitudeDelta: 0.4 } : undefined}
        showsUserLocation
        showsPointsOfInterests={false}
        showsCompass={false}
        showsTraffic={false}
        pitchEnabled
        onPanDrag={() => follow && setFollow(false)}
      >
        {behind.length > 1 && <Polyline coordinates={behind} strokeColor="rgba(16,24,40,0.25)" strokeWidth={7} lineCap="round" />}
        {ahead.length > 1 && <Polyline coordinates={ahead} strokeColor={C.accent} strokeWidth={10} lineCap="round" lineJoin="round" />}
        {turn.length > 1 && <Polyline coordinates={turn} strokeColor={C.white} strokeWidth={16} lineCap="round" lineJoin="round" zIndex={3} />}
        {turn.length > 1 && <Polyline coordinates={turn} strokeColor={DARK} strokeWidth={9} lineCap="round" lineJoin="round" zIndex={4} />}
        {turn.length > 1 && (
          <Marker coordinate={turn[turn.length - 1]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={5}>
            <View style={st.turnEnd} />
          </Marker>
        )}
        {to &&
          (isPlace ? (
            <Marker coordinate={to} pinColor={C.accent} />
          ) : (
            <Marker coordinate={to} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
              <PSign size={34} />
            </Marker>
          ))}
      </MapView>

      {/* aanwijzing */}
      <View style={[st.top, { paddingTop: insets.top + 8 }]}>
        <View style={st.instr}>
          {gpsErr ? (
            <Text style={[st.instrTxt, { flex: 1 }]}>{gpsErr}</Text>
          ) : !route || rerouting ? (
            <>
              <ActivityIndicator color={C.white} />
              <Text style={st.instrTxt}>{rerouting ? 'Nieuwe route berekenen…' : 'Route laden…'}</Text>
            </>
          ) : arrived ? (
            <>
              <Icon name="flag" size={34} color={C.white} />
              <View style={{ flex: 1 }}>
                <Text style={st.dist}>Je bent er</Text>
                {!!name && <Text style={st.instrTxt} numberOfLines={1}>{name}</Text>}
              </View>
            </>
          ) : n ? (
            <>
              <Icon name={maneuverIcon(n.step.maneuver)} size={40} color={C.white} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.dist}>{showDist(n.dist)}</Text>
                <Text style={st.instrTxt} numberOfLines={2}>{n.step.text}</Text>
              </View>
            </>
          ) : (
            <Text style={st.instrTxt}>Volg de route</Text>
          )}
        </View>
        {st8.off > 50 && !rerouting && !arrived && (
          <View style={st.offBanner}>
            <Icon name="alert-circle" size={16} color={C.white} />
            <Text style={[T.smallM, { color: C.white }]}>Je rijdt niet op de route</Text>
          </View>
        )}
      </View>

      {/* knoppen rechts */}
      <View style={[st.side, { top: insets.top + 150 }]}>
        <Pressable onPress={() => setMuted((v) => !v)} style={st.round} accessibilityRole="button" accessibilityLabel={muted ? 'Geluid aan' : 'Geluid uit'}>
          <Icon name={muted ? 'volume-mute' : 'volume-high'} size={20} color={C.ink} />
        </Pressable>
        <Pressable onPress={follow ? overview : recenter} style={st.round} accessibilityRole="button" accessibilityLabel={follow ? 'Hele route' : 'Volg mij'}>
          <Icon name={follow ? 'map-outline' : 'navigate'} size={20} color={follow ? C.ink : C.accentText} />
        </Pressable>
      </View>

      {/* onderbalk */}
      <View style={[st.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <View style={{ flex: 1 }}>
          {arrived ? (
            <Text style={st.eta}>Aangekomen</Text>
          ) : (
            <>
              <Text style={st.eta}>{route ? fmtDur(leftSec) : '–'}</Text>
              <Text style={T.meta}>{route ? `${fmtDist(left)} · aankomst ${fmtClock(new Date(Date.now() + leftSec * 1000))}` : ''}</Text>
            </>
          )}
        </View>
        <Pressable onPress={confirmStop} style={({ pressed }) => [st.stop, arrived && { backgroundColor: C.accent }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={[T.bodyM, { color: C.white }]}>{arrived ? 'Klaar' : 'Stop'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 12, gap: 8 },
  instr: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: DARK, borderRadius: R.card, borderCurve: 'continuous', paddingHorizontal: 18, paddingVertical: 14, minHeight: 84 },
  dist: { fontFamily: FONT.sb, fontSize: 30, lineHeight: 36, color: C.white, fontVariant: ['tabular-nums'] },
  instrTxt: { fontFamily: FONT.m, fontSize: 16, lineHeight: 21, color: 'rgba(255,255,255,0.85)' },
  offBanner: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.danger, borderRadius: 16, paddingHorizontal: 12, height: 32 },
  turnEnd: { width: 14, height: 14, borderRadius: 7, backgroundColor: DARK, borderWidth: 3, borderColor: C.white },
  side: { position: 'absolute', right: 12, gap: 10 },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, paddingHorizontal: 20, paddingTop: 14, borderTopLeftRadius: R.card, borderTopRightRadius: R.card },
  eta: { fontFamily: FONT.sb, fontSize: 26, lineHeight: 32, color: C.ink, fontVariant: ['tabular-nums'] },
  stop: { height: 48, paddingHorizontal: 26, borderRadius: 24, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center' },
});
