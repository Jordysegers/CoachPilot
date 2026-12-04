import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Empty, ErrorText, Icon, SoftTag } from '../../components/ui';
import { AdSlot } from '../../components/Ad';
import { useAuth } from '../../lib/auth';
import { useSettings } from '../../lib/settings';
import { useCollection } from '../../lib/db';
import { markAllNewsRead, useNewsUnread } from '../../lib/seen';
import { ago, hostOf, htmlToText, type News } from '../../lib/domain';
import { C, FONT, R, T, TINT, TONE } from '../../lib/theme';

export default function NewsTab() {
  const { uid } = useAuth();
  const { adSettings } = useSettings();
  const every = adSettings.every && adSettings.every >= 2 ? adSettings.every : 6;
  const [refreshing, setRefreshing] = useState(false);
  const unread = useNewsUnread();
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
      contentContainerStyle={{ padding: 16, paddingTop: 12, gap: 0, paddingBottom: 32 }}
      data={list}
      keyExtractor={(n) => n.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={{ gap: 4, marginBottom: 8 }}>
          <Stack.Screen
            options={{
              title: 'Nieuws',
              headerRight: () => (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                  {list.some(unread) && (
                    <Pressable onPress={markAllNewsRead} hitSlop={8} accessibilityRole="button">
                      <Text style={[T.smallM, { color: C.accentText }]}>Alles gelezen</Text>
                    </Pressable>
                  )}
                <Pressable onPress={() => (uid ? router.push('/news/edit') : router.push('/login'))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Deel nieuws">
                  <Icon name="add" size={24} color={C.accentText} />
                </Pressable>
                </View>
              ),
            }}
          />
          <Text style={T.small}>Regels, parkeren, milieuzones en de branche</Text>
          <ErrorText text={error && 'Laden lukte niet. Trek omlaag om het opnieuw te proberen.'} />
        </View>
      }
      renderItem={({ item: n, index }) => {
        const photo = n.photo && /^https?:/.test(n.photo) ? n.photo : null;
        const src = n.sourceName || hostOf(n.source);
        return (
          <>
          {index === 0 ? (
            <Pressable style={({ pressed }) => [st.lead, pressed && { opacity: 0.92 }]} onPress={() => router.push(`/news/${n.id}`)} accessibilityRole="button">
              {photo ? <Image source={{ uri: photo }} style={st.leadPhoto} contentFit="cover" /> : <View style={[st.leadPhoto, st.noPhoto]}><Icon name="newspaper-outline" size={32} color="rgba(255,255,255,0.6)" /></View>}
              <View style={{ padding: 20, gap: 8 }}>
                <SoftTag text={[unread(n) ? 'Nieuw' : n.pinned ? 'Vastgezet' : 'Laatste nieuws', ago(n.createdAt)].join(' · ')} tint={unread(n) ? { bg: C.accentSoft, fg: C.accentText } : TINT.sky} />
                {!!src && <Text style={T.meta}>{src}</Text>}
                <Text style={st.leadTitle}>{n.title}</Text>
                <Text style={T.small} numberOfLines={3}>{n.body || htmlToText(n.bodyHtml)}</Text>
                {!!n.commentCount && <Text style={T.meta}>{n.commentCount === 1 ? '1 reactie' : `${n.commentCount} reacties`}</Text>}
              </View>
            </Pressable>
          ) : (
            <Pressable style={({ pressed }) => [st.row2, index === 1 && st.first, pressed && { backgroundColor: C.raised }]} onPress={() => router.push(`/news/${n.id}`)} accessibilityRole="button">
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {unread(n) && <View style={st.dot} />}
                  <Text style={[T.meta, { flexShrink: 1 }]} numberOfLines={1}>{[unread(n) ? 'Nieuw' : '', ago(n.createdAt), src].filter(Boolean).join(' · ')}</Text>
                </View>
                <Text style={st.title} numberOfLines={3}>{n.title}</Text>
                {!!n.commentCount && <Text style={T.meta}>{n.commentCount === 1 ? '1 reactie' : `${n.commentCount} reacties`}</Text>}
              </View>
              {photo ? <Image source={{ uri: photo }} style={st.thumb} contentFit="cover" /> : n.pinned ? <Icon name="pin" size={16} color={TONE.news} /> : null}
            </Pressable>
          )}
          {(index + 1) % every === 0 && index < list.length - 1 && <AdSlot slot="nieuws" idx={(index + 1) / every} />}
          </>
        );
      }}
      ListEmptyComponent={<Empty loading={loading} icon="newspaper-outline" text="Nog geen nieuws" />}
    />
  );
}

const st = StyleSheet.create({
  lead: { backgroundColor: C.card, borderRadius: R.card, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.10)', marginBottom: 8 },
  leadPhoto: { width: '100%', aspectRatio: 16 / 9, backgroundColor: TONE.news },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  leadTitle: { fontFamily: FONT.sb, fontSize: 22, lineHeight: 28, color: C.ink, letterSpacing: -0.2 },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(20,22,31,0.12)' },
  first: { borderTopWidth: 0 },
  title: { fontFamily: FONT.sb, fontSize: 16, lineHeight: 22, color: C.ink },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent },
  thumb: { width: 84, height: 84, borderRadius: R.control + 2, backgroundColor: C.raised },
});
