// Waar naartoe? Eén scherm om een bestemming te kiezen: typ en kies, dan meteen de busroute.
// Leeg: favorieten en recente bestemmingen. Met tekst: parkings uit de app en adressen (TomTom of iOS).
import * as Location from 'expo-location';
import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, PSign, type IconName } from '../components/ui';
import { isStop, km, type Parking } from '../lib/domain';
import { useFavs, type Fav } from '../lib/favorites';
import { useParkings } from '../lib/parkings';
import { clearRecent, removeRecent, useRecent } from '../lib/recent';
import { useSettings } from '../lib/settings';
import { C, F, T } from '../lib/theme';
import { searchPlaces, type Place } from '../lib/tomtom';

type Pt = { lat: number; lon: number };
const norm = (s?: string) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const fmtKm = (d: number) => (d < 10 ? d.toFixed(1).replace('.', ',') : String(Math.round(d))) + ' km';

function go(p: { lat: number; lon: number; name: string }, isPlace: boolean) {
  Keyboard.dismiss();
  router.replace({ pathname: '/route', params: { lat: String(p.lat), lon: String(p.lon), name: p.name, ...(isPlace ? { place: '1' } : {}) } });
}

export default function Waar() {
  const insets = useSafeAreaInsets();
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [q, setQ] = useState('');
  const [me, setMe] = useState<Pt | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const { tomtomKey } = useSettings();
  const { parkings } = useParkings();
  const { favs } = useFavs();
  const recent = useRecent();

  useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 350); // na de animatie, anders hapert het toetsenbord
    (async () => {
      try {
        const p = await Location.getForegroundPermissionsAsync();
        if (!p.granted) return;
        const pos = (await Location.getLastKnownPositionAsync()) || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
        if (pos) setMe({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      } catch {}
    })();
    return () => clearTimeout(t);
  }, []);

  const term = q.trim();
  const hits = useMemo(() => {
    const n = norm(term);
    if (n.length < 2) return [];
    return parkings
      .filter((p) => norm(p.name).includes(n) || norm(p.city).includes(n) || norm(p.address).includes(n))
      .map((p) => ({ p, d: me ? km(me, p) : null }))
      .sort((a, b) => (a.d ?? 0) - (b.d ?? 0))
      .slice(0, 5);
  }, [parkings, term, me]);

  useEffect(() => {
    if (term.length < 3) {
      setPlaces([]);
      setBusy(false);
      return;
    }
    let live = true;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const near = me ? { latitude: me.lat, longitude: me.lon } : { latitude: 52.1, longitude: 5.3 };
        let list: Place[];
        if (tomtomKey) list = await searchPlaces(tomtomKey, term, near);
        else {
          const g = await Location.geocodeAsync(term);
          list = g.slice(0, 3).map((x, i) => ({ id: 'g' + i, name: term, sub: 'Adres', lat: x.latitude, lon: x.longitude, kind: 'address' as const }));
        }
        if (live) setPlaces(list);
      } catch {
        if (live) setPlaces([]);
      } finally {
        if (live) setBusy(false);
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [term, tomtomKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const empty = term.length < 2;
  const nearest = useMemo(() => (me ? parkings.map((p) => ({ p, d: km(me, p) })).sort((a, b) => a.d - b.d).slice(0, 3) : []), [me, parkings]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[st.top, { paddingTop: insets.top > 30 ? 16 : insets.top + 12 }]}>
        <View style={st.grab} />
        <View style={st.bar}>
          <View style={st.field}>
            <Icon name="search" size={18} color={C.muted} />
            <TextInput
              ref={input}
              value={q}
              onChangeText={setQ}
              placeholder="Plaats, adres of parking"
              placeholderTextColor={C.muted}
              returnKeyType="search"
              autoCorrect={false}
              clearButtonMode="while-editing"
              style={st.input}
              accessibilityLabel="Bestemming"
            />
            {busy && <ActivityIndicator size="small" color={C.muted} />}
          </View>
          <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button">
            <Text style={st.cancel}>Annuleer</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        {empty ? (
          <>
            {favs.length > 0 && (
              <>
                <Head title="Favorieten" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, paddingHorizontal: 16 }}>
                  {favs.slice(0, 12).map((f) => (
                    <FavBubble key={(f.pid || f.id) + f.lat} f={f} />
                  ))}
                </ScrollView>
              </>
            )}

            {recent.length > 0 && (
              <>
                <Head title="Recent" more="Wis" onMore={clearRecent} />
                <View style={st.group}>
                  {recent.map((r, i) => (
                    <Row
                      key={r.id + i}
                      icon="time-outline"
                      title={r.name}
                      sub={r.sub}
                      last={i === recent.length - 1}
                      onPress={() => go(r, r.sub !== 'Parking')}
                      onRemove={() => removeRecent(r)}
                    />
                  ))}
                </View>
              </>
            )}

            {nearest.length > 0 && (
              <>
                <Head title="Parkings dichtbij" />
                <View style={st.group}>
                  {nearest.map(({ p, d }, i) => (
                    <ParkRow key={p.id} p={p} d={d} last={i === nearest.length - 1} />
                  ))}
                </View>
              </>
            )}

            {!favs.length && !recent.length && !nearest.length && <Text style={[T.small, st.hint]}>Typ een plaats, adres of de naam van een parking. De route houdt rekening met de hoogte, lengte en het gewicht van je bus.</Text>}
          </>
        ) : (
          <>
            {hits.length > 0 && (
              <>
                <Head title="Parkings" />
                <View style={st.group}>
                  {hits.map(({ p, d }, i) => (
                    <ParkRow key={p.id} p={p} d={d} last={i === hits.length - 1} />
                  ))}
                </View>
              </>
            )}
            {places.length > 0 && (
              <>
                <Head title="Plaatsen en adressen" />
                <View style={st.group}>
                  {places.map((p, i) => (
                    <Row
                      key={p.id + i}
                      icon={p.kind === 'area' ? 'business-outline' : p.kind === 'poi' ? 'flag-outline' : 'location-outline'}
                      title={p.name}
                      sub={[p.sub, me ? fmtKm(km(me, p)) : ''].filter(Boolean).join(' · ')}
                      last={i === places.length - 1}
                      onPress={() => go(p, true)}
                    />
                  ))}
                </View>
              </>
            )}
            {!busy && term.length >= 3 && !hits.length && !places.length && <Text style={[T.small, st.hint]}>Niets gevonden voor “{term}”. Probeer een plaatsnaam of postcode.</Text>}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Head({ title, more, onMore }: { title: string; more?: string; onMore?: () => void }) {
  return (
    <View style={st.head}>
      <Text style={st.headT}>{title}</Text>
      {more && (
        <Pressable onPress={onMore} hitSlop={8} accessibilityRole="button">
          <Text style={st.more}>{more}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Row({ icon, title, sub, last, onPress, onRemove }: { icon: IconName; title: string; sub?: string; last: boolean; onPress: () => void; onRemove?: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.raised }]} accessibilityRole="button" accessibilityHint="Bereken de busroute">
      <View style={st.ico}>
        <Icon name={icon} size={18} color={C.ink2} />
      </View>
      <View style={[st.rowIn, !last && st.line]}>
        <View style={{ flex: 1 }}>
          <Text style={st.rowT} numberOfLines={1}>{title}</Text>
          {!!sub && <Text style={T.meta} numberOfLines={1}>{sub}</Text>}
        </View>
        {onRemove ? (
          <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${title} uit recent halen`}>
            <Icon name="close" size={18} color={C.muted} />
          </Pressable>
        ) : (
          <Icon name="arrow-forward" size={16} color={C.muted} />
        )}
      </View>
    </Pressable>
  );
}

function ParkRow({ p, d, last }: { p: Parking; d: number | null; last: boolean }) {
  return (
    <Pressable onPress={() => go(p, false)} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.raised }]} accessibilityRole="button" accessibilityHint="Bereken de busroute">
      <View style={st.ico}>
        <PSign size={28} stop={isStop(p)} />
      </View>
      <View style={[st.rowIn, !last && st.line]}>
        <View style={{ flex: 1 }}>
          <Text style={st.rowT} numberOfLines={1}>{p.name}</Text>
          <Text style={T.meta} numberOfLines={1}>{[p.city, d != null ? fmtKm(d) : ''].filter(Boolean).join(' · ')}</Text>
        </View>
        <Icon name="arrow-forward" size={16} color={C.muted} />
      </View>
    </Pressable>
  );
}

function FavBubble({ f }: { f: Fav }) {
  return (
    <Pressable onPress={() => go(f, !f.pid)} style={({ pressed }) => [st.fav, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`Route naar ${f.name}`}>
      <View style={st.favDot}>{f.pid ? <PSign size={30} /> : <Icon name="star" size={22} color={C.accent} />}</View>
      <Text style={st.favT} numberOfLines={1}>{f.name}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  top: { backgroundColor: C.bg, paddingHorizontal: 16, paddingBottom: 8 },
  grab: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 12, marginTop: -8 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 12, borderRadius: 12, borderCurve: 'continuous', backgroundColor: C.raised },
  input: { flex: 1, ...F.r, fontSize: 17, color: C.ink, height: 44 },
  cancel: { ...F.r, fontSize: 17, color: C.accent },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 24, paddingBottom: 8 },
  headT: { ...F.sb, fontSize: 20, color: C.ink },
  more: { ...F.r, fontSize: 15, color: C.accent },
  group: { marginHorizontal: 16, backgroundColor: C.card, borderRadius: 12, borderCurve: 'continuous', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12 },
  ico: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
  rowIn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, marginLeft: 12, paddingRight: 14, paddingVertical: 8 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowT: { ...F.r, fontSize: 17, color: C.ink },
  hint: { paddingHorizontal: 24, paddingTop: 28, textAlign: 'center' },
  fav: { width: 68, alignItems: 'center', gap: 6 },
  favDot: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  favT: { ...F.r, fontSize: 12, color: C.ink2, maxWidth: 68 },
});
