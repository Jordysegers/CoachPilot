// Home: één tijdlijn met wat er speelt onder chauffeurs. Vragen, nieuws en wat collega's over parkings melden.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdSlot } from '../../components/Ad';
import { Bell } from '../../components/Bell';
import { PostCard } from '../../components/PostCard';
import { Avatar, Chip, Empty, Icon, PSign, SoftTag, Stars, TintIcon, Wash, type IconName } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCollection, type WithId } from '../../lib/db';
import { ago, hostOf, htmlToText, isStop, type Closure, type HangoutMsg, type News, type Post, type Review } from '../../lib/domain';
import { useBlocks } from '../../lib/moderation';
import { useParkings } from '../../lib/parkings';
import { markHangoutSeen, useHangoutSeen } from '../../lib/seen';
import { useSettings } from '../../lib/settings';
import { C, FONT, R, shadowCard, T, tabPad, TINT, TONE } from '../../lib/theme';

type Item =
  | { k: 'post'; at: number; id: string; p: WithId<Post> }
  | { k: 'news'; at: number; id: string; n: WithId<News> }
  | { k: 'closure'; at: number; id: string; c: Closure & { id: string; at: number } }
  | { k: 'review'; at: number; id: string; r: Review & { id: string } };

type Filter = 'all' | 'post' | 'news' | 'park';
const FILTERS: [Filter, string][] = [
  ['all', 'Alles'],
  ['post', 'Vragen'],
  ['news', 'Nieuws'],
  ['park', 'Parkings'],
];

export default function Home() {
  const insets = useSafeAreaInsets();
  const { uid } = useAuth();
  const { blocked } = useBlocks();
  const { adSettings } = useSettings();
  const every = adSettings.every && adSettings.every >= 2 ? adSettings.every : 6;
  const { recentClosures, recentReviews } = useParkings();
  const posts = useCollection<Post>('posts', { orderBy: 'lastAt', dir: 'desc', limit: 40 });
  const news = useCollection<News>('news', { orderBy: 'createdAt', dir: 'desc', limit: 20 });
  const { docs: hang } = useCollection<HangoutMsg>('hangout', { orderBy: 'createdAt', dir: 'desc', limit: 20 });
  const seen = useHangoutSeen();
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshing, setRefreshing] = useState(false);

  const items = useMemo(() => {
    const l: Item[] = [];
    if (filter === 'all' || filter === 'post')
      posts.docs.filter((p) => !p.deleted && !blocked.has(p.author)).forEach((p) => l.push({ k: 'post', at: p.lastAt || p.createdAt, id: 'p' + p.id, p }));
    if (filter === 'all' || filter === 'news') news.docs.filter((n) => !n.deleted).forEach((n) => l.push({ k: 'news', at: n.createdAt, id: 'n' + n.id, n }));
    if (filter === 'all' || filter === 'park') {
      recentClosures.forEach((c) => l.push({ k: 'closure', at: c.at, id: 'c' + c.id, c }));
      recentReviews.filter((r) => !blocked.has(r.author)).forEach((r) => l.push({ k: 'review', at: r.createdAt, id: 'r' + r.id, r }));
    }
    return l.sort((a, b) => b.at - a.at).slice(0, 80);
  }, [filter, posts.docs, news.docs, recentClosures, recentReviews, blocked]);

  // Alleen nieuwe berichten van anderen, sinds je de Hangout voor het laatst zag. Je eigen bericht telt als gezien.
  const mineLast = hang.find((m) => m.author === uid)?.createdAt || 0;
  const fresh = seen === null ? [] : hang.filter((m) => !m.deleted && m.author !== uid && !blocked.has(m.author) && m.createdAt > Math.max(seen, mineLast));
  const live = fresh[0];
  const loading = posts.loading || news.loading;

  async function refresh() {
    setRefreshing(true);
    await Promise.all([posts.refetch(), news.refetch()]);
    setRefreshing(false);
  }

  return (
    <FlatList
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 14, paddingBottom: tabPad(insets.bottom) }}
      data={items}
      keyExtractor={(i) => i.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={{ gap: 16, marginBottom: 4 }}>
          <Wash top={-(insets.top + 12)} height={insets.top + 300} />
          <View style={st.brand} accessibilityRole="header">
            <PSign size={44} />
            <View style={{ flex: 1 }}>
              <Text style={st.kicker}>{today()}</Text>
              <Text style={T.title}>Coachpilot</Text>
            </View>
            <Bell />
          </View>

          <Pressable onPress={() => (uid ? router.push('/post/new') : router.push('/login'))} accessibilityRole="button" style={({ pressed }) => [st.ask, pressed && { opacity: 0.85 }]}>
            <Avatar id={uid} size={32} />
            <Text style={[T.body, { flex: 1, color: C.muted }]} numberOfLines={1}>{uid ? 'Vraag het je collega’s' : 'Log in om mee te doen'}</Text>
            <View style={st.askBtn}>
              <Text style={[T.smallM, { color: C.white }]}>Vraag</Text>
            </View>
          </Pressable>

          <View style={st.quick}>
            <Quick tint={TINT.blue} icon="map-outline" label="Parkings" onPress={() => router.navigate('/kaart')} />
            <Quick tint={TINT.green} icon="add" label="Doorgeven" onPress={() => (uid ? router.push('/parking/edit') : router.push('/login'))} />
            <Quick tint={TINT.amber} icon="newspaper-outline" label="Nieuws" onPress={() => router.push('/news')} />
            <Quick tint={TINT.violet} icon="book-outline" label="Naslag" onPress={() => router.push('/wiki')} />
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

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ marginHorizontal: -16 }}>
            {FILTERS.map(([k, t]) => (
              <Chip key={k} tone="comm" label={t} on={filter === k} onPress={() => setFilter(k)} />
            ))}
          </ScrollView>
        </View>
      }
      renderItem={({ item, index }) => (
        <>
          <FeedItem item={item} />
          {(index + 1) % every === 0 && index < items.length - 1 && <AdSlot slot="community" idx={(index + 1) / every} />}
        </>
      )}
      ListEmptyComponent={<Empty loading={loading} icon="people-outline" text="Nog niets te zien. Stel als eerste een vraag aan collega’s." />}
    />
  );
}

function Quick({ icon, label, onPress, tint }: { icon: IconName; label: string; onPress: () => void; tint: { bg: string; fg: string } }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.qBtn, pressed && { backgroundColor: C.raised }]} accessibilityRole="button">
      <TintIcon icon={icon} tint={tint} size={48} />
      <Text style={[T.smallM, { textAlign: 'center' }]} numberOfLines={1}>{label}</Text>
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
    return (
      <Pressable onPress={() => router.push(`/news/${n.id}`)} style={({ pressed }) => [st.card, pressed && { backgroundColor: C.raised }]} accessibilityRole="button">
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <View style={{ flex: 1, gap: 8 }}>
            <SoftTag icon="newspaper-outline" text={['Nieuws', n.sourceName || hostOf(n.source)].filter(Boolean).join(' · ')} tint={TINT.sky} />
            <Text style={st.title} numberOfLines={3}>{n.title}</Text>
          </View>
          {photo && <Image source={{ uri: photo }} style={st.thumb} contentFit="cover" />}
        </View>
        {!photo && !!(n.body || n.bodyHtml) && <Text style={T.small} numberOfLines={2}>{n.body || htmlToText(n.bodyHtml)}</Text>}
        <Text style={T.meta}>{[ago(n.createdAt), n.commentCount ? (n.commentCount === 1 ? '1 reactie' : `${n.commentCount} reacties`) : ''].filter(Boolean).join(' · ')}</Text>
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
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  kicker: { fontFamily: FONT.m, fontSize: 13, lineHeight: 18, color: C.ink2 },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 30, paddingLeft: 12, paddingRight: 8, height: 60, ...hair },
  askBtn: { height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  quick: { flexDirection: 'row', gap: 10 },
  qBtn: { flex: 1, alignItems: 'center', gap: 8, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 4, borderRadius: R.card, backgroundColor: C.card, ...hair },
  live: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: R.card, ...hair },
  liveMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  liveX: { width: 44, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.ok },
  card: { backgroundColor: C.card, borderRadius: R.card, padding: 18, gap: 10, ...hair },
  title: { fontFamily: FONT.sb, fontSize: 17, lineHeight: 23, color: C.ink },
  thumb: { width: 76, height: 76, borderRadius: R.control, borderCurve: 'continuous', backgroundColor: C.raised },
  parkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
});
