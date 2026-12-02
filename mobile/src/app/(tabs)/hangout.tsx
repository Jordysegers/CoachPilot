// Hangout: open chat voor iedereen (zelfde collectie "hangout" als de web-app).
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../../components/Composer';
import { Avatar, Button, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, useCollection } from '../../lib/db';
import { ago, type HangoutMsg } from '../../lib/domain';
import { C } from '../../lib/theme';

export default function Hangout() {
  const insets = useSafeAreaInsets();
  const { uid, nameOf, isBanned } = useAuth();
  const { docs } = useCollection<HangoutMsg>('hangout', { orderBy: 'createdAt', dir: 'desc', limit: 200 });
  const msgs = docs.filter((m) => !m.deleted);

  async function send(text: string) {
    if (!uid) return 'Log in om mee te praten.';
    if (isBanned) return 'Je account is geblokkeerd.';
    try {
      await addDoc('hangout', { text, photos: [], author: uid, createdAt: Date.now() });
      return null;
    } catch (e: any) {
      // De database-trigger geeft zelf Nederlandse meldingen (te snel, te lang, …).
      return e?.message || 'Versturen lukte niet.';
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 8, gap: 2 }}>
        <Text style={s.h1}>Hangout</Text>
        <Text style={s.muted}>Even bijpraten met collega’s onderweg. Wees aardig.</Text>
      </View>
      <FlatList
        inverted
        data={msgs}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        renderItem={({ item: m }) => {
          const mine = m.author === uid;
          return (
            <View style={[st.row, mine && { flexDirection: 'row-reverse' }]}>
              {!mine && <Avatar id={m.author} size={30} />}
              <View style={[st.bubble, mine && st.mine]}>
                {!mine && <Text style={st.name}>{nameOf(m.author)}</Text>}
                {!!m.text && <Text style={[st.text, mine && { color: '#fff' }]}>{m.text}</Text>}
                {(m.photos || []).filter((u) => /^https?:/.test(u)).map((u) => (
                  <Image key={u} source={{ uri: u }} style={st.photo} contentFit="cover" />
                ))}
                <Text style={[st.time, mine && { color: 'rgba(255,255,255,0.75)' }]}>{ago(m.createdAt)}</Text>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={<Text style={[s.muted, { textAlign: 'center' }]}>Nog stil hier. Zeg hallo! 👋</Text>}
      />
      {uid ? (
        <Composer placeholder="Bericht…" onSend={send} maxLength={500} />
      ) : (
        <View style={{ padding: 12 }}>
          <Button title="Log in om mee te praten" onPress={() => router.navigate('/account')} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubble: { maxWidth: '78%', backgroundColor: C.card, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  mine: { backgroundColor: C.accent, borderBottomLeftRadius: 18, borderBottomRightRadius: 6 },
  name: { fontSize: 12, fontWeight: '800', color: C.accent },
  text: { fontSize: 15, color: C.ink, lineHeight: 20 },
  time: { fontSize: 10, color: C.muted, alignSelf: 'flex-end' },
  photo: { width: 200, height: 150, borderRadius: 12, marginTop: 4 },
});
