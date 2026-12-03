// Meldingen: reacties, vermeldingen, vriendschapsverzoeken en beoordeelde inzendingen.
import { router, Stack } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Empty, Icon } from '../components/ui';
import { useAuth } from '../lib/auth';
import type { WithId } from '../lib/db';
import { ago, plural } from '../lib/domain';
import { useModQueue } from '../lib/modActions';
import type { Notif } from '../lib/notify';
import { notifText, useNotifs } from '../lib/notifs';
import { C, R, T } from '../lib/theme';

export default function Notifications() {
  const { nameOf, isMod } = useAuth();
  const q = useModQueue();
  const modLines = [
    q.reports.length && plural(q.reports.length, 'melding van een bericht', 'meldingen van berichten'),
    q.pending.length && plural(q.pending.length, 'inzending', 'inzendingen') + ' om te beoordelen',
    q.perm.length && plural(q.perm.length, 'sluiting', 'sluitingen') + ' om te bevestigen',
  ].filter(Boolean) as string[];
  const { list, unread, markRead } = useNotifs();
  const shown = list.filter((n) => n.type !== 'dm');

  function open(n: WithId<Notif>) {
    markRead([n]);
    if (n.type === 'friendreq') return router.push('/friends');
    if (n.type === 'friendok' && n.from) return router.push(`/user/${n.from}`);
    if (n.newsId) return router.push(`/news/${n.newsId}`);
    if (n.postId) return router.push(`/post/${n.postId}`);
    if (n.type === 'approved' && n.parking) return router.push(`/parking/${n.parking}`);
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Meldingen',
          headerRight: () =>
            unread ? (
              <Pressable onPress={() => markRead(shown)} hitSlop={8} accessibilityRole="button">
                <Text style={[T.body, { color: C.accentText }]}>Alles gelezen</Text>
              </Pressable>
            ) : null,
        }}
      />
      <FlatList
        data={shown}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        ListHeaderComponent={
          isMod && q.count ? (
            <Pressable onPress={() => router.navigate('/beheer')} style={({ pressed }) => [st.mod, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <View style={st.sys}>
                <Icon name="shield-outline" size={18} color={C.accentText} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={T.bodyM}>{plural(q.count, 'actiepunt', 'actiepunten')} in Beheer</Text>
                {modLines.map((l) => (
                  <Text key={l} style={T.small}>{l}</Text>
                ))}
              </View>
              <Icon name="chevron-forward" size={16} />
            </Pressable>
          ) : undefined
        }
        renderItem={({ item: n, index }) => (
          <Pressable onPress={() => open(n)} style={({ pressed }) => [st.row, index > 0 && st.sep, pressed && { opacity: 0.6 }]} accessibilityRole="button">
            {n.from ? (
              <Avatar id={n.from} size={36} />
            ) : (
              <View style={st.sys}>
                <Icon name="shield-checkmark-outline" size={18} color={C.accentText} />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[n.read ? T.body : T.bodyM]}>{notifText(n, nameOf(n.from))}</Text>
              <Text style={T.meta}>{ago(n.createdAt || 0)}</Text>
            </View>
            {!n.read && <View style={st.dot} accessibilityLabel="Ongelezen" />}
          </Pressable>
        )}
        ListEmptyComponent={<Empty icon="notifications-outline" text="Nog geen meldingen. Als iemand op je vraag reageert, zie je dat hier." />}
      />
    </>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  sys: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  mod: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.card, padding: 16, marginBottom: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.accent },
});
