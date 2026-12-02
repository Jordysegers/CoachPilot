import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Empty, Icon, s } from '../../components/ui';
import { useCollection } from '../../lib/db';
import { ago, hostOf, htmlToText, type News } from '../../lib/domain';
import { C, shadow } from '../../lib/theme';

export default function NewsTab() {
  const insets = useSafeAreaInsets();
  const { docs, loading, refetch } = useCollection<News>('news', { orderBy: 'createdAt', dir: 'desc', limit: 200 });
  const list = useMemo(() => {
    const l = docs.filter((n) => !n.deleted);
    return [...l.filter((n) => n.pinned), ...l.filter((n) => !n.pinned)];
  }, [docs]);

  return (
    <FlatList
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 12, paddingBottom: 40 }}
      data={list}
      keyExtractor={(n) => n.id}
      refreshControl={<RefreshControl refreshing={false} onRefresh={refetch} />}
      ListHeaderComponent={
        <View style={{ gap: 6, marginBottom: 4 }}>
          <Text style={s.h1}>Nieuws</Text>
          <Text style={s.muted}>Wetswijzigingen, parkeerregels, milieuzones en branchenieuws. Alleen informatief.</Text>
        </View>
      }
      renderItem={({ item: n }) => {
        const photo = n.photo && /^https?:/.test(n.photo) ? n.photo : null;
        return (
          <Pressable style={st.card} onPress={() => router.push(`/news/${n.id}`)}>
            {photo && <Image source={{ uri: photo }} style={st.photo} contentFit="cover" />}
            <View style={{ padding: 14, gap: 6 }}>
              <View style={s.row}>
                {n.pinned && <Text style={st.pin}>📌 Vast</Text>}
                <Text style={s.muted}>{ago(n.createdAt)}</Text>
                {!!n.source && <Text style={[s.muted, { flexShrink: 1 }]} numberOfLines={1}>· {n.sourceName || hostOf(n.source)}</Text>}
              </View>
              <Text style={st.title}>{n.title}</Text>
              <Text style={st.body} numberOfLines={3}>{n.body || htmlToText(n.bodyHtml)}</Text>
              <View style={[s.row, { marginTop: 2 }]}>
                <Icon name="chatbubble-outline" size={14} color={C.muted} />
                <Text style={s.muted}>{n.commentCount ? `${n.commentCount} ${n.commentCount === 1 ? 'reactie' : 'reacties'}` : 'Reageer'}</Text>
              </View>
            </View>
          </Pressable>
        );
      }}
      ListEmptyComponent={loading ? undefined : <Empty text="Nog geen nieuws." />}
    />
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 20, overflow: 'hidden', ...shadow, shadowOpacity: 0.05 },
  photo: { width: '100%', height: 170, backgroundColor: C.soft },
  pin: { fontSize: 11, fontWeight: '700', color: C.accent },
  title: { fontSize: 17, fontWeight: '800', color: C.ink, lineHeight: 22 },
  body: { fontSize: 14, color: C.muted, lineHeight: 20 },
});
