import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PostCard } from '../../components/PostCard';
import { Avatar, Chip, Empty, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCollection } from '../../lib/db';
import { DEFAULT_CATS, type Post } from '../../lib/domain';
import { C, shadow } from '../../lib/theme';

export default function Community() {
  const insets = useSafeAreaInsets();
  const { uid } = useAuth();
  const [cat, setCat] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const { docs, loading, refetch, error } = useCollection<Post>('posts', { orderBy: 'lastAt', dir: 'desc', limit: 300 });

  const list = useMemo(() => {
    const l = docs.filter((p) => !p.deleted && (!cat || p.cat === cat) && (!onlyOpen || !(p.replyCount || 0)));
    return [...l.filter((p) => p.pinned), ...l.filter((p) => !p.pinned)];
  }, [docs, cat, onlyOpen]);

  return (
    <FlatList
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 12, paddingBottom: 40 }}
      data={list}
      keyExtractor={(p) => p.id}
      refreshControl={<RefreshControl refreshing={false} onRefresh={refetch} />}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <Text style={s.h1}>Community</Text>
          <Pressable style={st.ask} onPress={() => (uid ? router.push('/post/new') : router.navigate('/account'))}>
            <Avatar id={uid} size={38} />
            <Text style={st.askT}>{uid ? 'Stel een vraag aan collega’s' : 'Log in om een vraag te stellen'}</Text>
            <Text style={st.askB}>Vraag</Text>
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
            <Chip label="Alles" on={!cat && !onlyOpen} onPress={() => { setCat(null); setOnlyOpen(false); }} />
            <Chip label="Onbeantwoord" icon="help-circle-outline" on={onlyOpen} onPress={() => setOnlyOpen(!onlyOpen)} />
            {DEFAULT_CATS.map((c) => (
              <Chip key={c.id} label={c.t} icon={c.ic} on={cat === c.id} onPress={() => setCat(cat === c.id ? null : c.id)} />
            ))}
          </ScrollView>
          {error && <Text style={{ color: C.warn }}>{error}</Text>}
        </View>
      }
      renderItem={({ item }) => <PostCard p={item} />}
      ListEmptyComponent={loading ? undefined : <Empty text="Nog geen onderwerpen hier. Stel de eerste vraag!" />}
    />
  );
}

const st = StyleSheet.create({
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 12,
    borderWidth: 1.5,
    borderColor: C.accentSoft,
    ...shadow,
    shadowColor: C.accent,
    shadowOpacity: 0.1,
  },
  askT: { flex: 1, color: C.muted, fontSize: 15, fontWeight: '500' },
  askB: { backgroundColor: C.accent, color: '#fff', fontWeight: '700', fontSize: 13, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, overflow: 'hidden' },
});
