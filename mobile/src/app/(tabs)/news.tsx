import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Empty, ErrorText, Icon } from '../../components/ui';
import { useCollection } from '../../lib/db';
import { ago, hostOf, htmlToText, type News } from '../../lib/domain';
import { C, R, shadowSm, T } from '../../lib/theme';

export default function NewsTab() {
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const { docs, loading, refetch, error } = useCollection<News>('news', { orderBy: 'createdAt', dir: 'desc', limit: 200 });
  const list = useMemo(() => {
    const l = docs.filter((n) => !n.deleted);
    return [...l.filter((n) => n.pinned), ...l.filter((n) => !n.pinned)];
  }, [docs]);

  async function refresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  return (
    <FlatList
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12, paddingBottom: 32 }}
      data={list}
      keyExtractor={(n) => n.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={{ gap: 4, marginBottom: 8 }}>
          <Text style={T.title}>Nieuws</Text>
          <Text style={T.small}>Regels, parkeren, milieuzones en de branche</Text>
          <ErrorText text={error && 'Laden lukte niet. Trek omlaag om het opnieuw te proberen.'} />
        </View>
      }
      renderItem={({ item: n }) => {
        const photo = n.photo && /^https?:/.test(n.photo) ? n.photo : null;
        const src = n.sourceName || hostOf(n.source);
        return (
          <Pressable style={({ pressed }) => [st.card, pressed && { opacity: 0.9 }]} onPress={() => router.push(`/news/${n.id}`)} accessibilityRole="button">
            {photo && <Image source={{ uri: photo }} style={st.photo} contentFit="cover" />}
            <View style={{ padding: 16, gap: 8 }}>
              <View style={st.row}>
                {n.pinned && <Icon name="pin" size={14} color={C.accentText} />}
                <Text style={T.meta} numberOfLines={1}>{[ago(n.createdAt), src].filter(Boolean).join(' · ')}</Text>
              </View>
              <Text style={T.h3}>{n.title}</Text>
              <Text style={T.small} numberOfLines={3}>{n.body || htmlToText(n.bodyHtml)}</Text>
              {!!n.commentCount && (
                <View style={st.row}>
                  <Icon name="chatbubble-outline" size={14} />
                  <Text style={T.meta}>{n.commentCount}</Text>
                </View>
              )}
            </View>
          </Pressable>
        );
      }}
      ListEmptyComponent={<Empty loading={loading} icon="newspaper-outline" text="Nog geen nieuws" />}
    />
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.card, overflow: 'hidden', ...shadowSm },
  photo: { width: '100%', height: 168, backgroundColor: C.raised },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
