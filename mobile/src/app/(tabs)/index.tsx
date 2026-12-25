// Home: één tijdlijn met wat er speelt onder chauffeurs. Vragen, nieuws en wat collega's over parkings melden.
import { Appear } from '../../components/Appear';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdSlot } from '../../components/Ad';
import { Bell } from '../../components/Bell';
import MapView from 'react-native-maps';
import { HeroArt } from '../../components/HeroArt';
import { ProPill } from '../../components/ProPill';
import { PostCard } from '../../components/PostCard';
import { PhotoCard } from '../../components/PhotoCard';
import { useSocial } from '../../lib/social';
import { Avatar, Chip, Empty, Icon, PSign, SoftTag, Stars, type IconName } from '../../components/ui';
import { busName, useBus, useBuses } from '../../lib/bus';
import { loadZones, useNdw, zoneFuture, zoneOk } from '../../lib/ndw';
import { useAuth } from '../../lib/auth';
import { useCollection, type WithId } from '../../lib/db';
import { ago, hostOf, htmlToText, isStop, km, type Closure, type Parking, type HangoutMsg, type News, type Post, type Review } from '../../lib/domain';
import { useBlocks } from '../../lib/moderation';
import { useParkings } from '../../lib/parkings';
import { markHangoutSeen, useHangoutSeen, useNewsUnread } from '../../lib/seen';
import { useSettings } from '../../lib/settings';
import { FEED_KINDS, toggleKind, useFeedPrefs, type FeedKind } from '../../lib/feed';
import { useTabOverlap } from '../../lib/tabbar';
import { F, C, FONT, R, shadowCard, T, TINT, TONE } from '../../lib/theme';

type Item =
  | { k: 'post'; at: number; id: string; p: WithId<Post> }
  | { k: 'photo'; at: number; id: string; p: WithId<Post> }
  | { k: 'news'; at: number; id: string; n: WithId<News> }
  | { k: 'closure'; at: number; id: string; c: Closure & { id: string; at: number } }
  | { k: 'review'; at: number; id: string; r: Review & { id: string } };

export default function Home() {
  const insets = useSafeAreaInsets();
  const tab = useTabOverlap();
  const { uid, nameOf } = useAuth();
  const { blocked } = useBlocks();
  const { friends, requests } = useSocial();
  const { adSettings } = useSettings();
  const every = adSettings.every && adSettings.every >= 2 ? adSettings.every : 6;
  const { recentClosures, recentReviews } = useParkings();
  const prefs = useFeedPrefs();
  const posts = useCollection<Post>('posts', { orderBy: 'lastAt', dir: 'desc', limit: 60 });
  const news = useCollection<News>('news', { orderBy: 'createdAt', dir: 'desc', limit: 20 });
  const { docs: hang } = useCollection<HangoutMsg>('hangout', { orderBy: 'createdAt', dir: 'desc', limit: 20 });
  const seen = useHangoutSeen();
  const [refreshing, setRefreshing] = useState(false);
  const unread = useNewsUnread();
  const newsN = news.docs.filter((n) => !n.deleted && unread(n)).length;

  const items = useMemo(() => {
    const on = (k: FeedKind) => prefs.kinds.includes(k);
    const l: Item[] = [];
    if (on('photo'))
      posts.docs
        .filter((p) => p.type === 'photo' && !p.deleted && !blocked.has(p.author) && (p.author === uid || friends.includes(p.author)))
        .forEach((p) => l.push({ k: 'photo', at: p.createdAt, id: 'f' + p.id, p }));
    if (on('post'))
      posts.docs
        .filter((p) => p.type !== 'photo' && !p.deleted && !blocked.has(p.author))
        .forEach((p) => l.push({ k: 'post', at: p.lastAt || p.createdAt, id: 'p' + p.id, p }));
    if (on('news')) news.docs.filter((n) => !n.deleted).forEach((n) => l.push({ k: 'news', at: n.createdAt, id: 'n' + n.id, n }));
    if (on('closure')) recentClosures.forEach((c) => l.push({ k: 'closure', at: c.at, id: 'c' + c.id, c }));
    if (on('review')) recentReviews.filter((r) => !blocked.has(r.author)).forEach((r) => l.push({ k: 'review', at: r.createdAt, id: 'r' + r.id, r }));
    return l.sort((a, b) => b.at - a.at).slice(0, 80);
  }, [prefs, posts.docs, news.docs, recentClosures, recentReviews, blocked, friends, uid]);
  // Vrienden die de laatste 3 dagen een foto deelden: rondjes in de kop.
  const stories = useMemo(() => {
    const since = Date.now() - 3 * 86400000;
    const seen = new Set<string>();
    return posts.docs
      .filter((p) => p.type === 'photo' && !p.deleted && p.createdAt > since && friends.includes(p.author) && !blocked.has(p.author))
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter((p) => (seen.has(p.author) ? false : (seen.add(p.author), true)));
  }, [posts.docs, friends, blocked]);

  // Alleen nieuwe berichten van anderen, sinds je de Hangout voor het laatst zag. Je eigen bericht telt als gezien.
  const mineLast = hang.find((m) => m.author === uid)?.createdAt || 0;
  const fresh = seen === null ? [] : hang.filter((m) => !m.deleted && m.author !== uid && !blocked.has(m.author) && m.createdAt > Math.max(seen, mineLast));
  const live = fresh[0];
  const loading = posts.loading || news.loading;
  const me = useMe();
  const place = usePlace(me);
  const { parkings } = useParkings();
  const near = useMemo(() => (me ? parkings.map((p) => ({ p, d: km(me, p) })).sort((a, b) => a.d - b.d).slice(0, 12) : []), [me, parkings]);

  async function refresh() {
    setRefreshing(true);
    // Altijd even laten zien dat er ververst wordt, ook als het razendsnel gaat.
    await Promise.all([Promise.all([posts.refetch(), news.refetch()]), new Promise((r) => setTimeout(r, 700))]);
    setRefreshing(false);
  }

  return (
    <Appear style={{ backgroundColor: C.bg }}>
    <FlatList
      style={{ backgroundColor: C.bg }}
      onLayout={tab.onLayout}
      contentContainerStyle={{ paddingBottom: tab.overlap + 24 }}
      data={items}
      keyExtractor={(i) => i.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.accent} colors={[C.accent]} />}
      ListHeaderComponent={
        <View>
          <View style={[st.hero, { paddingTop: insets.top + 8 }]}>
            <HeroArt pattern={false} />
            <View style={st.topBar}>
              <View style={st.brand}>
                <View style={st.logo}>
                  <Text style={st.logoT}>P</Text>
                </View>
                <Text style={st.brandT}>BusConnect</Text>
              </View>
              <View style={{ flex: 1 }} />
              <ProPill />
              <Pressable onPress={() => router.push('/search')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Zoeken in vragen, naslag en parkings">
                <View style={st.round}>
                  <Icon name="search" size={20} color={C.white} />
                </View>
              </Pressable>
              <Bell onTone />
            </View>

            <Text style={st.kicker}>{[place, today()].filter(Boolean).join(' · ')}</Text>
            <Text style={st.hello} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>{greet()}{uid ? ' ' + nameOf(uid).split(' ')[0] : ''}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }} style={{ marginHorizontal: -20, marginTop: 14 }}>
              <BusChips />
              {near.length > 0 && (
                <Pressable onPress={() => router.navigate('/kaart')} style={({ pressed }) => [st.chip, pressed && st.chipDown]} accessibilityRole="button">
                  <Icon name="location" size={14} color={C.white} />
                  <Text style={st.chipT}>{nearCount(near)}</Text>
                </Pressable>
              )}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 20 }} style={{ marginHorizontal: -20, marginTop: 18 }}>
              <Pressable onPress={() => router.push(uid ? '/foto' : '/login')} style={st.story} accessibilityRole="button" accessibilityLabel="Deel een foto">
                <View style={[st.ring, st.ringMe]}>
                  {uid ? <Avatar id={uid} size={54} /> : <View style={st.addCircle}><Icon name="camera" size={22} color={C.white} /></View>}
                  <View style={st.plus}>
                    <Icon name="add" size={14} color={C.accent} />
                  </View>
                </View>
                <Text style={st.storyT} numberOfLines={1}>Jouw foto</Text>
              </Pressable>
              {stories.map((p) => (
                <Pressable key={p.id} onPress={() => router.push(`/post/${p.id}`)} style={st.story} accessibilityRole="button" accessibilityLabel={`Foto van ${nameOf(p.author)}`}>
                  <View style={st.ring}>
                    <Avatar id={p.author} size={54} />
                  </View>
                  <Text style={st.storyT} numberOfLines={1}>{nameOf(p.author).split(' ')[0]}</Text>
                </Pressable>
              ))}
              {stories.length < 3 && !!uid && (
                <Pressable onPress={() => router.push('/friends')} style={st.story} accessibilityRole="button" accessibilityLabel="Vrienden zoeken">
                  <View style={[st.ring, st.ringDash]}>
                    <View style={st.addCircle}>
                      <Icon name="person-add" size={22} color={C.white} />
                    </View>
                  </View>
                  <Text style={st.storyT} numberOfLines={1}>Vrienden</Text>
                </Pressable>
              )}
            </ScrollView>
          </View>

          <Pressable onPress={() => router.push('/waar')} style={({ pressed }) => [st.where, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel="Zoek een bestemming voor je busroute">
            <Icon name="search" size={20} color={C.muted} />
            <Text style={[T.body, { flex: 1, color: C.muted }]}>Waar naartoe?</Text>
            <View style={st.routeBtn}>
              <Icon name="navigate" size={16} color={C.white} />
              <Text style={st.routeBtnT}>Busroute</Text>
            </View>
          </Pressable>

          <View style={st.tiles}>
            <Tile icon="leaf-outline" label="Zones" onPress={() => router.push('/zones')} />
            <Tile icon="newspaper-outline" label="Nieuws" n={newsN} onPress={() => router.push('/news')} />
            <Tile icon="book-outline" label="Naslag" onPress={() => router.push('/wiki')} />
            <Tile icon="people-outline" label="Vrienden" n={requests.length} onPress={() => router.push(uid ? '/friends' : '/login')} />
          </View>

          <Section title="In de buurt" more="Toevoegen" onMore={() => (uid ? router.push('/parking/edit') : router.push('/login'))} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }} decelerationRate="fast" snapToInterval={162}>
            {near.map(({ p, d }) => (
              <NearCard key={p.id} p={p} d={d} />
            ))}
          </ScrollView>

          {live && (
            <View style={[st.group, st.live, { marginTop: 12 }]}>
              <Pressable
                onPress={() => {
                  markHangoutSeen(live.createdAt);
                  router.navigate('/hangout');
                }}
                style={({ pressed }) => [st.liveMain, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
                accessibilityHint="Open de Hangout"
              >
                <View style={st.liveDot} />
                <Avatar id={live.author} size={28} />
                <View style={{ flex: 1 }}>
                  <Text style={T.label} numberOfLines={1}>
                    {fresh.length > 1 ? `${fresh.length} nieuwe berichten in de Hangout` : `Nieuw in de Hangout · ${ago(live.createdAt)}`}
                  </Text>
                  <Text style={T.body} numberOfLines={1}>{live.text || 'Foto'}</Text>
                </View>
              </Pressable>
              <Pressable onPress={() => markHangoutSeen(live.createdAt)} hitSlop={8} style={st.liveX} accessibilityRole="button" accessibilityLabel="Verbergen">
                <Icon name="close" size={18} />
              </Pressable>
            </View>
          )}

          <Section title="Community" more={uid ? 'Vraag stellen' : 'Inloggen'} onMore={() => (uid ? router.push('/post/new') : router.push('/login'))} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 12 }}>
            {FEED_KINDS.map((f) => {
              const on = prefs.kinds.includes(f.k);
              return <Chip key={f.k} soft label={f.t} on={on} onPress={() => toggleKind(f.k)} />;
            })}
          </ScrollView>
        </View>
      }
      ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
      renderItem={({ item, index }) => (
        <View style={{ paddingHorizontal: item.k === 'photo' ? 0 : 16 }}>
          <FeedItem item={item} />
          {(index + 1) % every === 0 && index < items.length - 1 && <View style={{ marginTop: 12 }}><AdSlot slot="community" idx={(index + 1) / every} /></View>}
        </View>
      )}
      ListEmptyComponent={<View style={{ paddingHorizontal: 16 }}><Empty loading={loading} icon="people-outline" text="Nog niets te zien met deze keuze. Zet meer onderdelen aan, deel een foto of stel als eerste een vraag." /></View>}
    />
    </Appear>
  );
}

/** Kopje boven een blok, iOS-stijl: vet links, link rechts. */
function Section({ title, more, onMore }: { title: string; more?: string; onMore?: () => void }) {
  return (
    <View style={st.sec}>
      <Text style={T.h2} accessibilityRole="header">{title}</Text>
      {more && (
        <Pressable onPress={onMore} hitSlop={8} accessibilityRole="button">
          <Text style={st.more}>{more}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Tegel: icoon in merkoranje met label, vier naast elkaar. */
function Tile({ icon, label, n, onPress }: { icon: IconName; label: string; n?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.tile, pressed && { transform: [{ scale: 0.96 }], opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel={n ? `${label}, ${n} ongelezen` : label}>
      <View>
        <Icon name={icon} size={24} color={C.accent} />
        {!!n && (
          <View style={st.count}>
            <Text style={st.countT}>{n > 9 ? '9+' : n}</Text>
          </View>
        )}
      </View>
      <Text style={st.tileT} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** Parking in de buurt: luchtfoto (of de foto van een collega), naam en afstand. */
function NearCard({ p, d }: { p: Parking; d: number }) {
  const photo = p.photos?.find((u) => /^https?:/.test(u));
  return (
    <Pressable onPress={() => router.push(`/parking/${p.id}`)} style={({ pressed }) => [{ width: 150 }, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${p.name}, ${fmtKm(d)}`}>
      <View style={st.shot}>
        {photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        ) : (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <MapView
              style={StyleSheet.absoluteFill}
              mapType="satellite"
              initialRegion={{ latitude: p.lat, longitude: p.lon, latitudeDelta: 0.0018, longitudeDelta: 0.0018 }}
              scrollEnabled={false}
              zoomEnabled={false}
              rotateEnabled={false}
              pitchEnabled={false}
              toolbarEnabled={false}
            />
          </View>
        )}
        <View style={st.dist}>
          <Text style={st.distT}>{fmtKm(d)}</Text>
        </View>
      </View>
      <Text style={st.nearT} numberOfLines={1}>{p.name}</Text>
      <Text style={T.meta} numberOfLines={1}>{[p.city, svcText(p)].filter(Boolean).join(' · ')}</Text>
    </Pressable>
  );
}

/** Chips in de kop: welke bus je rijdt (tik om te wisselen) en of die de milieuzones in mag. */
function BusChips() {
  const { bus } = useBus();
  const { list } = useBuses();
  const zones = useNdw(bus?.euro != null, loadZones);
  if (!bus)
    return (
      <Pressable onPress={() => router.push('/bus-edit')} style={({ pressed }) => [st.chip, st.chipSolid, pressed && st.chipDown]} accessibilityRole="button">
        <Icon name="add" size={16} color={C.accentText} />
        <Text style={[st.chipT, { color: C.accentText }]}>Mijn bus invullen</Text>
      </Pressable>
    );
  const now = (zones.data || []).filter((z) => !zoneFuture(z));
  const no = now.filter((z) => zoneOk(z, bus) === false).length;
  return (
    <>
      <Pressable onPress={() => router.push('/bus')} style={({ pressed }) => [st.chip, st.chipSolid, pressed && st.chipDown]} accessibilityRole="button" accessibilityLabel={`Je rijdt ${busName(bus)}. ${list.length > 1 ? 'Tik om een andere bus te kiezen' : 'Tik om een bus toe te voegen'}`}>
        <Icon name="bus" size={15} color={C.accentText} />
        <Text style={[st.chipT, { color: C.ink }]} numberOfLines={1}>{busName(bus)}</Text>
        <Icon name={list.length > 1 ? 'chevron-down' : 'add'} size={14} color={C.muted} />
      </Pressable>
      {bus.euro == null ? (
        <Pressable onPress={() => router.push({ pathname: '/bus-edit', params: { id: bus.id! } })} style={({ pressed }) => [st.chip, pressed && st.chipDown]} accessibilityRole="button">
          <Text style={st.chipT}>Euroklasse invullen</Text>
        </Pressable>
      ) : (
        <Pressable onPress={() => router.push('/zones')} style={({ pressed }) => [st.chip, pressed && st.chipDown]} accessibilityRole="button">
          <View style={[st.dot, { backgroundColor: !zones.data ? 'rgba(255,255,255,0.6)' : no ? '#FFB4A8' : '#7CE0A0' }]} />
          <Text style={st.chipT}>{!zones.data ? 'Milieuzones' : no ? `${no} ${no === 1 ? 'zone' : 'zones'} niet in` : 'Mag in alle zones'}</Text>
        </Pressable>
      )}
    </>
  );
}

const nearCount = (near: { d: number }[]) => {
  const n = near.filter((x) => x.d <= 10).length;
  return n ? `${n} ${n === 1 ? 'parking' : 'parkings'} binnen 10 km` : `Dichtstbij op ${fmtKm(near[0].d)}`;
};
function greet() {
  const h = new Date().getHours();
  return h < 6 ? 'Goedenacht' : h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond';
}

type Pt = { lat: number; lon: number };
const fmtKm = (d: number) => (d < 10 ? d.toFixed(1).replace('.', ',') : String(Math.round(d))) + ' km';
const SVC: Record<string, string> = { instap: 'instap', toilet: 'toilet', wc: 'toilet', horeca: 'horeca', tanken: 'tanken', douche: 'douche' };
const svcText = (p: Parking) => (p.svc || []).map((x) => SVC[x]).filter(Boolean).slice(0, 2).join(', ');

/** Je locatie, alleen als je al toestemming gaf: geen vraag op Home. */
function useMe() {
  const [me, setMe] = useState<Pt | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const p = await Location.getForegroundPermissionsAsync();
        if (!p.granted) return;
        const pos = (await Location.getLastKnownPositionAsync()) || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
        if (live && pos) setMe({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      } catch {}
    })();
    return () => {
      live = false;
    };
  }, []);
  return me;
}

/** Plaatsnaam van je locatie (alleen weergave). */
function usePlace(me: Pt | null) {
  const [place, setPlace] = useState('');
  useEffect(() => {
    if (!me) return;
    Location.reverseGeocodeAsync({ latitude: me.lat, longitude: me.lon })
      .then((r) => setPlace(r[0]?.city || r[0]?.subregion || ''))
      .catch(() => {});
  }, [me]);
  return place;
}

function FeedItem({ item }: { item: Item }) {
  const { nameOf } = useAuth();
  const unread = useNewsUnread();
  const { byId } = useParkings();

  if (item.k === 'post') return <PostCard p={item.p} />;
  if (item.k === 'photo') return <PhotoCard p={item.p} />;

  if (item.k === 'news') {
    const n = item.n;
    const photo = n.photo && /^https?:/.test(n.photo) ? n.photo : null;
    const text = n.body || (n.bodyHtml ? htmlToText(n.bodyHtml) : '');
    return (
      <Pressable onPress={() => router.push(`/news/${n.id}`)} style={({ pressed }) => [st.card, photo && { padding: 0, overflow: 'hidden' }, pressed && { opacity: 0.92 }]} accessibilityRole="button">
        {photo && <Image source={{ uri: photo }} style={st.cover} contentFit="cover" transition={150} />}
        <View style={{ gap: 10, padding: photo ? 18 : 0, paddingTop: photo ? 14 : 0 }}>
          <SoftTag icon="newspaper-outline" text={[unread(n) ? 'Nieuw' : 'Nieuws', n.sourceName || hostOf(n.source)].filter(Boolean).join(' · ')} tint={unread(n) ? { bg: C.accentSoft, fg: C.accentText } : TINT.sky} />
          <Text style={st.title} numberOfLines={3}>{n.title}</Text>
          {!!text && <Text style={T.small} numberOfLines={2}>{text}</Text>}
          <Text style={T.meta}>{[ago(n.createdAt), n.commentCount ? (n.commentCount === 1 ? '1 reactie' : `${n.commentCount} reacties`) : ''].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
    );
  }

  if (item.k === 'closure') {
    const c = item.c;
    const p = byId(c.id);
    const perm = c.type === 'perm';
    return (
      <Pressable onPress={() => router.push(`/parking/${c.id}`)} style={({ pressed }) => [st.card, pressed && { backgroundColor: C.raised }]} accessibilityRole="button">
        <SoftTag icon="alert-circle-outline" text={perm ? 'Parking gesloten' : 'Tijdelijk dicht'} tint={TINT.rose} />
        <View style={st.parkRow}>
          <PSign size={36} closed stop={p ? isStop(p) : false} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={st.title} numberOfLines={1}>{p?.name || c.parkingName || 'Parking'}</Text>
            <Text style={T.small} numberOfLines={2}>{[c.reason, c.note, !perm && c.until ? 't/m ' + c.until : ''].filter(Boolean).join(' · ') || p?.city || ''}</Text>
          </View>
        </View>
        <View style={st.foot}>
          {c.by ? <Avatar id={c.by} size={24} /> : null}
          <Text style={T.meta} numberOfLines={1}>{[c.by && 'Gemeld door ' + nameOf(c.by), ago(c.at)].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
    );
  }

  const r = item.r;
  const p = byId(r.parking);
  return (
    <Pressable onPress={() => router.push(`/parking/${r.parking}`)} style={({ pressed }) => [st.card, pressed && { backgroundColor: C.raised }]} accessibilityRole="button">
      <SoftTag icon="star-outline" text="Ervaring met een parking" tint={TINT.green} />
      <View style={st.parkRow}>
        <PSign size={36} stop={p ? isStop(p) : false} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={st.title} numberOfLines={1}>{p?.name || 'Parking'}</Text>
          <Stars value={r.stars || 0} />
        </View>
      </View>
      {!!r.text && <Text style={T.body} numberOfLines={3}>{r.text}</Text>}
      {!!r.tags?.length && <Text style={T.small} numberOfLines={1}>{r.tags.join(' · ')}</Text>}
      <View style={st.foot}>
        <Avatar id={r.author} size={24} />
        <Text style={T.meta} numberOfLines={1}>{nameOf(r.author)} · {ago(r.createdAt)}</Text>
      </View>
    </Pressable>
  );
}

const hair = { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(16,24,40,0.06)', borderCurve: 'continuous' as const, ...shadowCard };
const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
function today() {
  const d = new Date();
  const t = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return t[0].toUpperCase() + t.slice(1);
}
const st = StyleSheet.create({
  hero: { overflow: 'hidden', backgroundColor: C.accent, paddingHorizontal: 20, paddingBottom: 52, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, borderCurve: 'continuous' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 30, height: 30, borderRadius: 8, borderCurve: 'continuous', backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  logoT: { ...F.b, fontSize: 19, lineHeight: 22, color: C.accent },
  brandT: { ...F.b, fontSize: 18, color: C.white, letterSpacing: 0.2 },
  kicker: { ...F.m, fontSize: 15, lineHeight: 20, color: 'rgba(255,255,255,0.82)' },
  hello: { ...F.b, fontSize: 32, lineHeight: 38, letterSpacing: 0.2, color: C.white },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.18)', maxWidth: 220 },
  chipSolid: { backgroundColor: C.white },
  chipDown: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  chipT: { ...F.m, fontSize: 14, color: C.white, flexShrink: 1 },
  story: { width: 66, alignItems: 'center', gap: 5 },
  ring: { padding: 2, borderRadius: 32, borderWidth: 2, borderColor: C.white },
  ringMe: { borderColor: 'rgba(255,255,255,0.45)' },
  ringDash: { borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.6)' },
  addCircle: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  plus: { position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  storyT: { ...F.m, fontSize: 12, color: C.white, maxWidth: 66 },
  tiles: { flexDirection: 'row', gap: 10, marginHorizontal: 16, marginTop: 16 },
  tile: { flex: 1, height: 80, borderRadius: 16, borderCurve: 'continuous', backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', gap: 8 },
  tileT: { ...F.m, fontSize: 13, color: C.ink },
  where: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: -28, height: 56, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, paddingLeft: 16, paddingRight: 8, backgroundColor: C.card, borderRadius: 16, borderCurve: 'continuous' },
  routeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 12, borderCurve: 'continuous', backgroundColor: C.accent },
  routeBtnT: { ...F.sb, fontSize: 16, color: C.white },
  busLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, marginTop: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sec: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 28, paddingBottom: 10 },
  more: { ...F.r, fontSize: 17, color: C.accent },
  shot: { height: 100, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: '#D8DCD3' },
  dist: { position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  distT: { ...F.sb, fontSize: 12, color: C.white, fontVariant: ['tabular-nums'] },
  nearT: { ...F.sb, fontSize: 15, lineHeight: 20, color: C.ink, marginTop: 6 },
  quick: { flexDirection: 'row', marginHorizontal: 16, marginTop: 24, paddingVertical: 14, backgroundColor: C.card, borderRadius: 12, borderCurve: 'continuous' },
  q: { flex: 1, alignItems: 'center', gap: 6 },
  qT: { ...F.r, fontSize: 12, color: C.ink2 },
  group: { marginHorizontal: 16, backgroundColor: C.card, borderRadius: 12, borderCurve: 'continuous', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16 },
  rowIn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingRight: 14, marginLeft: 14 },
  rowSep: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  sq: { width: 29, height: 29, borderRadius: 7, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.card, paddingLeft: 14, paddingRight: 10, height: 68, ...hair },
  askBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  links: { flexDirection: 'row', gap: 8 },
  link: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: 22, backgroundColor: C.card, ...hair },
  feedHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 8 },
  count: { position: 'absolute', top: -6, right: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center' },
  countT: { ...F.sb, fontSize: 11, lineHeight: 14, color: C.white, fontVariant: ['tabular-nums'] },
  live: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: R.card, ...hair },
  liveMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  liveX: { width: 44, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.ok },
  card: { backgroundColor: C.card, borderRadius: R.card, padding: 18, gap: 10, ...hair },
  title: { ...F.sb, fontSize: 17, lineHeight: 23, color: C.ink },
  cover: { width: '100%', aspectRatio: 16 / 9, backgroundColor: C.raised },
  parkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
});
