// Privégesprek met een vriend.
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../../components/Composer';
import { FriendButtons } from '../../components/FriendButtons';
import { Avatar, Card } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCollection } from '../../lib/db';
import { pairId, useSocial } from '../../lib/social';
import { C, R, T } from '../../lib/theme';

type Msg = { text: string; photos?: string[]; author: string; createdAt: number };

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { uid, nameOf } = useAuth();
  const { stateOf, send, markRead, chats } = useSocial();
  const pid = uid ? pairId(uid, id) : null;
  const { docs } = useCollection<Msg>(pid ? `chats/${pid}/messages` : null, { orderBy: 'createdAt', dir: 'desc', limit: 300 });
  const friends = stateOf(id) === 'friends';
  const chat = chats.find((c) => c.id === pid);

  useEffect(() => {
    if (chat?.unread?.[uid || '']) markRead(id);
  }, [chat, id, uid, markRead]);

  async function onSend(text: string, { photos }: { photos: string[] }) {
    try {
      await send(id, text, photos);
      return null;
    } catch (e: any) {
      return e?.message || 'Versturen lukte niet. Controleer je verbinding.';
    }
  }

  const first = nameOf(id).split(' ')[0];
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 44}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Pressable onPress={() => router.push(`/user/${id}`)} style={st.who} accessibilityRole="link">
              <Avatar id={id} size={28} />
              <Text style={T.bodyM} numberOfLines={1}>{nameOf(id)}</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        inverted
        data={docs}
        keyExtractor={(m) => m.id}
        keyboardDismissMode="interactive"
        contentContainerStyle={{ padding: 16, gap: 8, flexGrow: 1 }}
        renderItem={({ item: m, index }) => {
          const mine = m.author === uid;
          const older = docs[index + 1];
          const day = new Date(m.createdAt).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
          const newDay = !older || new Date(older.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
          return (
            <View style={{ gap: 8 }}>
              {newDay && <Text style={[T.meta, { alignSelf: 'center' }]}>{day}</Text>}
              <View style={[st.bubble, mine ? st.mine : st.theirs]}>
                {(m.photos || []).filter((u) => /^https?:/.test(u)).map((u) => (
                  <Image key={u} source={{ uri: u }} style={st.photo} contentFit="cover" />
                ))}
                {!!m.text && <Text style={[T.body, mine && { color: C.white }]}>{m.text}</Text>}
                <Text style={[T.meta, { alignSelf: 'flex-end' }, mine && { color: 'rgba(255,255,255,0.8)' }]}>
                  {new Date(m.createdAt).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={{ flex: 1, justifyContent: 'center', transform: [{ scaleY: -1 }] }}>
            <Text style={[T.small, { textAlign: 'center' }]}>Stuur {first} een eerste bericht</Text>
          </View>
        }
      />
      {friends ? (
        <Composer placeholder={`Bericht aan ${first}`} onSend={onSend} bottomInset={insets.bottom} photos maxLength={1000} keepKeyboard />
      ) : (
        <Card style={{ margin: 12, marginBottom: insets.bottom + 12, gap: 12 }}>
          <Text style={T.bodyM}>Jullie zijn (nog) geen vrienden</Text>
          <Text style={T.small}>Alleen vrienden kunnen elkaar berichten sturen.</Text>
          <FriendButtons id={id} />
        </Card>
      )}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 240 },
  bubble: { maxWidth: '80%', borderRadius: R.card, paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.accent, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: C.card, borderBottomLeftRadius: 4 },
  photo: { width: 200, height: 152, borderRadius: R.control },
});
