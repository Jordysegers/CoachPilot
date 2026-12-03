// Parkeren: kaart met alle busparkings als P-borden, zoeken, filters, eigen locatie
// en onderaan de parkings die nu in beeld zijn.
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip, Glass, Icon, PSign, Stars } from '../../components/ui';
import { COUNTRIES_NL, FILTER_SVC, fmtKm, isStop, kindOf, km, SVC, type Parking } from '../../lib/domain';
import { useParkings } from '../../lib/parkings';
import { useSettings } from '../../lib/settings';
import { C, R, shadowFloat, T, tabPad } from '../../lib/theme';

const START: Region = { latitude: 51.9, longitude: 5.3, latitudeDelta: 4.5, longitudeDelta: 4.5 };

const norm = (s?: string) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const [sat, setSat] = useState(false);
  const { parkings, closureOf, ratingOf } = useParkings();
  useSettings(); // tekent opnieuw als beheerders voorzieningen aanpassen
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const [filters, setFilters] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [region, setRegion] = useState<Region>(START);
  const [me, setMe] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const shown = useMemo(() => parkings.filter((p) => filters.every((f) => (p.svc || []).includes(f))), [parkings, filters]);

  // Parkings in beeld, dichtstbijzijnde (bij jou of bij het midden van de kaart) eerst.
  const inView = useMemo(() => {
    if (region.latitudeDelta > 3) return [];
    const from = me || { lat: region.latitude, lon: region.longitude };
    return shown
      .filter((p) => Math.abs(p.lat - region.latitude) < region.latitudeDelta / 2 && Math.abs(p.lon - region.longitude) < region.longitudeDelta / 2)
      .map((p) => ({ p, d: km(from, p) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 20);
  }, [shown, region, me]);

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
    map.current?.animateToRegion({ latitude: p.lat - 0.004, longitude: p.lon, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 400);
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
    <View style={{ flex: 1 }}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={START}
        showsUserLocation={!!me}
        showsPointsOfInterests={false}
        mapType={sat ? 'hybrid' : 'standard'}
        onPress={() => {
          closeSearch();
          setSel(null);
        }}
        onRegionChangeComplete={setRegion}
        mapPadding={{ top: insets.top + 104, bottom: tabPad(insets.bottom) + 76, left: 0, right: 0 }}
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
          onPress={() => setSat((v) => !v)}
          accessibilityLabel={sat ? 'Normale kaart' : 'Satellietkaart'}
          accessibilityRole="button"
        >
          <Glass style={st.iconBtn} interactive float>
            <Icon name={sat ? 'map-outline' : 'earth-outline'} size={20} color={C.ink} />
          </Glass>
        </Pressable>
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
      </View>

      {/* onderkant: geselecteerde parking, of de parkings in beeld */}
      {!focus &&
        (selected ? (
          <SelectedCard p={selected} />
        ) : (
          <View style={[st.bottom, { bottom: Math.max(insets.bottom, 16) + 54 }]} pointerEvents="box-none">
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
                  {region.latitudeDelta > 3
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

  function SelectedCard({ p }: { p: Parking }) {
    const c = closureOf(p);
    const r = ratingOf(p.id);
    const svc = (p.svc || []).filter((k) => SVC[k] && k !== 'parkeren').slice(0, 5);
    return (
      <Pressable
        style={({ pressed }) => [st.cardPos, { bottom: Math.max(insets.bottom, 16) + 54 }, pressed && { opacity: 0.95 }]}
        onPress={() => router.push(`/parking/${p.id}`)}
        accessibilityRole="button"
        accessibilityHint="Opent de details"
      >
        <Glass style={st.card} float>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <PSign size={44} stop={isStop(p)} closed={!!c} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={T.h3} numberOfLines={1}>{p.name}</Text>
            <Text style={T.small} numberOfLines={1}>
              {kindOf(p)}
              {p.city ? ' · ' + p.city : ''}
              {me ? ' · ' + fmtKm(km(me, p)) : ''}
            </Text>
          </View>
          <Icon name="chevron-forward" />
        </View>
        <View style={st.cardRow}>
          {c ? (
            <View style={st.rowGap}>
              <Icon name="close-circle" size={16} color={C.danger} />
              <Text style={[T.smallM, { color: C.danger }]}>{c.type === 'perm' ? 'Gesloten' : 'Tijdelijk gesloten'}</Text>
            </View>
          ) : r.n ? (
            <View style={st.rowGap}>
              <Stars value={r.avg} size={14} />
              <Text style={T.meta}>{r.avg.toFixed(1).replace('.', ',')} · {r.n}</Text>
            </View>
          ) : (
            <Text style={T.meta}>Nog geen beoordelingen</Text>
          )}
          <View style={[st.rowGap, { marginLeft: 'auto' }]}>
            {svc.map((k) => (
              <View key={k} style={st.svcDot} accessibilityLabel={SVC[k][0]}>
                <Icon name={SVC[k][1]} size={16} color={C.ink2} />
              </View>
            ))}
          </View>
        </View>
        </Glass>
      </Pressable>
    );
  }
}

const st = StyleSheet.create({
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
  card: { borderRadius: R.sheet, borderCurve: 'continuous', padding: 16, gap: 12 },
  cardRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  svcDot: { width: 28, height: 28, borderRadius: R.tag, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
});
