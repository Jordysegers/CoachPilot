import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { catColors } from '../../components/PostCard';
import { Composer } from '../../components/Composer';
import { Avatar, Button, Icon, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, deleteDoc, updateDoc, useCollection, useDoc, type WithId } from '../../lib/db';
import { ago, catOf, htmlToText, textToHtml, type Post, type Reply } from '../../lib/domain';
import { C, shadow } from '../../lib/theme';

export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { uid, nameOf, isMod, isBanned } = useAuth();
  const { doc: p, loading } = useDoc<Post>('posts/' + id);
  const { docs: replies } = useCollection<Reply>(`posts/${id}/replies`, { orderBy: 'createdAt', dir: 'asc' });

  // Reacties met hun antwoorden eronder (parent = id van de bovenliggende reactie).
  const ordered = useMemo(() => {
    const vis = replies.filter((r) => !r.deleted);
    const tops = vis.filter((r) => !r.parent);
    const out: { r: WithId<Reply>; child: boolean }[] = [];
    tops.forEach((t) => {
      out.push({ r: t, child: false });
      vis.filter((r) => r.parent === t.id).forEach((c) => out.push({ r: c, child: true }));
    });
    vis.filter((r) => r.parent && !tops.some((t) => t.id === r.parent)).forEach((r) => out.push({ r, child: false }));
    return out;
  }, [replies]);

  if (!p) return <View style={{ flex: 1, padding: 24 }}>{!loading && <Text style={s.h2}>Onderwerp niet gevonden</Text>}</View>;
  const post = p;
  const cat = catOf(post.cat);
  const cc = catColors(cat.hue);
  const liked = !!uid && (post.likes || []).includes(uid);

  async function toggleLike(path: string, likes: string[] = []) {
    if (!uid) return router.navigate('/account');
    const next = likes.includes(uid) ? likes.filter((x) => x !== uid) : [...likes, uid];
    try {
      await updateDoc(path, { likes: next });
    } catch {}
  }

  async function reply(text: string) {
    if (!uid) return 'Log in om te reageren.';
    if (isBanned) return 'Je account is geblokkeerd.';
    const r: Reply = { text, textHtml: textToHtml(text), mentions: [], photos: [], author: uid, createdAt: Date.now(), likes: [], parent: null, replyTo: null };
    try {
      await addDoc(`posts/${post.id}/replies`, r);
      await updateDoc('posts/' + post.id, { replyCount: (post.replyCount || 0) + 1, lastAt: Date.now() });
      return null;
    } catch (e: any) {
      return 'Reageren lukte niet: ' + (e?.message || 'onbekende fout');
    }
  }

  function removePost() {
    Alert.alert('Onderwerp verwijderen?', 'Dit kan niet ongedaan worden gemaakt.', [
      { text: 'Annuleer', style: 'cancel' },
      {
        text: 'Verwijder',
        style: 'destructive',
        onPress: async () => {
          try {
            for (const r of replies) await deleteDoc(`posts/${post.id}/replies/${r.id}`);
            await deleteDoc('posts/' + post.id);
            router.back();
          } catch {
            Alert.alert('Verwijderen lukte niet.');
          }
        },
      },
    ]);
  }

  const canDelete = !!uid && (uid === post.author || isMod);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: cat.t }} />
      <FlatList
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 24 }}
        data={ordered}
        keyExtractor={(x) => x.r.id}
        ListHeaderComponent={
          <View style={[st.post, { marginBottom: 6 }]}>
            <View style={s.row}>
              <Avatar id={post.author} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={st.name}>{nameOf(post.author)}</Text>
                <Text style={s.muted}>{ago(post.createdAt)}</Text>
              </View>
              <Text style={[st.cat, { backgroundColor: cc.bg, color: cc.fg }]}>{cat.t}</Text>
            </View>
            <Text style={st.title}>{post.title}</Text>
            <Text style={st.body} selectable>{post.body || htmlToText(post.bodyHtml)}</Text>
            {(post.photos || []).filter((u) => /^https?:/.test(u)).map((u) => (
              <Image key={u} source={{ uri: u }} style={st.photo} contentFit="cover" />
            ))}
            {post.place?.id && (
              <Pressable onPress={() => router.push(`/parking/${post.place!.id}`)}>
                <Text style={{ color: C.accent, fontWeight: '700' }}>📍 {post.place.name}</Text>
              </Pressable>
            )}
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Pressable style={[st.like, liked && st.likeOn]} onPress={() => toggleLike('posts/' + post.id, post.likes)}>
                <Icon name={liked ? 'thumbs-up' : 'thumbs-up-outline'} size={14} color={liked ? C.accent : C.muted} />
                <Text style={[st.likeT, liked && { color: C.accent }]}>{post.likes?.length || 0} Nuttig</Text>
              </Pressable>
              {canDelete && <Button title="Verwijder" kind="danger" icon="trash-outline" onPress={removePost} style={{ paddingVertical: 7, paddingHorizontal: 12 }} />}
            </View>
            <Text style={[s.h3, { marginTop: 8 }]}>
              {ordered.length ? `${ordered.length} ${ordered.length === 1 ? 'reactie' : 'reacties'}` : 'Nog geen reacties – help als eerste!'}
            </Text>
          </View>
        }
        renderItem={({ item: { r, child } }) => {
          const on = !!uid && (r.likes || []).includes(uid);
          return (
            <View style={[st.reply, child && { marginLeft: 28 }]}>
              <View style={s.row}>
                <Avatar id={r.author} size={28} />
                <Text style={[st.name, { flex: 1 }]}>{nameOf(r.author)}</Text>
                <Text style={s.muted}>{ago(r.createdAt)}</Text>
              </View>
              <Text style={st.body} selectable>{r.text || htmlToText(r.textHtml)}</Text>
              {(r.photos || []).filter((u) => /^https?:/.test(u)).map((u) => (
                <Image key={u} source={{ uri: u }} style={st.photo} contentFit="cover" />
              ))}
              <Pressable style={[st.like, on && st.likeOn, { alignSelf: 'flex-start' }]} onPress={() => toggleLike(`posts/${post.id}/replies/${r.id}`, r.likes)}>
                <Icon name={on ? 'thumbs-up' : 'thumbs-up-outline'} size={13} color={on ? C.accent : C.muted} />
                <Text style={[st.likeT, on && { color: C.accent }]}>{r.likes?.length || 0}</Text>
              </Pressable>
            </View>
          );
        }}
      />
      {uid ? (
        <Composer placeholder="Schrijf een reactie…" onSend={reply} bottomInset={insets.bottom} />
      ) : (
        <View style={{ padding: 12, paddingBottom: insets.bottom + 12, backgroundColor: C.card }}>
          <Button title="Log in om te reageren" onPress={() => router.navigate('/account')} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  post: { backgroundColor: C.card, borderRadius: 20, padding: 16, gap: 10, ...shadow, shadowOpacity: 0.05 },
  name: { fontWeight: '700', fontSize: 14, color: C.ink },
  cat: { fontSize: 11, fontWeight: '700', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden', maxWidth: '45%' },
  title: { fontSize: 20, fontWeight: '800', color: C.ink, lineHeight: 25 },
  body: { fontSize: 15, color: C.ink, lineHeight: 22 },
  photo: { width: '100%', height: 200, borderRadius: 14, backgroundColor: C.soft },
  reply: { backgroundColor: C.card, borderRadius: 16, padding: 12, gap: 8 },
  like: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 6 },
  likeOn: { backgroundColor: C.accentSoft },
  likeT: { fontSize: 12, fontWeight: '700', color: C.muted },
});
