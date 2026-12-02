import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../../components/Composer';
import { Avatar, Button, Icon, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, updateDoc, useCollection, useDoc } from '../../lib/db';
import { ago, hostOf, htmlToText, textToHtml, type News, type Reply } from '../../lib/domain';
import { C } from '../../lib/theme';

export default function NewsItem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { uid, nameOf, isBanned } = useAuth();
  const { doc: n, loading } = useDoc<News>('news/' + id);
  const { docs: comments } = useCollection<Reply>(`news/${id}/comments`, { orderBy: 'createdAt', dir: 'asc' });

  if (!n) return <View style={{ flex: 1, padding: 24 }}>{!loading && <Text style={s.h2}>Bericht niet gevonden</Text>}</View>;
  const item = n;
  const photo = item.photo && /^https?:/.test(item.photo) ? item.photo : null;

  async function comment(text: string) {
    if (!uid) return 'Log in om te reageren.';
    if (isBanned) return 'Je account is geblokkeerd.';
    try {
      await addDoc(`news/${item.id}/comments`, { text, textHtml: textToHtml(text), mentions: [], author: uid, createdAt: Date.now(), likes: [], parent: null, replyTo: null });
      updateDoc('news/' + item.id, { commentCount: (item.commentCount || 0) + 1 }).catch(() => {});
      return null;
    } catch (e: any) {
      return 'Reageren lukte niet: ' + (e?.message || 'onbekende fout');
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <FlatList
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 24 }}
        data={comments.filter((c) => !c.deleted)}
        keyExtractor={(c) => c.id}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 8 }}>
            {photo && <Image source={{ uri: photo }} style={st.photo} contentFit="cover" />}
            <Text style={s.muted}>{ago(item.createdAt)}</Text>
            <Text style={st.title}>{item.title}</Text>
            <Text style={st.body} selectable>{item.body || htmlToText(item.bodyHtml)}</Text>
            {!!item.source && (
              <Pressable style={st.src} onPress={() => Linking.openURL(item.source!)}>
                <Icon name="link" color={C.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: C.ink }}>{item.sourceName || hostOf(item.source) || 'Bron'}</Text>
                  <Text style={s.muted}>{hostOf(item.source)}</Text>
                </View>
                <Icon name="open-outline" color={C.muted} />
              </Pressable>
            )}
            <Text style={[s.h3, { marginTop: 6 }]}>Reacties</Text>
          </View>
        }
        renderItem={({ item: c }) => (
          <View style={st.comment}>
            <View style={s.row}>
              <Avatar id={c.author} size={28} />
              <Text style={{ flex: 1, fontWeight: '700', color: C.ink }}>{nameOf(c.author)}</Text>
              <Text style={s.muted}>{ago(c.createdAt)}</Text>
            </View>
            <Text style={st.body}>{c.text || htmlToText(c.textHtml)}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={s.muted}>Nog geen reacties.</Text>}
      />
      {uid ? (
        <Composer placeholder="Reageer op dit bericht…" onSend={comment} bottomInset={insets.bottom} />
      ) : (
        <View style={{ padding: 12, paddingBottom: insets.bottom + 12, backgroundColor: C.card }}>
          <Button title="Log in om te reageren" onPress={() => router.navigate('/account')} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  photo: { width: '100%', height: 200, borderRadius: 18, backgroundColor: C.soft },
  title: { fontSize: 22, fontWeight: '800', color: C.ink, lineHeight: 28 },
  body: { fontSize: 15, color: C.ink, lineHeight: 22 },
  src: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 14, padding: 12 },
  comment: { backgroundColor: C.card, borderRadius: 16, padding: 12, gap: 8 },
});
