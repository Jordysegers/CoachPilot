// Navigeren: de kaart rijdt met je mee over de busroute, met aanwijzingen per afslag (in beeld en gesproken).
// Werkt alleen met de app open en het scherm aan. Bij een verkeerde afslag rekent TomTom een nieuwe busroute uit.
import { setAudioModeAsync } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { StatusBar } from 'expo-status-bar';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, PSign } from '../components/ui';
import { useBus } from '../lib/bus';
import { bearing, between, cue, currentRoad, limitAt, maneuverIcon, navCamera, nextStep, pointAt, routeHeading, sayDist, showDist, snap, stepTitle, turnToward } from '../lib/navcore';
import { startNavGps } from '../lib/navgps';
import type { LatLng } from '../lib/ndw';
import { useSettings } from '../lib/settings';
import { C, FONT, R, T } from '../lib/theme';
import { busRoute, fmtClock, fmtDist, fmtDur, meters, navHandoff, type Route } from '../lib/tomtom';

// Kleuren zoals een navigatie-app: groene aanwijzing, blauwe route met donkere rand.
const GREEN = '#0E6B5C';
const GREEN2 = '#0A5348';
const BLUE = '#4A6CFF';
const BLUE_EDGE = '#2142D6';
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
  const [camHeading, setCamHeading] = useState(0);
  const [bgOk, setBgOk] = useState<boolean | null>(null);
  // Vloeiende weergave: de pijl en de camera schuiven 20 keer per seconde mee, tussen de GPS-metingen door.
  const disp = useRef({ p: null as LatLng | null, along: -1, heading: 0, speed: 0, cam: 0 });
  const fix = useRef<{ p: LatLng; along: number | null; speed: number; t: number; heading: number } | null>(null);
  const meSubs = useRef(new Set<(p: LatLng, rot: number) => void>()).current;
  const voice = useRef<string | undefined>(undefined);
  const [sat, setSat] = useState(false);
  const [follow, setFollow] = useState(true);
  const [muted, setMuted] = useState(false);
  const [rerouting, setRerouting] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [gpsErr, setGpsErr] = useState<string | null>(null);

  // Alles wat de GPS-callback nodig heeft, zonder telkens opnieuw te abonneren.
  const live = useRef({ route, idx: 1, offCount: 0, lastReroute: 0, said: new Map<number, Set<number>>(), muted, follow, arrived, last: null as LatLng | null, heading: 0, lastSay: null as { i: number; t: number } | null });
  live.current.route = route;
  live.current.muted = muted;
  live.current.follow = follow;
  live.current.arrived = arrived;
  const cfg = useRef({ key: tomtomKey, bus });
  cfg.current = { key: tomtomKey, bus };

  // Spreken: niet telkens afbreken (dat hapert), alleen voor de aanwijzing vlak bij de afslag.
  function say(text: string, now = false) {
    if (live.current.muted || !text) return;
    if (now) Speech.stop();
    Speech.speak(text, { language: 'nl-NL', voice: voice.current, rate: 1.0, pitch: 1.0 });
  }
  // De beste Nederlandse stem die op de telefoon staat (Verbeterd/Premium klinkt veel natuurlijker).
  useEffect(() => {
    Speech.getAvailableVoicesAsync()
      .then((vs) => {
        const nl = vs.filter((v) => /^nl[-_]NL/i.test(v.language));
        const rank = (q?: string) => (/premium/i.test(q || '') ? 2 : /enhanced/i.test(q || '') ? 1 : 0);
        nl.sort((a, b) => rank(String(b.quality)) - rank(String(a.quality)));
        voice.current = nl[0]?.identifier;
      })
      .catch(() => {});
  }, []);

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
      Speech.isSpeakingAsync()
        .then((busy) => !busy && say('Nieuwe route'))
        .catch(() => {});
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

  // Meteen inzoomen op je laatst bekende plek, in de richting van de route (niet wachten op de eerste GPS-meting).
  useEffect(() => {
    Location.getLastKnownPositionAsync()
      .then((loc) => {
        if (!loc || live.current.last) return;
        const p = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
        const r = live.current.route;
        const h = r ? routeHeading(r, snap(r, p, 1).along) ?? 0 : 0;
        live.current.heading = h;
        disp.current = { ...disp.current, p, heading: h, cam: h };
        setCamHeading(h);
        setPos(p);
        map.current?.setCamera(navCamera(p, h, 0));
      })
      .catch(() => {});
  }, []);

  // Eerste aanwijzing uitspreken zodra de route er is.
  const started = useRef(false);
  useEffect(() => {
    if (!route || started.current) return;
    started.current = true;
    const n = nextStep(route, 0);
    say(n ? `Route gestart. Over ${sayDist(n.dist)}, ${lowerFirst(n.step.text)}` : 'Route gestart');
  }, [route]); // eslint-disable-line react-hooks/exhaustive-deps

  // GPS volgen (in de eigen app ook met het scherm uit).
  useEffect(() => {
    let stopGps: (() => void) | null = null;
    let dead = false;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return setGpsErr('Geef de app toegang tot je locatie om te navigeren');
      const g = await startNavGps(onFix);
      if (dead) return g.stop();
      stopGps = g.stop;
      setBgOk(g.background);
    })();
    return () => {
      dead = true;
      stopGps?.();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function onFix(loc: Location.LocationObject) {
    const L = live.current;
    // Slechte metingen (bijv. tussen hoge gebouwen) overslaan, anders verspringt alles.
    if (loc.coords.accuracy != null && loc.coords.accuracy > 50 && L.last) return;
    const p = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
    const speed = Math.max(0, (loc.coords.speed || 0) * 3.6);
    const r = L.route;
    const s = r && !L.arrived ? snap(r, p, L.idx) : null;
    const onRoute = !!(r && s && s.off < 35);
    const rh = onRoute ? routeHeading(r!, s!.along) : null;
    if (rh != null) L.heading = rh;
    else if (loc.coords.heading != null && loc.coords.heading >= 0 && speed > 5) L.heading = loc.coords.heading;
    else if (L.last && meters(L.last, p) > 8) L.heading = bearing(L.last, p);
    L.last = p;
    fix.current = { p, along: onRoute ? s!.along : null, speed, t: Date.now(), heading: L.heading };
    setPos(onRoute ? pointAt(r!, s!.along) : p);
    if (!r || !s) return;

    L.idx = s.idx;
    setSt8({ ...s, speed });

    // Aangekomen?
    const total = r.cum[r.cum.length - 1] || 0;
    if (total - s.along < 30 || (to && meters(p, to) < 30)) {
      setArrived(true);
      say('Je bent aangekomen' + (navHandoff.name ? ' bij ' + navHandoff.name : ''), true);
      return;
    }

    // Van de route af: na vier goede metingen op meer dan 60 meter een nieuwe route (hooguit eens per 20 seconden).
    L.offCount = s.off > 60 ? L.offCount + 1 : 0;
    if (L.offCount >= 4 && Date.now() - L.lastReroute > 20000) {
      reroute(p);
      return;
    }

    // Aanwijzing uitspreken op het juiste moment.
    const n = nextStep(r, s.along);
    if (n && s.off < 50) {
      const set = L.said.get(n.i) || new Set<number>();
      L.said.set(n.i, set);
      const m = cue(n.dist, speed, set);
      if (m != null) {
        // Net al gezegd voor deze afslag (minder dan 12 s geleden)? Dan niet nog eens, en nooit een zin afbreken.
        const recent = L.lastSay && L.lastSay.i === n.i && Date.now() - L.lastSay.t < 12000;
        if (!(m <= 40 && recent)) {
          say(m <= 40 ? n.step.text : `Over ${sayDist(n.dist)}, ${lowerFirst(n.step.text)}`);
          L.lastSay = { i: n.i, t: Date.now() };
        }
      }
    }
  }

  // 20 keer per seconde: pijl en camera vloeiend naar de nieuwste positie, en tussen metingen door doorrijden.
  useEffect(() => {
    let lastCamState = 0;
    const id = setInterval(() => {
      const f = fix.current;
      const r = live.current.route;
      const D = disp.current;
      if (!f) return;
      let p: LatLng;
      let h: number;
      if (r && f.along != null && !live.current.arrived) {
        const dt = Math.min(Date.now() - f.t, 1500) / 1000;
        const target = f.along + (f.speed > 4 ? (f.speed / 3.6) * dt : 0);
        D.along = D.along < 0 || Math.abs(target - D.along) > 150 ? target : D.along + (target - D.along) * 0.2;
        p = pointAt(r, D.along);
        h = routeHeading(r, D.along) ?? f.heading;
      } else {
        D.along = -1;
        p = D.p ? { latitude: D.p.latitude + (f.p.latitude - D.p.latitude) * 0.2, longitude: D.p.longitude + (f.p.longitude - D.p.longitude) * 0.2 } : f.p;
        h = f.heading;
      }
      D.p = p;
      D.heading = turnToward(D.heading, h, 0.15);
      D.speed += (f.speed - D.speed) * 0.1;
      if (live.current.follow) {
        D.cam = D.heading;
        map.current?.setCamera(navCamera(p, D.heading, D.speed));
        if (Date.now() - lastCamState > 300) {
          lastCamState = Date.now();
          setCamHeading(Math.round(D.heading));
        }
      }
      meSubs.forEach((cb) => cb(p, D.heading - D.cam));
    }, 50);
    return () => clearInterval(id);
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
    const D = disp.current;
    if (D.p) map.current?.animateCamera(navCamera(D.p, D.heading, D.speed), { duration: 500 });
  }
  // Na zelf schuiven of draaien: weten hoe de kaart nu staat, zodat de pijlen goed blijven wijzen.
  function syncCam() {
    if (follow) return;
    map.current
      ?.getCamera()
      .then((c) => {
        disp.current.cam = c.heading || 0;
        setCamHeading(c.heading || 0);
      })
      .catch(() => {});
  }

  const total = route ? route.cum[route.cum.length - 1] || 1 : 1;
  const left = Math.max(0, total - st8.along);
  const leftSec = route ? route.seconds * (left / total) : 0;
  const n = route ? nextStep(route, st8.along) : null;
  const ahead = useMemo(() => (route ? [...(pos && st8.off < 35 ? [pos] : []), ...route.points.slice(st8.idx)] : []), [route, pos, st8.idx, st8.off]);
  const behind = useMemo(() => (route ? [...route.points.slice(0, st8.idx), ...(pos && st8.off < 35 ? [pos] : [])] : []), [route, pos, st8.idx, st8.off]);
  // De volgende afslag als witte pijl over de route, zoals bij Google Maps.
  const turn = route && n && n.dist < 1000 && !/ARRIVE|STRAIGHT|FOLLOW/.test(n.step.maneuver) ? between(route, n.step.at - 30, n.step.at + 25) : [];
  const turnDeg = turn.length > 1 ? bearing(turn[turn.length - 2], turn[turn.length - 1]) : 0;
  // Daarna: de aanwijzing die er vlak achteraan komt.
  const after = route && n ? route.steps[n.i + 1] : undefined;
  const showAfter = !!(after && n && after.at - n.step.at < 600 && !arrived);
  const limit = route ? limitAt(route, st8.idx) : null;
  const road = route ? currentRoad(route, st8.along) : '';
  const tooFast = limit != null && st8.speed > limit + 3;
  const rot = (deg: number) => `${(((deg - camHeading) % 360) + 360) % 360}deg`;
  const round = n && /ROUNDABOUT/.test(n.step.maneuver) ? (n.step.text.match(/(eerste|tweede|derde|vierde|vijfde) afslag/i)?.[0] || '') : '';

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="light" />
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={to ? { ...to, latitudeDelta: 0.4, longitudeDelta: 0.4 } : undefined}
        mapType={sat ? 'hybrid' : 'standard'}
        showsUserLocation={!pos}
        followsUserLocation={false}
        showsPointsOfInterests={false}
        showsBuildings={false}
        showsCompass={false}
        showsTraffic={false}
        pitchEnabled
        onPanDrag={() => follow && setFollow(false)}
        onRegionChangeComplete={syncCam}
      >
        {behind.length > 1 && <Polyline coordinates={behind} strokeColor="rgba(74,108,255,0.35)" strokeWidth={8} lineCap="round" lineJoin="round" />}
        {ahead.length > 1 && <Polyline coordinates={ahead} strokeColor={BLUE_EDGE} strokeWidth={14} lineCap="round" lineJoin="round" zIndex={1} />}
        {ahead.length > 1 && <Polyline coordinates={ahead} strokeColor={BLUE} strokeWidth={9} lineCap="round" lineJoin="round" zIndex={2} />}
        {turn.length > 1 && <Polyline coordinates={turn} strokeColor={BLUE_EDGE} strokeWidth={11} lineCap="round" lineJoin="round" zIndex={3} />}
        {turn.length > 1 && <Polyline coordinates={turn} strokeColor={C.white} strokeWidth={6} lineCap="round" lineJoin="round" zIndex={4} />}
        {turn.length > 1 && (
          <Marker coordinate={turn[turn.length - 1]} anchor={{ x: 0.5, y: 0.5 }} zIndex={5}>
            <View style={{ transform: [{ rotate: rot(turnDeg) }] }}>
              <View style={st.headEdge} />
              <View style={st.head} />
            </View>
          </Marker>
        )}
        {pos && <Me start={pos} subs={meSubs} />}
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
              <View style={st.manCol}>
                <Icon name={maneuverIcon(n.step.maneuver)} size={44} color={C.white} />
                <Text style={st.dist}>
                  {showDist(n.dist).replace(/ (m|km)$/, '')}
                  <Text style={st.unit}>{showDist(n.dist).endsWith('km') ? ' km' : ' m'}</Text>
                </Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.road} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {stepTitle(n.step)}
                </Text>
                {!!round && <Text style={st.instrTxt}>{round[0].toUpperCase() + round.slice(1)} op de rotonde</Text>}
              </View>
            </>
          ) : (
            <Text style={st.instrTxt}>Volg de route</Text>
          )}
        </View>
        {showAfter && after && (
          <View style={st.after}>
            <Text style={[T.bodyM, { color: C.white }]}>Daarna</Text>
            <Icon name={maneuverIcon(after.maneuver)} size={20} color={C.white} />
          </View>
        )}
        {bgOk === false && !arrived && (
          <View style={st.bgHint}>
            <Icon name="phone-portrait-outline" size={14} color={C.white} />
            <Text style={[T.meta, { color: C.white }]}>Houd de app open: met scherm uit stopt de navigatie hier</Text>
          </View>
        )}
        {st8.off > 50 && !rerouting && !arrived && (
          <View style={st.offBanner}>
            <Icon name="alert-circle" size={16} color={C.white} />
            <Text style={[T.smallM, { color: C.white }]}>Je rijdt niet op de route</Text>
          </View>
        )}
      </View>

      {/* knoppen rechts */}
      <View style={[st.side, { bottom: insets.bottom + 168 }]}>
        <Pressable onPress={() => setSat((v) => !v)} style={st.round} accessibilityRole="button" accessibilityLabel={sat ? 'Gewone kaart' : 'Satelliet'}>
          <Icon name={sat ? 'map-outline' : 'earth-outline'} size={22} color={C.ink} />
        </Pressable>
        <Pressable onPress={follow ? overview : recenter} style={st.round} accessibilityRole="button" accessibilityLabel={follow ? 'Hele route' : 'Volg mij'}>
          <Icon name={follow ? 'git-branch-outline' : 'navigate'} size={22} color={follow ? C.ink : BLUE_EDGE} />
        </Pressable>
        <Pressable onPress={() => setMuted((v) => !v)} style={[st.round, muted && { backgroundColor: '#FDECEC' }]} accessibilityRole="button" accessibilityLabel={muted ? 'Geluid aan' : 'Geluid uit'}>
          <Icon name={muted ? 'volume-mute' : 'volume-high'} size={22} color={muted ? C.danger : C.ink} />
        </Pressable>
      </View>

      {/* snelheid en straat */}
      {!arrived && (
        <View style={[st.speedBox, { bottom: insets.bottom + 96 }]} pointerEvents="none">
          {limit != null && (
            <View style={st.limit}>
              <Text style={st.limitTxt}>{limit}</Text>
            </View>
          )}
          <View style={{ alignItems: 'center', paddingHorizontal: 6 }}>
            <Text style={[st.speed, tooFast && { color: C.danger }]}>{st8.speed >= 3 ? Math.round(st8.speed) : '--'}</Text>
            <Text style={st.kmh}>km/u</Text>
          </View>
        </View>
      )}
      {!follow ? (
        <Pressable onPress={recenter} style={[st.recenter, { bottom: insets.bottom + 100 }]} accessibilityRole="button">
          <Icon name="navigate" size={18} color={BLUE_EDGE} />
          <Text style={[T.bodyM, { color: BLUE_EDGE }]}>Centreren</Text>
        </Pressable>
      ) : (
        !!road &&
        !arrived && (
          <View style={[st.roadPill, { bottom: insets.bottom + 104 }]} pointerEvents="none">
            <Text style={st.roadPillTxt} numberOfLines={1}>{road}</Text>
          </View>
        )
      )}

      {/* onderbalk */}
      <View style={[st.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <View style={{ flex: 1 }}>
          {arrived ? (
            <Text style={st.eta}>Aangekomen</Text>
          ) : (
            <>
              <Text style={[st.eta, route && route.delay < 300 && { color: C.ok }]}>{route ? fmtDur(leftSec) : '–'}</Text>
              <Text style={st.etaSub}>{route ? `${fmtDist(left)} · ${fmtClock(new Date(Date.now() + leftSec * 1000))}` : ''}</Text>
            </>
          )}
        </View>
        <Pressable onPress={confirmStop} style={({ pressed }) => [st.stop, arrived && { backgroundColor: C.accent }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={[T.bodyM, { color: C.white, fontFamily: FONT.sb }]}>{arrived ? 'Klaar' : 'Afsluiten'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Je eigen pijl: wordt los van de rest van het scherm 20 keer per seconde bijgewerkt. */
const Me = memo(function Me({ start, subs }: { start: LatLng; subs: Set<(p: LatLng, rot: number) => void> }) {
  const [s, setS] = useState({ p: start, rot: 0 });
  useEffect(() => {
    const cb = (p: LatLng, rot: number) => setS({ p, rot });
    subs.add(cb);
    return () => void subs.delete(cb);
  }, [subs]);
  return (
    <Marker coordinate={s.p} anchor={{ x: 0.5, y: 0.5 }} zIndex={10}>
      <View style={[st.me, { transform: [{ rotate: `${s.rot}deg` }] }]}>
        <View style={st.meArrow} />
      </View>
    </Marker>
  );
});

const st = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 12, gap: 8 },
  instr: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: GREEN, borderRadius: R.card, borderCurve: 'continuous', paddingHorizontal: 18, paddingVertical: 14, minHeight: 96, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  manCol: { alignItems: 'center', minWidth: 64 },
  dist: { fontFamily: FONT.sb, fontSize: 24, lineHeight: 28, color: C.white, fontVariant: ['tabular-nums'] },
  unit: { fontFamily: FONT.m, fontSize: 15, color: 'rgba(255,255,255,0.85)' },
  road: { fontFamily: FONT.sb, fontSize: 28, lineHeight: 34, color: C.white, letterSpacing: -0.3 },
  instrTxt: { fontFamily: FONT.m, fontSize: 16, lineHeight: 21, color: 'rgba(255,255,255,0.85)' },
  bgHint: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(16,24,40,0.75)', borderRadius: 14, paddingHorizontal: 10, height: 28 },
  after: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: GREEN2, borderRadius: 16, paddingHorizontal: 14, height: 40, marginTop: -4 },
  head: { position: 'absolute', left: 3, top: 3, width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderBottomWidth: 14, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: C.white },
  headEdge: { width: 0, height: 0, borderLeftWidth: 11, borderRightWidth: 11, borderBottomWidth: 19, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: BLUE_EDGE },
  me: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  meArrow: { width: 0, height: 0, marginTop: -3, borderLeftWidth: 9, borderRightWidth: 9, borderBottomWidth: 18, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: BLUE_EDGE },
  speedBox: { position: 'absolute', left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.white, borderRadius: 32, padding: 6, paddingRight: 10, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  limit: { width: 50, height: 50, borderRadius: 25, borderWidth: 5, borderColor: '#D7262E', backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  limitTxt: { fontFamily: FONT.sb, fontSize: 19, color: C.ink, fontVariant: ['tabular-nums'] },
  speed: { fontFamily: FONT.sb, fontSize: 19, lineHeight: 22, color: C.ink, fontVariant: ['tabular-nums'] },
  kmh: { fontFamily: FONT.m, fontSize: 11, lineHeight: 13, color: C.muted },
  roadPill: { position: 'absolute', alignSelf: 'center', maxWidth: '50%', backgroundColor: C.white, borderRadius: 18, paddingHorizontal: 14, height: 36, justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  roadPillTxt: { fontFamily: FONT.sb, fontSize: 15, color: BLUE_EDGE },
  recenter: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.white, borderRadius: 22, paddingHorizontal: 18, height: 44, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  offBanner: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.danger, borderRadius: 16, paddingHorizontal: 12, height: 32 },
  side: { position: 'absolute', right: 12, gap: 10 },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, paddingHorizontal: 20, paddingTop: 14, borderTopLeftRadius: R.card, borderTopRightRadius: R.card },
  eta: { fontFamily: FONT.sb, fontSize: 28, lineHeight: 34, color: C.ink, fontVariant: ['tabular-nums'] },
  etaSub: { fontFamily: FONT.m, fontSize: 15, lineHeight: 20, color: C.ink2, fontVariant: ['tabular-nums'] },
  stop: { height: 52, paddingHorizontal: 28, borderRadius: 26, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center' },
});
