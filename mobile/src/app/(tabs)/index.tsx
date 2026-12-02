// Parkeren: kaart met alle busparkings, zoeken, filters en je eigen locatie.
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip, Icon, Stars } from '../../components/ui';
import { COUNTRIES_NL, FILTER_SVC, isStop, kindOf, SVC, type Parking } from '../../lib/domain';
import { useParkings } from '../../lib/parkings';
import { C, shadow } from '../../lib/theme';

const START: Region = { latitude: 51.9, longitude: 5.3, latitudeDelta: 4.5, longitudeDelta: 4.5 };

const norm = (s?: string) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const { parkings, closureOf, ratingOf } = useParkings();
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const [filters, setFilters] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [hasLoc, setHasLoc] = useState(false);

  const shown = useMemo(
    () => parkings.filter((p) => filters.every((f) => (p.svc || []).includes(f))),
    [parkings, filters],
  );
  const hits = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return [];
    return parkings
      .filter((p) => norm(p.name).includes(n) || norm(p.city).includes(n) || norm(p.address).includes(n))
      .slice(0, 12);
  }, [parkings, q]);
  const selected = sel ? parkings.find((p) => p.id === sel) : undefined;

  function goTo(p: Parking) {
    Keyboard.dismiss();
    setFocus(false);
    setSel(p.id);
    map.current?.animateToRegion({ latitude: p.lat - 0.004, longitude: p.lon, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 450);
  }

  async function locate() {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      setHasLoc(true);
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      map.current?.animateToRegion(
        { latitude: pos.coords.latitude, longitude: pos.coords.longitude, latitudeDelta: 0.25, longitudeDelta: 0.25 },
        500,
      );
    } finally {
      setLocating(false);
    }
  }

  const toggle = (k: string) => setFilters((f) => (f.includes(k) ? f.filter((x) => x !== k) : [...f, k]));

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={START}
        showsUserLocation={hasLoc}
        showsPointsOfInterests={false}
        onPress={() => setSel(null)}
        mapPadding={{ top: insets.top + 110, bottom: selected ? 150 : 0, left: 0, right: 0 }}
      >
        {shown.map((p) => {
          const closed = !!closureOf(p);
          const on = p.id === sel;
          return (
            <Marker
              key={p.id + (on ? '-on' : '') + (closed ? '-x' : '')}
              coordinate={{ latitude: p.lat, longitude: p.lon }}
              onPress={(e) => {
                e.stopPropagation();
                setSel(p.id);
              }}
              tracksViewChanges={false}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={on ? 10 : 1}
            >
              <View style={[st.pin, on && st.pinOn, closed && { backgroundColor: C.muted }]}>
                <Icon name={isStop(p) ? 'bus' : closed ? 'close' : 'car'} size={on ? 18 : 15} color={on ? C.yellowInk : '#fff'} />
              </View>
            </Marker>
          );
        })}
      </MapView>

      {/* zoeken + filters */}
      <View style={[st.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={st.searchRow}>
          <View style={st.search}>
            <Icon name="search" color={C.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              onFocus={() => setFocus(true)}
              placeholder="Zoek parking, stad of adres"
              placeholderTextColor={C.muted}
              style={st.searchInput}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
          </View>
          <Pressable style={st.iconBtn} onPress={locate} accessibilityLabel="Mijn locatie">
            <Icon name={locating ? 'hourglass-outline' : 'navigate'} size={20} color={hasLoc ? '#1A73E8' : C.ink} />
          </Pressable>
        </View>

        {focus && hits.length > 0 && (
          <View style={st.results}>
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={hits}
              keyExtractor={(p) => p.id}
              renderItem={({ item: p }) => (
                <Pressable style={st.hit} onPress={() => goTo(p)}>
                  <View style={st.hitIc}>
                    <Icon name={isStop(p) ? 'bus-outline' : 'car-outline'} color={C.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={st.hitT} numberOfLines={1}>{p.name}</Text>
                    <Text style={st.hitS} numberOfLines={1}>
                      {[p.city, COUNTRIES_NL[p.country || ''] || p.country].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Pressable>
              )}
            />
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips} keyboardShouldPersistTaps="handled">
          {FILTER_SVC.map((k) => (
            <Chip key={k} label={SVC[k][0]} icon={SVC[k][1]} on={filters.includes(k)} onPress={() => toggle(k)} />
          ))}
        </ScrollView>
      </View>

      {/* geselecteerde parking */}
      {selected && (
        <Pressable style={st.card} onPress={() => router.push(`/parking/${selected.id}`)}>
          <View style={st.cardIc}>
            <Icon name={isStop(selected) ? 'bus' : 'car'} size={22} color={C.accent} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={st.cardT} numberOfLines={1}>{selected.name}</Text>
            <Text style={st.hitS} numberOfLines={1}>
              {kindOf(selected)}
              {selected.city ? ' · ' + selected.city : ''}
            </Text>
            {(() => {
              const c = closureOf(selected);
              if (c) return <Text style={{ color: C.danger, fontWeight: '700', fontSize: 12 }}>{c.type === 'perm' ? '⛔ Gesloten' : '🚧 Tijdelijk gesloten'}</Text>;
              const r = ratingOf(selected.id);
              return r.n ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Stars value={r.avg} size={12} />
                  <Text style={st.hitS}>{r.avg.toFixed(1)} ({r.n})</Text>
                </View>
              ) : (
                <Text style={st.hitS}>Nog geen beoordelingen</Text>
              );
            })()}
          </View>
          <Icon name="chevron-forward" color={C.muted} />
        </Pressable>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  pin: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: C.accent,
    borderWidth: 3,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  pinOn: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.yellow },
  top: { position: 'absolute', left: 0, right: 0, top: 0, gap: 10 },
  searchRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.card,
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 50,
    ...shadow,
  },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '500', color: C.ink },
  iconBtn: { width: 50, height: 50, borderRadius: 16, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  chips: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  results: { marginHorizontal: 16, backgroundColor: C.card, borderRadius: 16, maxHeight: 320, overflow: 'hidden', ...shadow },
  hit: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  hitIc: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  hitT: { fontWeight: '700', fontSize: 14, color: C.ink },
  hitS: { fontSize: 12, color: C.muted },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...shadow,
  },
  cardIc: { width: 48, height: 48, borderRadius: 14, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  cardT: { fontSize: 16, fontWeight: '800', color: C.ink },
});
