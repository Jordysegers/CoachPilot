import { Bell } from '../../components/Bell';
import { Appear } from '../../components/Appear';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdSlot } from '../../components/Ad';
import { PostCard } from '../../components/PostCard';
import { useSettings } from '../../lib/settings';
import { Avatar, Chip, Empty, ErrorText, Icon } from '../../components/ui';
import { Hero, HeroBtn, HeroSearch } from '../../components/Hero';
import { useAuth } from '../../lib/auth';
import { useCollection } from '../../lib/db';
import { useCats } from '../../lib/cats';
import { type Post } from '../../lib/domain';
import { useBlocks } from '../../lib/moderation';
import { useTabOverlap } from '../../lib/tabbar';
import { C, shadowCard, T, TONE } from '../../lib/theme';

export default function Community() {
  const insets = useSafeAreaInsets();
  const tab = useTabOverlap();
  const { cats } = useCats();
  const { adSettings } = useSettings();
  const every = adSettings.every && adSettings.every >= 2 ? adSettings.every : 6;
  const { uid } = useAuth();
  const { blocked } = useBlocks();
  const [cat, setCat] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [tips, setTips] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { docs, loading, refetch, error } = useCollection<Post>('posts', { orderBy: 'lastAt', dir: 'desc', limit: 300 });

  const live = useMemo(() => docs.filter((p) => !p.deleted && !blocked.has(p.author)), [docs, blocked]);
  const list = useMemo(() => {
    const l = docs.filter((p) => !p.deleted && !blocked.has(p.author) && (!cat || p.cat === cat) && (!onlyOpen || (!(p.replyCount || 0) && p.type !== 'tip')) && (!tips || p.type === 'tip'));
    return [...l.filter((p) => p.pinned), ...l.filter((p) => !p.pinned)];
  }, [docs, cat, onlyOpen, tips, blocked]);

  async function refresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  const ask = () => (uid ? router.push('/post/new') : router.push('/login'));

  return (
    <Appear style={{ backgroundColor: C.bg }}>
    <FlatList
      style={{ backgroundColor: C.bg }}
      onLayout={tab.onLayout}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingBottom: tab.overlap + 24 }}
      data={list}
      keyExtractor={(p) => p.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={{ gap: 16, marginBottom: 4 }}>
          <Hero
            title="Vragen"
            sub={loading ? undefined : `${live.filter((p) => p.type !== 'tip').length} vragen · ${live.filter((p) => p.type !== 'tip' && !(p.replyCount || 0)).length} wachten op een antwoord`}
            right={
              <>
                <HeroBtn icon="book-outline" label="Naslag" onPress={() => router.push('/wiki')} />
                <HeroBtn icon="business-outline" label="Bedrijven" onPress={() => router.push('/companies')} />
                <Bell />
              </>
            }
          >
            <HeroSearch label="Zoek in alle vragen en antwoorden" onPress={() => router.push('/search')} />
          </Hero>
          <Pressable onPress={ask} accessibilityRole="button" style={({ pressed }) => [st.ask, pressed && { opacity: 0.85 }]}>
            <Avatar id={uid} size={32} />
            <Text style={[T.bodyM, { flex: 1 }]} numberOfLines={1}>{uid ? 'Stel een vraag of meld iets' : 'Log in om mee te doen'}</Text>
            <View style={st.askBtn}>
              <Icon name="add" size={22} color={C.white} />
            </View>
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -16 }}>
            <View style={{ width: 8 }} />
            <Chip tone="comm" label="Alles" on={!cat && !onlyOpen && !tips} onPress={() => { setCat(null); setOnlyOpen(false); setTips(false); }} />
            <Chip tone="comm" label="Zonder antwoord" on={onlyOpen} onPress={() => { setOnlyOpen(!onlyOpen); setTips(false); }} />
            <Chip tone="comm" label="Meldingen" icon="megaphone-outline" on={tips} onPress={() => { setTips(!tips); setOnlyOpen(false); }} />
            {cats.map((c) => (
              <Chip tone="comm" key={c.id} label={c.t} on={cat === c.id} onPress={() => setCat(cat === c.id ? null : c.id)} />
            ))}
            <View style={{ width: 8 }} />
          </ScrollView>
          <ErrorText text={error && 'Laden lukte niet. Trek omlaag om het opnieuw te proberen.'} />
        </View>
      }
      renderItem={({ item, index }) => (
        <>
          <PostCard p={item} />
          {(index + 1) % every === 0 && index < list.length - 1 && <AdSlot slot={cat ? 'categorie' : 'community'} idx={(index + 1) / every} />}
        </>
      )}
      ListEmptyComponent={
        <Empty
          loading={loading}
          icon="chatbubbles-outline"
          text={tips ? 'Nog geen meldingen. Weet je iets wat collega’s moeten weten? Meld het.' : cat || onlyOpen ? 'Geen vragen in deze selectie' : 'Nog geen vragen. Stel als eerste een vraag aan collega’s.'}
        />
      }
    />
    </Appear>
  );
}

const st = StyleSheet.create({
  ask: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 22, borderCurve: 'continuous', paddingLeft: 14, paddingRight: 10, height: 64, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(16,24,40,0.06)', ...shadowCard },
  askBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
});
