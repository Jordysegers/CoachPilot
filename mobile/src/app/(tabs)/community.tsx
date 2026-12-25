import { Bell } from '../../components/Bell';
import { Appear } from '../../components/Appear';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdSlot } from '../../components/Ad';
import { PostCard } from '../../components/PostCard';
import { useSettings } from '../../lib/settings';
import { Empty, ErrorText, Icon, type IconName } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCollection } from '../../lib/db';
import { useCats } from '../../lib/cats';
import { type Post } from '../../lib/domain';
import { useBlocks } from '../../lib/moderation';
import { useTabOverlap } from '../../lib/tabbar';
import { C, F, hueTint } from '../../lib/theme';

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

  const live = useMemo(() => docs.filter((p) => !p.deleted && p.type !== 'photo' && !blocked.has(p.author)), [docs, blocked]);
  const list = useMemo(() => {
    const l = docs.filter((p) => !p.deleted && p.type !== 'photo' && !blocked.has(p.author) && (!cat || p.cat === cat) && (!onlyOpen || (!(p.replyCount || 0) && p.type !== 'tip')) && (!tips || p.type === 'tip'));
    return [...l.filter((p) => p.pinned), ...l.filter((p) => !p.pinned)];
  }, [docs, cat, onlyOpen, tips, blocked]);

  async function refresh() {
    setRefreshing(true);
    // Altijd even laten zien dat er ververst wordt, ook als het razendsnel gaat.
    await Promise.all([refetch(), new Promise((r) => setTimeout(r, 700))]);
    setRefreshing(false);
  }

  const ask = () => (uid ? router.push('/post/new') : router.push('/login'));

  return (
    <Appear style={{ backgroundColor: C.bg }}>
    <FlatList
      style={{ backgroundColor: C.bg }}
      onLayout={tab.onLayout}
      contentContainerStyle={{ paddingBottom: tab.overlap + 24 }}
      data={list}
      keyExtractor={(p) => p.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.accent} colors={[C.accent]} />}
      ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
      ListHeaderComponent={
        <View style={{ marginBottom: 8 }}>
          <View style={[st.top, { paddingTop: insets.top + 10 }]}>
            <View style={st.titleRow}>
              <Text style={st.h1} accessibilityRole="header">Vragen</Text>
              <RoundIcon icon="search" label="Zoeken in vragen en antwoorden" onPress={() => router.push('/search')} />
              <RoundIcon icon="add" label={uid ? 'Stel een vraag of meld iets' : 'Inloggen om mee te doen'} onPress={ask} />
              <Bell />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
              <Seg label="Nieuw" on={!onlyOpen && !tips} onPress={() => { setOnlyOpen(false); setTips(false); }} />
              <Seg label="Zonder antwoord" on={onlyOpen} onPress={() => { setOnlyOpen(true); setTips(false); }} />
              <Seg label="Meldingen" on={tips} onPress={() => { setTips(true); setOnlyOpen(false); }} />
              <Seg label="Naslag" onPress={() => router.push('/wiki')} />
            </ScrollView>
          </View>

          <View style={st.circles}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 16 }}>
              {cats.map((c) => {
                const on = cat === c.id;
                const tint = hueTint((c as any).hue ?? 220);
                return (
                  <Pressable key={c.id} onPress={() => setCat(on ? null : c.id)} style={st.circleWrap} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={c.t}>
                    <View style={[st.ring, on && { borderColor: C.accent }]}>
                      <View style={[st.circle, { backgroundColor: tint.bg }]}>
                        <Icon name={(c as any).ic || 'chatbubble-outline'} size={24} color={tint.fg} />
                      </View>
                    </View>
                    <Text style={[st.circleT, on && { color: C.ink, ...F.sb }]} numberOfLines={1}>{SHORT[c.id] || c.t.split(/[ ,&]/)[0].replace(/-$/, '')}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
          <ErrorText text={error && 'Laden lukte niet. Trek omlaag om het opnieuw te proberen.'} />
        </View>
      }
      renderItem={({ item, index }) => (
        <>
          <PostCard p={item} flat />
          {(index + 1) % every === 0 && index < list.length - 1 && <View style={{ padding: 16, paddingBottom: 0 }}><AdSlot slot={cat ? 'categorie' : 'community'} idx={(index + 1) / every} /></View>}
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

const SHORT: Record<string, string> = { parkeren: 'Parkeren', rijtijden: 'Rijtijden', routes: 'Routes', hotels: 'Hotels', techniek: 'Techniek', werk: 'Werk', algemeen: 'Koffiehoek' };

function RoundIcon({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={({ pressed }) => [st.round, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={20} color={C.ink} />
    </Pressable>
  );
}

function Seg({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.seg, on && st.segOn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      <Text style={[st.segT, on && { color: C.white }]}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  top: { backgroundColor: C.card, paddingBottom: 12, gap: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  h1: { ...F.b, fontSize: 28, lineHeight: 34, color: C.ink, flex: 1 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
  seg: { height: 36, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: C.line, justifyContent: 'center', backgroundColor: C.card },
  segOn: { backgroundColor: C.accent, borderColor: C.accent },
  segT: { ...F.m, fontSize: 15, color: C.ink2 },
  circles: { backgroundColor: C.card, marginTop: 8, paddingVertical: 14 },
  circleWrap: { width: 68, alignItems: 'center', gap: 6 },
  ring: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  circle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  circleT: { ...F.m, fontSize: 12, color: C.ink2 },
});
