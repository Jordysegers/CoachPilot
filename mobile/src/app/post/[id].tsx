// Een vraag met reacties: antwoorden op reacties, foto's, @vermeldingen, "meest nuttig",
// bewerken, en een moderatiebalk (vastzetten, sluiten, verplaatsen, verwijderen).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../../components/Composer';
import { Photos, RichText } from '../../components/RichText';
import { Avatar, Button, Empty, Icon, Pill, PSign, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, deleteDoc, updateDoc, useCollection, useDoc, type WithId } from '../../lib/db';
import { ago, htmlToText, plural, textToHtml, type Post, type Reply } from '../../lib/domain';
import { useCats } from '../../lib/cats';
import { useBlocks, useContentMenu } from '../../lib/moderation';
import { notify } from '../../lib/notify';
import { C, R, shadowSm, T } from '../../lib/theme';

type P = Post & { locked?: boolean; bestReply?: string | null; editedAt?: number };
type Rp = WithId<Reply & { editedAt?: number }>;

export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { uid, nameOf, isMod, isModId, isBanned } = useAuth();
  const { blocked } = useBlocks();
  const { cats, catOf } = useCats();
  const menu = useContentMenu();
  const { doc: p, loading } = useDoc<P>('posts/' + id);
  const { docs: replies } = useCollection<Reply>(`posts/${id}/replies`, { orderBy: 'createdAt', dir: 'asc' });
  const [replyTo, setReplyTo] = useState<Rp | null>(null);

  const vis = useMemo(() => (replies as Rp[]).filter((r) => !r.deleted && !blocked.has(r.author)), [replies, blocked]);
  // Reacties met hun antwoorden eronder (parent = id van de bovenliggende reactie).
  const ordered = useMemo(() => {
    const ids = new Set(vis.map((r) => r.id));
    const tops = vis.filter((r) => !r.parent || !ids.has(r.parent));
    const out: { r: Rp; child: boolean }[] = [];
    // Het gekozen goede antwoord (met zijn reacties) staat bovenaan.
    const good = tops.findIndex((t) => t.id === p?.bestReply);
    if (good > 0) tops.unshift(...tops.splice(good, 1));
    tops.forEach((t) => {
      out.push({ r: t, child: false });
      vis.filter((r) => r.parent === t.id).forEach((c) => out.push({ r: c, child: true }));
    });
    return out;
  }, [vis, p?.bestReply]);

  if (!p) return <Empty loading={loading} text="Deze vraag bestaat niet meer" icon="chatbubble-outline" />;
  const post = p;
  const cat = catOf(post.cat);
  const liked = !!uid && (post.likes || []).includes(uid);
  const best =
    (post.bestReply && vis.find((r) => r.id === post.bestReply)) ||
    vis.reduce<Rp | null>((m, r) => ((r.likes || []).length > (m?.likes || []).length ? r : m), null);
  const bestId = best && (post.bestReply === best.id || (best.likes || []).length >= 2) ? best.id : null;
  const goodId = post.bestReply && vis.some((r) => r.id === post.bestReply) ? post.bestReply : null;
  const canEdit = (author: string) => !!uid && (uid === author || isMod);
  const canBest = !post.locked && !!uid && (isMod || post.author === uid);

  async function toggleLike(path: string, item: { likes?: string[]; author: string }, replyId: string | null) {
    if (!uid) return router.push('/login');
    const likes = item.likes || [];
    const adding = !likes.includes(uid);
    try {
      await updateDoc(path, { likes: adding ? [...likes, uid] : likes.filter((x) => x !== uid) });
      if (adding) notify(uid, [{ to: item.author, type: 'like', postId: post.id, title: post.title, replyId }]);
    } catch {
      Alert.alert('Dat lukte niet', 'Controleer je verbinding.');
    }
  }

  async function reply(text: string, { photos, mentions }: { photos: string[]; mentions: { id: string; name: string }[] }) {
    if (!uid) return 'Log in om te reageren';
    if (isBanned) return 'Je account is geblokkeerd';
    const parent = replyTo;
    const r: Reply = {
      text,
      textHtml: textToHtml(text),
      mentions,
      photos,
      author: uid,
      createdAt: Date.now(),
      likes: [],
      parent: parent ? parent.parent || parent.id : null,
      replyTo: parent ? parent.author : null,
    };
    try {
      await addDoc(`posts/${post.id}/replies`, r);
      await updateDoc('posts/' + post.id, { replyCount: (post.replyCount || 0) + 1, lastAt: Date.now() });
      const base = { postId: post.id, title: post.title };
      notify(uid, [
        ...mentions.map((m) => ({ ...base, to: m.id, type: 'mention' })),
        parent ? { ...base, to: parent.author, type: 'rreply' } : null,
        { ...base, to: post.author, type: 'reply' },
      ]);
      setReplyTo(null);
      return null;
    } catch {
      return 'Versturen lukte niet. Controleer je verbinding.';
    }
  }

  async function setPost(patch: Partial<P>) {
    try {
      await updateDoc('posts/' + post.id, patch);
    } catch {
      Alert.alert('Opslaan lukte niet', 'Controleer je verbinding.');
    }
  }

  function removePost() {
    Alert.alert('Vraag verwijderen?', 'De vraag en alle reacties verdwijnen.', [
      { text: 'Annuleer', style: 'cancel' },
      {
        text: 'Verwijder',
        style: 'destructive',
        onPress: async () => {
          try {
            for (const r of replies) await deleteDoc(`posts/${post.id}/replies/${r.id}`).catch(() => {});
            await deleteDoc('posts/' + post.id);
            router.back();
          } catch {
            Alert.alert('Verwijderen lukte niet');
          }
        },
      },
    ]);
  }

  function removeReply(r: Rp) {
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

  function postMenu() {
    const opts: { label: string; run: () => void; destructive?: boolean }[] = [];
    if (canEdit(post.author)) opts.push({ label: 'Bewerken', run: () => router.push({ pathname: '/post/edit', params: { id: post.id } }) });
    if (isMod) {
      opts.push({ label: post.pinned ? 'Losmaken' : 'Vastzetten bovenaan', run: () => setPost({ pinned: !post.pinned }) });
      opts.push({ label: post.locked ? 'Heropenen' : 'Sluiten voor reacties', run: () => setPost({ locked: !post.locked }) });
      opts.push({ label: 'Verplaatsen naar categorie', run: moveCat });
    }
    const target = { author: post.author, excerpt: post.body || post.title, postId: post.id, postTitle: post.title };
    if (!opts.length) return menu(target, canEdit(post.author) ? removePost : undefined);
    if (post.author !== uid) opts.push({ label: 'Melden of blokkeren', run: () => menu(target) });
    if (canEdit(post.author)) opts.push({ label: 'Verwijderen', destructive: true, run: removePost });
    sheet(opts);
  }

  function moveCat() {
    sheet(cats.map((c) => ({ label: (c.id === post.cat ? '✓ ' : '') + c.t, run: () => setPost({ cat: c.id }) })));
  }

  function replyMenu(r: Rp) {
    const opts: { label: string; run: () => void; destructive?: boolean }[] = [];
    if (canBest) opts.push({ label: post.bestReply === r.id ? 'Geen goed antwoord meer' : 'Markeer als goed antwoord', run: () => setPost({ bestReply: post.bestReply === r.id ? null : r.id }) });
    if (canEdit(r.author)) opts.push({ label: 'Bewerken', run: () => router.push({ pathname: '/post/edit', params: { id: post.id, reply: r.id } }) });
    if (r.author !== uid || !opts.length) {
      if (!opts.length) return menu({ author: r.author, excerpt: r.text || '', postId: post.id, postTitle: post.title, replyId: r.id }, canEdit(r.author) ? () => removeReply(r) : undefined);
      opts.push({ label: 'Melden of blokkeren', run: () => menu({ author: r.author, excerpt: r.text || '', postId: post.id, postTitle: post.title, replyId: r.id }) });
    }
    if (canEdit(r.author)) opts.push({ label: 'Verwijderen', destructive: true, run: () => removeReply(r) });
    sheet(opts);
  }

  const n = vis.length;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 44}>
      <Stack.Screen options={{ title: cat.t }} />
      <FlatList
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 24 }}
        data={ordered}
        keyExtractor={(x) => x.r.id}
        keyboardDismissMode="interactive"
        ListHeaderComponent={
          <View style={{ gap: 16, marginBottom: 8 }}>
            <View style={st.post}>
              <View style={st.row}>
                {post.pinned && <Tag text="Vastgezet" />}
                {post.locked && <Tag text="Gesloten" tone="danger" />}
              </View>
              <Text style={T.h2}>{post.title}</Text>
              <Author id={post.author} at={post.createdAt} size={28} mod={isModId(post.author)} />
              <RichText text={post.body || htmlToText(post.bodyHtml)} mentions={post.mentions} />
              <Photos urls={post.photos} big />
              {!!post.editedAt && <Text style={T.meta}>Bewerkt {ago(post.editedAt)}</Text>}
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
                  onPress={() => toggleLike('posts/' + post.id, post, null)}
                  a11y="Markeer als nuttig"
                />
                <Pressable hitSlop={12} style={{ marginLeft: 'auto', padding: 4 }} accessibilityLabel="Meer opties" onPress={postMenu}>
                  <Icon name="ellipsis-horizontal" size={20} />
                </Pressable>
              </View>
            </View>
            <Text style={T.h3}>{n ? plural(n, 'reactie', 'reacties') : 'Nog geen reacties'}</Text>
          </View>
        }
        renderItem={({ item: { r, child } }) => {
          const on = !!uid && (r.likes || []).includes(uid);
          const isGood = r.id === goodId;
          const isBest = !isGood && !goodId && r.id === bestId;
          return (
            <View style={[st.reply, child && { marginLeft: 24 }, isGood && st.good]}>
              {isGood && (
                <View style={st.row}>
                  <Icon name="checkmark-circle" size={16} color={C.gold} />
                  <Text style={[T.label, { color: C.gold }]}>Goed antwoord · gekozen door {post.author === uid ? 'jou' : nameOf(post.author)}</Text>
                </View>
              )}
              {isBest && (
                <View style={st.row}>
                  <Icon name="thumbs-up" size={14} color={C.ink2} />
                  <Text style={T.label}>Meest nuttig</Text>
                </View>
              )}
              <Author id={r.author} at={r.createdAt} size={24} mod={isModId(r.author)} to={child && r.replyTo ? nameOf(r.replyTo) : undefined} />
              <RichText text={r.text || htmlToText(r.textHtml)} mentions={r.mentions} />
              <Photos urls={r.photos} />
              {!!r.editedAt && <Text style={T.meta}>Bewerkt</Text>}
              <View style={st.row}>
                <Pill
                  icon={on ? 'thumbs-up' : 'thumbs-up-outline'}
                  label={String(r.likes?.length || 0)}
                  on={on}
                  onPress={() => toggleLike(`posts/${post.id}/replies/${r.id}`, r, r.id)}
                  a11y="Markeer als nuttig"
                />
                {canBest && !child && r.author !== post.author && (
                  <Pressable
                    onPress={() => setPost({ bestReply: isGood ? null : r.id })}
                    hitSlop={8}
                    style={[st.goodBtn, isGood && { backgroundColor: C.goldSoft }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isGood }}
                    accessibilityLabel={isGood ? 'Goed antwoord, tik om terug te draaien' : 'Markeer als goed antwoord'}
                  >
                    <Icon name={isGood ? 'checkmark-circle' : 'checkmark-circle-outline'} size={16} color={isGood ? C.gold : C.ink2} />
                    <Text style={[T.smallM, { color: isGood ? C.gold : C.ink2 }]}>{isGood ? 'Goed antwoord' : 'Goed antwoord?'}</Text>
                  </Pressable>
                )}
                {!post.locked && !!uid && (
                  <Pressable onPress={() => setReplyTo(r)} hitSlop={8} style={st.textBtn} accessibilityRole="button">
                    <Text style={[T.smallM, { color: C.ink2 }]}>Antwoorden</Text>
                  </Pressable>
                )}
                <Pressable hitSlop={12} style={{ marginLeft: 'auto', padding: 4 }} accessibilityLabel="Meer opties" onPress={() => replyMenu(r)}>
                  <Icon name="ellipsis-horizontal" size={20} />
                </Pressable>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          post.locked ? undefined : (
            <Text style={T.small}>{post.author === uid ? 'Nog geen reacties. Collega’s krijgen je vraag te zien in Community.' : 'Weet jij het antwoord? Help je collega als eerste.'}</Text>
          )
        }
      />
      {post.locked ? (
        <View style={[st.locked, { paddingBottom: insets.bottom + 12 }]}>
          <Icon name="lock-closed-outline" size={16} />
          <Text style={T.small}>Deze vraag is gesloten voor nieuwe reacties</Text>
        </View>
      ) : uid ? (
        <Composer
          placeholder={replyTo ? 'Schrijf je antwoord' : 'Schrijf een reactie. Typ @ om iemand te noemen'}
          onSend={reply}
          bottomInset={insets.bottom}
          photos
          mentions
          bbcode
          replyTo={replyTo ? nameOf(replyTo.author) : null}
          onCancelReply={() => setReplyTo(null)}
        />
      ) : (
        <View style={{ padding: 12, paddingBottom: insets.bottom + 12, backgroundColor: C.card }}>
          <Button title="Log in om te reageren" onPress={() => router.push('/login')} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function Author({ id, at, size, mod, to }: { id: string; at: number; size: number; mod?: boolean; to?: string }) {
  const { nameOf, isProId } = useAuth();
  return (
    <View style={st.row}>
      <Pressable style={[st.row, { flex: 1 }]} onPress={() => router.push(`/user/${id}`)} accessibilityRole="link" hitSlop={6}>
        <Avatar id={id} size={size} />
        <Text style={[T.smallM, { flexShrink: 1 }]} numberOfLines={1}>{nameOf(id)}</Text>
        {mod && <Tag text="Beheerder" tone="accent" />}
        {!mod && isProId(id) && <Icon name="star" size={12} color={C.star} />}
        {!!to && <Text style={T.meta} numberOfLines={1}>aan {to}</Text>}
      </Pressable>
      <Text style={T.meta}>{ago(at)}</Text>
    </View>
  );
}

function sheet(opts: { label: string; run: () => void; destructive?: boolean }[]) {
  if (!opts.length) return;
  if (Platform.OS === 'ios')
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [...opts.map((o) => o.label), 'Annuleer'],
        cancelButtonIndex: opts.length,
        destructiveButtonIndex: opts.map((o, i) => (o.destructive ? i : -1)).filter((i) => i >= 0),
      },
      (i) => i < opts.length && opts[i].run(),
    );
  else Alert.alert('', undefined, [...opts.map((o) => ({ text: o.label, onPress: o.run })), { text: 'Annuleer', style: 'cancel' as const }]);
}

const st = StyleSheet.create({
  post: { backgroundColor: C.card, borderRadius: R.card, padding: 16, gap: 12, ...shadowSm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.raised, borderRadius: R.control, paddingHorizontal: 12, height: 44 },
  reply: { backgroundColor: C.card, borderRadius: R.card, padding: 12, gap: 8 },
  best: { borderWidth: 1, borderColor: C.accent },
  good: { borderWidth: 1.5, borderColor: '#E8B53A', backgroundColor: C.goldSoft },
  goodBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 10, borderRadius: 16 },
  textBtn: { height: 32, justifyContent: 'center', paddingHorizontal: 8 },
  locked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, backgroundColor: C.card },
});
