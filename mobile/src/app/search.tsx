// Zoeken door alles wat collega's ooit deelden: vragen, antwoorden, naslag, parkings en nieuws.
import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Empty, Icon, PSign, TintIcon, type IconName } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useCats } from '../lib/cats';
import { getDoc, searchDocs } from '../lib/db';
import { ago, htmlToText, isStop, type News, type Post } from '../lib/domain';
import { useBlocks } from '../lib/moderation';
import { useParkings } from '../lib/parkings';
import { F, C, FONT, hueTint, R, shadowCard, T, TINT } from '../lib/theme';
import { searchWiki, useWiki } from '../lib/wiki';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

type PostHit = { id: string; p: Post; reply?: string; score: number };

/** Stukje tekst rond het eerste gevonden woord. */
function snippet(text: string, words: string[]) {
  const t = text.replace(/\s+/g, ' ').trim();
  const n = norm(t);
  const i = Math.min(...words.map((w) => n.indexOf(w)).filter((x) => x >= 0), Number.MAX_SAFE_INTEGER);
  if (i === Number.MAX_SAFE_INTEGER || i < 40) return t;
  return '…' + t.slice(i - 30);
}

const SUGGEST = ['Parkeerkosten', 'Overnachten', 'Tachograaf', 'Milieuzone', 'Tol Oostenrijk', 'Douche'];

export default function Search() {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [posts, setPosts] = useState<PostHit[]>([]);
  const [news, setNews] = useState<(News & { id: string })[]>([]);
  const [failed, setFailed] = useState(false);
  const { articles } = useWiki();
  const { parkings } = useParkings();
  const { blocked } = useBlocks();
  const { catOf } = useCats();
  const { nameOf } = useAuth();

  const words = useMemo(() => norm(q).split(/\s+/).filter((w) => w.length > 1), [q]);

  useEffect(() => {
    if (!words.length) {
      setPosts([]);
      setNews([]);
      return;
    }
    let live = true;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const rows = await searchDocs(q);
        const byPost = new Map<string, PostHit>();
        const nws: (News & { id: string })[] = [];
        const need: { id: string; reply: string }[] = [];
        for (const r of rows) {
          if (r.coll === 'posts') {
            const p = r.data as Post & { deleted?: boolean };
            if (p.deleted || p.type === 'photo' || blocked.has(p.author)) continue;
            const inTitle = words.every((w) => norm(p.title || '').includes(w));
            byPost.set(r.id, { id: r.id, p, score: (inTitle ? 10 : 4) + (p.replyCount || 0) });
          } else if (r.coll === 'news') {
            if (!r.data.deleted) nws.push({ id: r.id, ...r.data });
          } else if (!r.data.deleted && !blocked.has(r.data.author)) {
            need.push({ id: r.coll.split('/')[1], reply: r.data.text || htmlToText(r.data.textHtml) });
          }
        }
        for (const x of need) {
          const hit = byPost.get(x.id);
          if (hit) {
            hit.reply = hit.reply || x.reply;
            hit.score += 2;
            continue;
          }
          const p = await getDoc<Post & { deleted?: boolean }>('posts/' + x.id).catch(() => null);
          if (p && !p.deleted && p.type !== 'photo' && !blocked.has(p.author)) byPost.set(x.id, { id: x.id, p, reply: x.reply, score: 3 + (p.replyCount || 0) });
        }
        if (!live) return;
        setPosts([...byPost.values()].sort((a, b) => Number(!!b.p.bestReply) - Number(!!a.p.bestReply) || b.score - a.score || (b.p.lastAt || 0) - (a.p.lastAt || 0)));
        setNews(nws.sort((a, b) => b.createdAt - a.createdAt).slice(0, 5));
        setFailed(false);
      } catch {
        if (live) setFailed(true);
      } finally {
        if (live) setBusy(false);
      }
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, words, blocked]);

  const wiki = useMemo(() => (words.length ? searchWiki(articles, q).slice(0, 4) : []), [articles, q, words]);
  const parks = useMemo(() => {
    if (!words.length) return [];
    return parkings.filter((p) => !p.deleted && words.every((w) => norm(`${p.name} ${p.city || ''} ${p.address || ''}`).includes(w))).slice(0, 5);
  }, [parkings, words]);

  const none = !busy && words.length > 0 && !posts.length && !wiki.length && !parks.length && !news.length;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: 'Zoeken' }} />
      <View style={st.barWrap}>
        <View style={st.bar}>
          <Icon name="search" size={18} color={C.ink2} />
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            placeholder="Bijvoorbeeld parkeerkosten Den Haag"
            placeholderTextColor={C.muted}
            style={st.input}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel="Zoeken"
          />
        </View>
      </View>
      <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 20, paddingBottom: 48 }}>
        {!words.length && (
          <View style={{ gap: 12 }}>
            <Text style={T.small}>Zoek in alle vragen en antwoorden van collega’s, in de naslag, parkings en het nieuws.</Text>
            <View style={st.sugg}>
              {SUGGEST.map((s) => (
                <Pressable key={s} onPress={() => setQ(s)} style={({ pressed }) => [st.suggChip, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                  <Icon name="search" size={14} color={C.accentText} />
                  <Text style={[T.smallM, { color: C.accentText }]}>{s}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {busy && words.length > 0 && <Searching />}

        {failed && <Text style={[T.small, { color: C.danger }]}>Zoeken lukte niet. Controleer je verbinding.</Text>}

        {!busy && posts.length > 0 && (
          <Section title="Vragen" n={posts.length}>
            {posts.slice(0, 20).map(({ id, p, reply }) => {
              const cat = catOf(p.cat);
              return (
                <Row
                  key={id}
                  icon={(cat as any).ic || 'chatbubble-outline'}
                  tint={hueTint((cat as any).hue ?? 220)}
                  title={p.title}
                  text={reply ? 'Antwoord: ' + snippet(reply, words) : snippet(p.body || htmlToText(p.bodyHtml), words)}
                  meta={[p.type === 'tip' ? 'Melding' : p.bestReply ? 'Opgelost' : '', nameOf(p.author), ago(p.lastAt || p.createdAt), p.replyCount ? `${p.replyCount} antwoorden` : 'Nog geen antwoord'].filter(Boolean).join(' · ')}
                  onPress={() => router.push(`/post/${id}`)}
                />
              );
            })}
          </Section>
        )}

        {!busy && wiki.length > 0 && (
          <Section title="Naslag" n={wiki.length}>
            {wiki.map((a) => (
              <Row key={a.id} icon="book" tint={TINT.violet} title={a.title} text={a.summary} onPress={() => router.push(`/wiki/${a.id}`)} />
            ))}
          </Section>
        )}

        {!busy && parks.length > 0 && (
          <Section title="Parkings" n={parks.length}>
            {parks.map((p) => (
              <Pressable key={p.id} onPress={() => router.push(`/parking/${p.id}`)} style={({ pressed }) => [st.row, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                <PSign size={40} stop={isStop(p)} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={T.bodyM} numberOfLines={1}>{p.name}</Text>
                  <Text style={T.meta} numberOfLines={1}>{[p.address, p.city].filter(Boolean).join(', ')}</Text>
                </View>
                <Icon name="chevron-forward" size={16} />
              </Pressable>
            ))}
          </Section>
        )}

        {!busy && news.length > 0 && (
          <Section title="Nieuws" n={news.length}>
            {news.map((n) => (
              <Row key={n.id} icon="newspaper" tint={TINT.sky} title={n.title} meta={ago(n.createdAt)} onPress={() => router.push(`/news/${n.id}`)} />
            ))}
          </Section>
        )}

        {none && (
          <View style={{ gap: 12 }}>
            <Empty icon="search-outline" text={`Niets gevonden voor “${q.trim()}”. Weet niemand het nog? Stel dan de vraag.`} />
            <Pressable onPress={() => router.push({ pathname: '/post/new', params: { title: q.trim() } })} style={({ pressed }) => [st.askBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Icon name="add" size={18} color={C.white} />
              <Text style={[T.bodyM, { color: C.white }]}>Stel deze vraag</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** Wachten op resultaten: een busje dat heen en weer rijdt over een weg. */
function Searching() {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [x]);
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [-90, 90] });
  return (
    <View style={st.wait} accessibilityLiveRegion="polite" accessibilityLabel="Aan het zoeken">
      <View style={st.road}>
        <Animated.View style={{ transform: [{ translateX }] }}>
          <Icon name="bus" size={30} color={C.accent} />
        </Animated.View>
        <View style={st.lane} />
      </View>
      <Text style={[T.bodyM, { color: C.ink2 }]}>Aan het zoeken…</Text>
      <Text style={T.meta}>We kijken in vragen, naslag, parkings en nieuws</Text>
    </View>
  );
}

function Section({ title, n, children }: { title: string; n: number; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={T.h3}>{title}</Text>
        <Text style={T.meta}>{n}</Text>
      </View>
      <View style={st.group}>{children}</View>
    </View>
  );
}

function Row({ icon, tint, title, text, meta, onPress }: { icon: IconName; tint: { bg: string; fg: string }; title: string; text?: string; meta?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { opacity: 0.8 }]} accessibilityRole="button">
      <TintIcon icon={icon} tint={tint} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[T.bodyM, { ...F.sb }]} numberOfLines={2}>{title}</Text>
        {!!text && <Text style={T.small} numberOfLines={2}>{text}</Text>}
        {!!meta && <Text style={T.meta} numberOfLines={1}>{meta}</Text>}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  barWrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 25, paddingHorizontal: 16, backgroundColor: C.card, ...shadowCard },
  input: { flex: 1, height: 50, fontSize: 16, ...F.r, color: C.ink },
  sugg: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suggChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.accentSoft },
  group: { backgroundColor: C.card, borderRadius: R.card, borderCurve: 'continuous', paddingHorizontal: 14, ...shadowCard },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  wait: { alignItems: 'center', gap: 6, paddingVertical: 36 },
  road: { width: 240, height: 44, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', marginBottom: 8 },
  lane: { width: 240, height: 3, borderRadius: 2, backgroundColor: C.line, marginTop: 2 },
  askBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 25, backgroundColor: C.accent },
});
