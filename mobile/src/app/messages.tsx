// Privéberichten: alle gesprekken, nieuwste eerst.
import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type React from 'react';
import { Avatar, Button, Empty } from '../components/ui';
import { useAuth } from '../lib/auth';
import { ago } from '../lib/domain';
import { useSocial } from '../lib/social';
import { C, T, TONE } from '../lib/theme';

export function ChatList({ header, bottom = 48 }: { header?: React.ReactElement; bottom?: number }) {
  const { uid, nameOf } = useAuth();
  const { chats, unreadOf, friends } = useSocial();
  return (
    <FlatList
      data={chats}
      keyExtractor={(c) => c.id}
      contentContainerStyle={{ padding: 16, paddingBottom: bottom }}
      ListHeaderComponent={header}
      renderItem={({ item: c, index }) => {
        const other = c.users.find((u) => u !== uid) || '';
        const un = unreadOf(c);
        return (
          <Pressable onPress={() => router.push(`/chat/${other}`)} style={({ pressed }) => [st.row, index > 0 && st.sep, pressed && { opacity: 0.6 }]} accessibilityRole="button">
            <Avatar id={other} size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={un ? T.bodyM : T.body} numberOfLines={1}>{nameOf(other)}</Text>
              <Text style={[T.small, un ? { color: C.ink } : null]} numberOfLines={1}>{(c.lastBy === uid ? 'Jij: ' : '') + (c.lastText || '')}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={T.meta}>{c.lastAt ? ago(c.lastAt) : ''}</Text>
              {un > 0 && (
                <View style={st.badge}>
                  <Text style={[T.label, { color: C.white, fontSize: 11 }]}>{un > 9 ? '9+' : un}</Text>
                </View>
              )}
            </View>
          </Pressable>
        );
      }}
      ListEmptyComponent={
        <View style={{ gap: 12 }}>
          <Empty
            icon="chatbubbles-outline"
            text={friends.length ? 'Nog geen gesprekken. Tik op een vriend om een bericht te sturen.' : 'Nog geen gesprekken. Voeg eerst collega’s toe als vriend, dan kun je ze een bericht sturen.'}
          />
          <Button title="Naar Vrienden" kind="soft" icon="people-outline" onPress={() => router.push('/friends')} />
        </View>
      }
    />
  );
}

export default function Messages() {
  return <ChatList />;
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 8 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: TONE.hang, alignItems: 'center', justifyContent: 'center' },
});
