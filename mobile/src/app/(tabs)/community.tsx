import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdSlot } from '../../components/Ad';
import { PostCard } from '../../components/PostCard';
import { useSettings } from '../../lib/settings';
import { Avatar, Chip, Empty, ErrorText, Icon } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCollection } from '../../lib/db';
import { useCats } from '../../lib/cats';
import { useNotifs } from '../../lib/notifs';
import { type Post } from '../../lib/domain';
import { useBlocks } from '../../lib/moderation';
import { C, R, shadowSm, T } from '../../lib/theme';

export default function Community() {
  const insets = useSafeAreaInsets();
  const { cats } = useCats();
  const { unread } = useNotifs();
  const { adSettings } = useSettings();
  const every = adSettings.every && adSettings.every >= 2 ? adSettings.every : 6;
  const { uid } = useAuth();
  const { blocked } = useBlocks();
  const [cat, setCat] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { docs, loading, refetch, error } = useCollection<Post>('posts', { orderBy: 'lastAt', dir: 'desc', limit: 300 });

  const list = useMemo(() => {
    const l = docs.filter((p) => !p.deleted && !blocked.has(p.author) && (!cat || p.cat === cat) && (!onlyOpen || !(p.replyCount || 0)));
    return [...l.filter((p) => p.pinned), ...l.filter((p) => !p.pinned)];
  }, [docs, cat, onlyOpen, blocked]);

  async function refresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  const ask = () => (uid ? router.push('/post/new') : router.push('/login'));

  return (
    <FlatList
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12, paddingBottom: 32 }}
      data={list}
      keyExtractor={(p) => p.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={{ gap: 16, marginBottom: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={T.title}>Community</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
            {!!uid && (
              <Pressable onPress={() => router.push('/notifications')} style={({ pressed }) => [st.bell, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={unread ? `Meldingen, ${unread} ongelezen` : 'Meldingen'} hitSlop={6}>
                <Icon name="notifications-outline" size={20} color={C.ink2} />
                {unread > 0 && (
                  <View style={st.badge}>
                    <Text style={[T.label, { color: C.white, fontSize: 11 }]}>{unread > 9 ? '9+' : unread}</Text>
                  </View>
                )}
              </Pressable>
            )}
            <Pressable onPress={() => router.push('/companies')} style={({ pressed }) => [st.cos, pressed && { opacity: 0.6 }]} accessibilityRole="button" hitSlop={6}>
              <Icon name="business-outline" size={16} color={C.ink2} />
              <Text style={T.smallM}>Bedrijven</Text>
            </Pressable>
            </View>
          </View>
          <Pressable style={({ pressed }) => [st.ask, pressed && { opacity: 0.9 }]} onPress={ask} accessibilityRole="button">
            <Avatar id={uid} size={32} />
            <Text style={[T.body, { flex: 1, color: C.muted }]}>{uid ? 'Stel een vraag aan collega’s' : 'Log in om een vraag te stellen'}</Text>
            <Icon name="create-outline" size={20} color={C.accentText} />
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -16 }}>
            <View style={{ width: 8 }} />
            <Chip label="Alles" on={!cat && !onlyOpen} onPress={() => { setCat(null); setOnlyOpen(false); }} />
            <Chip label="Zonder antwoord" on={onlyOpen} onPress={() => setOnlyOpen(!onlyOpen)} />
            {cats.map((c) => (
              <Chip key={c.id} label={c.t} on={cat === c.id} onPress={() => setCat(cat === c.id ? null : c.id)} />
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
          text={cat || onlyOpen ? 'Geen vragen in deze selectie' : 'Nog geen vragen. Stel als eerste een vraag aan collega’s.'}
        />
      }
    />
  );
}

const st = StyleSheet.create({
  bell: { width: 36, height: 36, borderRadius: R.control, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  cos: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 12, borderRadius: R.control, backgroundColor: C.raised },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.card, paddingHorizontal: 12, height: 56, ...shadowSm },
});
