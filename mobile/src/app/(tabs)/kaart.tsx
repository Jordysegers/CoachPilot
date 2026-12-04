// Parkeren: kaart met alle busparkings als P-borden, zoeken, filters, eigen locatie
// en onderaan de parkings die nu in beeld zijn.
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabOverlap } from '../../lib/tabbar';
import { Chip, Glass, Icon, PSign } from '../../components/ui';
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
        mapType={sat ? 'hybrid' : 'standard'}
        onPress={() => {
          closeSearch();
          setSel(null);
        }}
        onRegionChangeComplete={setRegion}
        mapPadding={{ top: insets.top + 104, bottom: tab.overlap + (selected ? 260 : 96), left: 0, right: 0 }}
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
    const route = () => Linking.openURL(`http://maps.apple.com/?daddr=${p.lat},${p.lon}&dirflg=d`).catch(() => {});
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
