// Home: één tijdlijn met wat er speelt onder chauffeurs. Vragen, nieuws en wat collega's over parkings melden.
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdSlot } from '../../components/Ad';
import { Bell } from '../../components/Bell';
import { Hero, HERO, HeroSearch } from '../../components/Hero';
import { PostCard } from '../../components/PostCard';
import { Avatar, Chip, Empty, Icon, PSign, SoftTag, Stars, type IconName } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCollection, type WithId } from '../../lib/db';
import { ago, hostOf, htmlToText, isStop, type Closure, type HangoutMsg, type News, type Post, type Review } from '../../lib/domain';
import { useBlocks } from '../../lib/moderation';
import { useParkings } from '../../lib/parkings';
import { markHangoutSeen, useHangoutSeen } from '../../lib/seen';
import { useSettings } from '../../lib/settings';
import { FEED_KINDS, toggleKind, useFeedPrefs, type FeedKind } from '../../lib/feed';
import { useWiki } from '../../lib/wiki';
import { C, FONT, R, shadowCard, T, tabPad, TINT, TONE } from '../../lib/theme';

type Item =
  | { k: 'post'; at: number; id: string; p: WithId<Post> }
  | { k: 'news'; at: number; id: string; n: WithId<News> }
  | { k: 'closure'; at: number; id: string; c: Closure & { id: string; at: number } }
  | { k: 'review'; at: number; id: string; r: Review & { id: string } };

export default function Home() {
  const insets = useSafeAreaInsets();
  const { uid } = useAuth();
  const { blocked } = useBlocks();
  const { adSettings } = useSettings();
  const every = adSettings.every && adSettings.every >= 2 ? adSettings.every : 6;
  const { parkings, recentClosures, recentReviews } = useParkings();
  const { articles } = useWiki();
  const prefs = useFeedPrefs();
  const posts = useCollection<Post>('posts', { orderBy: 'lastAt', dir: 'desc', limit: 60 });
  const news = useCollection<News>('news', { orderBy: 'createdAt', dir: 'desc', limit: 20 });
  const { docs: hang } = useCollection<HangoutMsg>('hangout', { orderBy: 'createdAt', dir: 'desc', limit: 20 });
  const seen = useHangoutSeen();
  const [refreshing, setRefreshing] = useState(false);

  const items = useMemo(() => {
    const on = (k: FeedKind) => prefs.kinds.includes(k);
    const l: Item[] = [];
    if (on('post'))
      posts.docs
        .filter((p) => !p.deleted && !blocked.has(p.author) && !prefs.hiddenCats.includes(p.cat || ''))
        .forEach((p) => l.push({ k: 'post', at: p.lastAt || p.createdAt, id: 'p' + p.id, p }));
    if (on('news')) news.docs.filter((n) => !n.deleted).forEach((n) => l.push({ k: 'news', at: n.createdAt, id: 'n' + n.id, n }));
    if (on('closure')) recentClosures.forEach((c) => l.push({ k: 'closure', at: c.at, id: 'c' + c.id, c }));
    if (on('review')) recentReviews.filter((r) => !blocked.has(r.author)).forEach((r) => l.push({ k: 'review', at: r.createdAt, id: 'r' + r.id, r }));
    return l.sort((a, b) => b.at - a.at).slice(0, 80);
  }, [prefs, posts.docs, news.docs, recentClosures, recentReviews, blocked]);

  // Alleen nieuwe berichten van anderen, sinds je de Hangout voor het laatst zag. Je eigen bericht telt als gezien.
  const mineLast = hang.find((m) => m.author === uid)?.createdAt || 0;
  const fresh = seen === null ? [] : hang.filter((m) => !m.deleted && m.author !== uid && !blocked.has(m.author) && m.createdAt > Math.max(seen, mineLast));
  const live = fresh[0];
  const loading = posts.loading || news.loading;
  const lastNews = news.docs.find((n) => !n.deleted);

  async function refresh() {
    setRefreshing(true);
    await Promise.all([posts.refetch(), news.refetch()]);
    setRefreshing(false);
  }

  return (
    <FlatList
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingBottom: tabPad(insets.bottom) }}
      data={items}
      keyExtractor={(i) => i.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={{ gap: 16, marginBottom: 4 }}>
          <Hero kicker={today()} title="Coachpilot" mark="bus" colors={HERO.home} right={<Bell onTone />}>
            <HeroSearch label="Zoek in vragen, naslag en parkings" onPress={() => router.push('/search')} />
          </Hero>

          <Pressable onPress={() => (uid ? router.push('/post/new') : router.push('/login'))} accessibilityRole="button" style={({ pressed }) => [st.ask, pressed && { opacity: 0.85 }]}>
            <Avatar id={uid} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={T.bodyM} numberOfLines={1}>{uid ? 'Vraag het je collega’s' : 'Log in om mee te doen'}</Text>
              <Text style={T.meta} numberOfLines={1}>Samen weten we meer dan alleen</Text>
            </View>
            <View style={st.askBtn}>
              <Icon name="add" size={22} color={C.white} />
            </View>
          </Pressable>

          <View style={st.grid}>
            <Tile tint={TINT.blue} icon="map" label="Parkings" sub={`${parkings.length.toLocaleString('nl-NL')} plekken`} onPress={() => router.navigate('/kaart')} />
            <Tile tint={TINT.green} icon="add-circle" label="Doorgeven" sub="Nieuwe plek of wijziging" onPress={() => (uid ? router.push('/parking/edit') : router.push('/login'))} />
            <Tile tint={TINT.amber} icon="newspaper" label="Nieuws" sub={lastNews ? 'Laatste ' + ago(lastNews.createdAt) : 'Uit de branche'} onPress={() => router.push('/news')} />
            <Tile tint={TINT.violet} icon="book" label="Naslag" sub={`${articles.length} artikelen`} onPress={() => router.push('/wiki')} />
          </View>

          {live && (
            <View style={st.live}>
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
                  <Text style={[T.label, { color: TONE.hang }]} numberOfLines={1}>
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

          <View style={st.feedHead}>
            <Text style={[T.h2, { flex: 1 }]}>Jouw feed</Text>
            <Pressable onPress={() => router.push('/feed')} hitSlop={8} style={({ pressed }) => [st.tune, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel="Feed aanpassen">
              <Icon name="options-outline" size={18} color={C.accentText} />
              <Text style={[T.smallM, { color: C.accentText }]}>Aanpassen</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ marginHorizontal: -16, marginTop: -8 }}>
            {FEED_KINDS.map((f) => {
              const on = prefs.kinds.includes(f.k);
              return <Chip key={f.k} soft label={f.t} icon={on ? 'checkmark' : f.ic} on={on} onPress={() => toggleKind(f.k)} />;
            })}
          </ScrollView>
        </View>
      }
      renderItem={({ item, index }) => (
        <>
          <FeedItem item={item} />
          {(index + 1) % every === 0 && index < items.length - 1 && <AdSlot slot="community" idx={(index + 1) / every} />}
        </>
      )}
      ListEmptyComponent={<Empty loading={loading} icon="people-outline" text="Nog niets te zien met deze keuze. Zet meer onderdelen aan, of stel als eerste een vraag." />}
    />
  );
}

/** Snelkoppeling: zacht verloop in een pasteltint met een groot vaag icoon. */
function Tile({ icon, label, sub, onPress, tint }: { icon: IconName; label: string; sub: string; onPress: () => void; tint: { bg: string; fg: string } }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [st.tile, { backgroundColor: tint.bg, experimental_backgroundImage: `linear-gradient(145deg, #FFFFFF 0%, ${tint.bg} 70%)` }, pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 }]}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${sub}`}
    >
      <View pointerEvents="none" style={st.tileMark}>
        <Ionicons name={icon} size={96} color={tint.fg} style={{ opacity: 0.1 }} />
      </View>
      <View style={[st.tileIc, { backgroundColor: tint.fg }]}>
        <Ionicons name={icon} size={20} color={C.white} />
      </View>
      <View>
        <Text style={T.h3} numberOfLines={1}>{label}</Text>
        <Text style={[T.meta, { color: C.ink2 }]} numberOfLines={1}>{sub}</Text>
      </View>
    </Pressable>
  );
}

function FeedItem({ item }: { item: Item }) {
  const { nameOf } = useAuth();
  const { byId } = useParkings();

  if (item.k === 'post') return <PostCard p={item.p} />;

  if (item.k === 'news') {
    const n = item.n;
    const photo = n.photo && /^https?:/.test(n.photo) ? n.photo : null;
    const text = n.body || (n.bodyHtml ? htmlToText(n.bodyHtml) : '');
    return (
      <Pressable onPress={() => router.push(`/news/${n.id}`)} style={({ pressed }) => [st.card, photo && { padding: 0, overflow: 'hidden' }, pressed && { opacity: 0.92 }]} accessibilityRole="button">
        {photo && <Image source={{ uri: photo }} style={st.cover} contentFit="cover" transition={150} />}
        <View style={{ gap: 10, padding: photo ? 18 : 0, paddingTop: photo ? 14 : 0 }}>
          <SoftTag icon="newspaper-outline" text={['Nieuws', n.sourceName || hostOf(n.source)].filter(Boolean).join(' · ')} tint={TINT.sky} />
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

const hair = { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.06)', borderCurve: 'continuous' as const, ...shadowCard };
const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
function today() {
  const d = new Date();
  const t = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return t[0].toUpperCase() + t.slice(1);
}
const st = StyleSheet.create({
  ask: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.card, paddingLeft: 14, paddingRight: 10, height: 68, ...hair },
  askBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48.5%', flexGrow: 1, height: 112, borderRadius: R.card, borderCurve: 'continuous', padding: 14, justifyContent: 'space-between', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.06)' },
  tileIc: { width: 36, height: 36, borderRadius: 11, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  tileMark: { position: 'absolute', right: -14, bottom: -18 },
  feedHead: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  tune: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: C.accentSoft },
  live: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: R.card, ...hair },
  liveMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  liveX: { width: 44, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.ok },
  card: { backgroundColor: C.card, borderRadius: R.card, padding: 18, gap: 10, ...hair },
  title: { fontFamily: FONT.sb, fontSize: 17, lineHeight: 23, color: C.ink },
  cover: { width: '100%', aspectRatio: 16 / 9, backgroundColor: C.raised },
  parkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
});
