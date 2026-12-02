import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../../components/Composer';
import { Avatar, Button, Empty, Icon, Pill, PSign } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, deleteDoc, updateDoc, useCollection, useDoc, type WithId } from '../../lib/db';
import { ago, catOf, htmlToText, plural, textToHtml, type Post, type Reply } from '../../lib/domain';
import { useBlocks, useContentMenu } from '../../lib/moderation';
import { C, R, shadowSm, T } from '../../lib/theme';

export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { uid, nameOf, isMod, isBanned } = useAuth();
  const { blocked } = useBlocks();
  const menu = useContentMenu();
  const { doc: p, loading } = useDoc<Post>('posts/' + id);
  const { docs: replies } = useCollection<Reply>(`posts/${id}/replies`, { orderBy: 'createdAt', dir: 'asc' });

  // Reacties met hun antwoorden eronder (parent = id van de bovenliggende reactie).
  const ordered = useMemo(() => {
    const vis = replies.filter((r) => !r.deleted && !blocked.has(r.author));
    const tops = vis.filter((r) => !r.parent);
    const out: { r: WithId<Reply>; child: boolean }[] = [];
    tops.forEach((t) => {
      out.push({ r: t, child: false });
      vis.filter((r) => r.parent === t.id).forEach((c) => out.push({ r: c, child: true }));
    });
    vis.filter((r) => r.parent && !tops.some((t) => t.id === r.parent)).forEach((r) => out.push({ r, child: false }));
    return out;
  }, [replies, blocked]);

  if (!p) return <Empty loading={loading} text="Deze vraag bestaat niet meer" icon="chatbubble-outline" />;
  const post = p;
  const cat = catOf(post.cat);
  const liked = !!uid && (post.likes || []).includes(uid);

  async function toggleLike(path: string, likes: string[] = []) {
    if (!uid) return router.push('/login');
    const next = likes.includes(uid) ? likes.filter((x) => x !== uid) : [...likes, uid];
    try {
      await updateDoc(path, { likes: next });
    } catch {
      Alert.alert('Dat lukte niet', 'Controleer je verbinding.');
    }
  }

  async function reply(text: string) {
    if (!uid) return 'Log in om te reageren';
    if (isBanned) return 'Je account is geblokkeerd';
    const r: Reply = { text, textHtml: textToHtml(text), mentions: [], photos: [], author: uid, createdAt: Date.now(), likes: [], parent: null, replyTo: null };
    try {
      await addDoc(`posts/${post.id}/replies`, r);
      await updateDoc('posts/' + post.id, { replyCount: (post.replyCount || 0) + 1, lastAt: Date.now() });
      return null;
    } catch {
      return 'Versturen lukte niet. Controleer je verbinding.';
    }
  }

  const canDelete = (author: string) => !!uid && (uid === author || isMod);

  function removePost() {
    Alert.alert('Vraag verwijderen?', 'De vraag en alle reacties verdwijnen.', [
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
            Alert.alert('Verwijderen lukte niet');
          }
        },
      },
    ]);
  }

  function removeReply(r: WithId<Reply>) {
    Alert.alert('Reactie verwijderen?', undefined, [
      { text: 'Annuleer', style: 'cancel' },
      {
        text: 'Verwijder',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDoc(`posts/${post.id}/replies/${r.id}`);
            await updateDoc('posts/' + post.id, { replyCount: Math.max(0, (post.replyCount || 1) - 1) });
          } catch {
            Alert.alert('Verwijderen lukte niet');
          }
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 44}>
      <FlatList
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 24 }}
        data={ordered}
        keyExtractor={(x) => x.r.id}
        keyboardDismissMode="interactive"
        ListHeaderComponent={
          <View style={{ gap: 16, marginBottom: 8 }}>
            <View style={st.post}>
              <Text style={T.label}>{cat.t}</Text>
              <Text style={T.h2}>{post.title}</Text>
              <View style={st.row}>
                <Pressable style={[st.row, { flex: 1 }]} onPress={() => router.push(`/user/${post.author}`)} accessibilityRole="link" hitSlop={6}>
                  <Avatar id={post.author} size={28} />
                  <Text style={[T.smallM, { flex: 1 }]} numberOfLines={1}>{nameOf(post.author)}</Text>
                </Pressable>
                <Text style={T.meta}>{ago(post.createdAt)}</Text>
              </View>
              <Text style={T.body} selectable>{post.body || htmlToText(post.bodyHtml)}</Text>
              {(post.photos || []).filter((u) => /^https?:/.test(u)).map((u) => (
                <Image key={u} source={{ uri: u }} style={st.photo} contentFit="cover" />
              ))}
              {post.place?.id && (
                <Pressable style={st.place} onPress={() => router.push(`/parking/${post.place!.id}`)} accessibilityRole="link">
                  <PSign size={24} />
                  <Text style={[T.smallM, { flex: 1 }]} numberOfLines={1}>{post.place.name}</Text>
                  <Icon name="chevron-forward" size={16} />
                </Pressable>
              )}
              <View style={st.row}>
                <Pill
                  icon={liked ? 'thumbs-up' : 'thumbs-up-outline'}
                  label={`${post.likes?.length || 0} nuttig`}
                  on={liked}
                  onPress={() => toggleLike('posts/' + post.id, post.likes)}
                  a11y="Markeer als nuttig"
                />
                <Pressable
                  hitSlop={12}
                  style={{ marginLeft: 'auto', padding: 4 }}
                  accessibilityLabel="Meer opties"
                  onPress={() =>
                    menu(
                      { author: post.author, excerpt: post.body || post.title, postId: post.id, postTitle: post.title },
                      canDelete(post.author) ? removePost : undefined,
                    )
                  }
                >
                  <Icon name="ellipsis-horizontal" size={20} />
                </Pressable>
              </View>
            </View>
            <Text style={T.h3}>{ordered.length ? plural(ordered.length, 'reactie', 'reacties') : 'Nog geen reacties'}</Text>
          </View>
        }
        renderItem={({ item: { r, child } }) => {
          const on = !!uid && (r.likes || []).includes(uid);
          return (
            <View style={[st.reply, child && { marginLeft: 24 }]}>
              <View style={st.row}>
                <Pressable style={[st.row, { flex: 1 }]} onPress={() => router.push(`/user/${r.author}`)} accessibilityRole="link" hitSlop={6}>
                  <Avatar id={r.author} size={24} />
                  <Text style={[T.smallM, { flex: 1 }]} numberOfLines={1}>{nameOf(r.author)}</Text>
                </Pressable>
                <Text style={T.meta}>{ago(r.createdAt)}</Text>
              </View>
              <Text style={T.body} selectable>{r.text || htmlToText(r.textHtml)}</Text>
              {(r.photos || []).filter((u) => /^https?:/.test(u)).map((u) => (
                <Image key={u} source={{ uri: u }} style={st.photo} contentFit="cover" />
              ))}
              <View style={st.row}>
                <Pill
                  icon={on ? 'thumbs-up' : 'thumbs-up-outline'}
                  label={String(r.likes?.length || 0)}
                  on={on}
                  onPress={() => toggleLike(`posts/${post.id}/replies/${r.id}`, r.likes)}
                  a11y="Markeer als nuttig"
                />
                <Pressable
                  hitSlop={12}
                  style={{ marginLeft: 'auto', padding: 4 }}
                  accessibilityLabel="Meer opties"
                  onPress={() =>
                    menu(
                      { author: r.author, excerpt: r.text || '', postId: post.id, postTitle: post.title, replyId: r.id },
                      canDelete(r.author) ? () => removeReply(r) : undefined,
                    )
                  }
                >
                  <Icon name="ellipsis-horizontal" size={20} />
                </Pressable>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={<Text style={T.small}>Weet jij het antwoord? Help je collega als eerste.</Text>}
      />
      {uid ? (
        <Composer placeholder="Schrijf een reactie" onSend={reply} bottomInset={insets.bottom} />
      ) : (
        <View style={{ padding: 12, paddingBottom: insets.bottom + 12, backgroundColor: C.card }}>
          <Button title="Log in om te reageren" onPress={() => router.push('/login')} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  post: { backgroundColor: C.card, borderRadius: R.card, padding: 16, gap: 12, ...shadowSm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  photo: { width: '100%', height: 200, borderRadius: R.control, backgroundColor: C.raised },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.raised, borderRadius: R.control, paddingHorizontal: 12, height: 44 },
  reply: { backgroundColor: C.card, borderRadius: R.card, padding: 12, gap: 8 },
});
