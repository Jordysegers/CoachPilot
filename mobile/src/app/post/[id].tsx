// Een vraag met reacties: antwoorden op reacties, foto's, @vermeldingen, "meest nuttig",
// bewerken, en een moderatiebalk (vastzetten, sluiten, verplaatsen, verwijderen).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../../components/Composer';
import { Photos, RichText } from '../../components/RichText';
import { Avatar, Button, Empty, Icon, PSign, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, deleteDoc, updateDoc, useCollection, useDoc, type WithId } from '../../lib/db';
import { ago, htmlToText, plural, textToHtml, type Post, type Reply } from '../../lib/domain';
import { useCats } from '../../lib/cats';
import { useBlocks, useContentMenu } from '../../lib/moderation';
import { notify } from '../../lib/notify';
import { C, FONT, R, shadowSm, T } from '../../lib/theme';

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
  // Gesprekken: een reactie met de antwoorden erop. Het gekozen goede antwoord staat bovenaan.
  const threads = useMemo(() => {
    const ids = new Set(vis.map((r) => r.id));
    const tops = vis.filter((r) => !r.parent || !ids.has(r.parent));
    const good = tops.findIndex((t) => t.id === p?.bestReply);
    if (good > 0) tops.unshift(...tops.splice(good, 1));
    return tops.map((t) => ({ r: t, kids: vis.filter((r) => r.parent === t.id) }));
  }, [vis, p?.bestReply]);

  if (!p) return <Empty loading={loading} text="Deze vraag bestaat niet meer" icon="chatbubble-outline" />;
  const post = p;
  const cat = catOf(post.cat);
  const tip = post.type === 'tip';
  const liked = !!uid && (post.likes || []).includes(uid);
  const best =
    (post.bestReply && vis.find((r) => r.id === post.bestReply)) ||
    vis.reduce<Rp | null>((m, r) => ((r.likes || []).length > (m?.likes || []).length ? r : m), null);
  const bestId = !tip && best && (post.bestReply === best.id || (best.likes || []).length >= 2) ? best.id : null;
  const goodId = !tip && post.bestReply && vis.some((r) => r.id === post.bestReply) ? post.bestReply : null;
  const canEdit = (author: string) => !!uid && (uid === author || isMod);
  const canBest = !tip && !post.locked && !!uid && (isMod || post.author === uid);

  async function toggleLike(path: string, item: { likes?: string[]; author: string }, replyId: string | null) {
    if (!uid) return router.push('/login');
    if (item.author === uid) return; // je eigen bericht kun je niet nuttig vinden
    const likes = item.likes || [];
    const adding = !likes.includes(uid);
    try {
      await updateDoc(path, { likes: adding ? [...likes, uid] : likes.filter((x) => x !== uid) });
      if (adding) notify(uid, [{ to: item.author, type: 'like', postId: post.id, title: post.title, replyId }]);
    } catch {
      Alert.alert('Dat lukte niet', 'Controleer je verbinding.');
    }
  }

  async function reply(text: string, { photos, mentions, html }: { photos: string[]; mentions: { id: string; name: string }[]; html?: string }) {
    if (!uid) return 'Log in om te reageren';
    if (isBanned) return 'Je account is geblokkeerd';
    const parent = replyTo;
    const r: Reply = {
      text,
      textHtml: html || textToHtml(text),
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

  function renderReply(r: Rp, child: boolean, isGood: boolean) {
    const on = !!uid && (r.likes || []).includes(uid);
    const isBest = !isGood && !goodId && r.id === bestId;
    const size = child ? 28 : 36;
    return (
      <View style={st.reply}>
        <Pressable onPress={() => router.push(`/user/${r.author}`)} accessibilityRole="link" accessibilityLabel={nameOf(r.author)}>
          <Avatar id={r.author} size={size} />
        </Pressable>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={st.row}>
            <Text style={[T.smallM, { color: C.ink, flexShrink: 1 }]} numberOfLines={1}>{nameOf(r.author)}</Text>
            {isModId(r.author) && <Tag text="Beheerder" tone="accent" />}
            <Text style={[T.meta, { marginLeft: 'auto' }]}>{ago(r.createdAt)}</Text>
          </View>
          {isBest && (
            <View style={st.row}>
              <Icon name="thumbs-up" size={12} color={C.accentText} />
              <Text style={[T.label, { color: C.accentText }]}>Meest nuttig</Text>
            </View>
          )}
          {child && !!r.replyTo && r.replyTo !== r.author && <Text style={T.meta}>Antwoord aan {nameOf(r.replyTo)}</Text>}
          <RichText html={r.textHtml} text={r.text} mentions={r.mentions} />
          <Photos urls={r.photos} />
          {!!r.editedAt && <Text style={T.meta}>Bewerkt</Text>}
          <View style={[st.row, { gap: 4, marginLeft: -8 }]}>
            {r.author === uid ? (
              <Likes n={r.likes?.length || 0} />
            ) : (
              <Act icon={on ? 'thumbs-up' : 'thumbs-up-outline'} label={r.likes?.length ? String(r.likes.length) : ''} on={on} onPress={() => toggleLike(`posts/${post.id}/replies/${r.id}`, r, r.id)} a11y="Markeer als nuttig" />
            )}
            {!post.locked && !!uid && <Act icon="arrow-undo-outline" label="Antwoord" onPress={() => setReplyTo(r)} />}
            {canBest && !child && r.author !== post.author && (
              <Act
                icon={isGood ? 'checkmark-circle' : 'checkmark-circle-outline'}
                label={isGood ? 'Gekozen' : 'Goed antwoord?'}
                gold={isGood}
                onPress={() => setPost({ bestReply: isGood ? null : r.id })}
                a11y={isGood ? 'Goed antwoord, tik om terug te draaien' : 'Markeer als goed antwoord'}
              />
            )}
            <Pressable hitSlop={12} style={st.more} accessibilityLabel="Meer opties" onPress={() => replyMenu(r)}>
              <Icon name="ellipsis-horizontal" size={18} />
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 44}>
      <Stack.Screen options={{ title: cat.t }} />
      <FlatList
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 }}
        data={threads}
        keyExtractor={(x) => x.r.id}
        keyboardDismissMode="interactive"
        ListHeaderComponent={
          <View style={{ gap: 20, marginBottom: 4 }}>
            <View style={st.post}>
              {(tip || post.pinned || post.locked) && (
                <View style={st.row}>
                  {tip && <Tag text="Melding" tone="accent" />}
                  {post.pinned && <Tag text="Vastgezet" />}
                  {post.locked && <Tag text="Gesloten" tone="danger" />}
                </View>
              )}
              {post.author === uid && !post.likes?.length ? (
                // Eigen vraag zonder 'nuttig': geen lege voetregel, de opties staan naast de titel.
                <View style={[st.row, { alignItems: 'flex-start' }]}>
                  <Text style={[st.title, { flex: 1 }]}>{post.title}</Text>
                  <Pressable hitSlop={12} style={[st.more, { marginRight: -6 }]} accessibilityLabel="Meer opties" onPress={postMenu}>
                    <Icon name="ellipsis-horizontal" size={20} />
                  </Pressable>
                </View>
              ) : (
                <Text style={st.title}>{post.title}</Text>
              )}
              <Author id={post.author} at={post.createdAt} size={28} mod={isModId(post.author)} />
              {!!(post.body || post.bodyHtml) && <RichText html={post.bodyHtml} text={post.body} mentions={post.mentions} />}
              <Photos urls={post.photos} big />
              {!!post.editedAt && <Text style={T.meta}>Bewerkt {ago(post.editedAt)}</Text>}
              {post.place?.id && (
                <Pressable style={st.place} onPress={() => router.push(`/parking/${post.place!.id}`)} accessibilityRole="link">
                  <PSign size={24} />
                  <Text style={[T.smallM, { flex: 1 }]} numberOfLines={1}>{post.place.name}</Text>
                  <Icon name="chevron-forward" size={16} />
                </Pressable>
              )}
              {!(post.author === uid && !post.likes?.length) && (
              <View style={[st.row, st.postFoot]}>
                {post.author === uid ? (
                  <Likes n={post.likes?.length || 0} word />
                ) : (
                  <Act icon={liked ? 'thumbs-up' : 'thumbs-up-outline'} label={post.likes?.length ? `${post.likes.length} nuttig` : 'Nuttig'} on={liked} onPress={() => toggleLike('posts/' + post.id, post, null)} a11y="Markeer als nuttig" />
                )}
                <Pressable hitSlop={12} style={st.more} accessibilityLabel="Meer opties" onPress={postMenu}>
                  <Icon name="ellipsis-horizontal" size={20} />
                </Pressable>
              </View>
              )}
            </View>
            {n > 0 && <Text style={st.count}>{plural(n, 'reactie', 'reacties')}</Text>}
          </View>
        }
        renderItem={({ item: { r, kids } }) => {
          const isGood = r.id === goodId;
          return (
            <View style={[st.thread, isGood && st.good]}>
              {isGood && (
                <View style={[st.row, { marginBottom: 12 }]}>
                  <Icon name="checkmark-circle" size={18} color={C.gold} />
                  <Text style={[T.smallM, { color: '#8A5E05', flex: 1 }]}>Goed antwoord · gekozen door {post.author === uid ? 'jou' : nameOf(post.author)}</Text>
                </View>
              )}
              {renderReply(r, false, isGood)}
              {kids.map((c) => (
                <View key={c.id} style={st.kid}>
                  {renderReply(c, true, false)}
                </View>
              ))}
            </View>
          );
        }}
        ListEmptyComponent={
          post.locked ? undefined : (
            <Text style={[T.small, { textAlign: 'center', paddingVertical: 12 }]}>
              {tip
                ? 'Nog geen reacties. Weet je er meer van? Vul het aan.'
                : post.author === uid
                  ? 'Nog geen reacties. Collega’s zien je vraag bij Vragen.'
                  : 'Weet jij het antwoord? Help je collega als eerste.'}
            </Text>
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
          placeholder={replyTo ? 'Schrijf je antwoord' : tip ? 'Reageer of vul aan' : 'Schrijf een antwoord'}
          onSend={reply}
          bottomInset={insets.bottom}
          photos
          mentions
          rich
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

/** Kleine actieknop onder een bericht: icoon met tekst, zonder vlak. */
function Act({ icon, label, on, gold, onPress, a11y }: { icon: any; label: string; on?: boolean; gold?: boolean; onPress: () => void; a11y?: string }) {
  const color = gold ? C.gold : on ? C.accentText : C.ink2;
  return (
    <Pressable onPress={onPress} hitSlop={6} style={({ pressed }) => [st.act, (on || gold) && { backgroundColor: gold ? C.goldSoft : C.accentSoft }, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={a11y || label} accessibilityState={{ selected: !!(on || gold) }}>
      <Icon name={icon} size={16} color={color} />
      {!!label && <Text style={[T.smallM, { color, fontVariant: ['tabular-nums'] }]}>{label}</Text>}
    </Pressable>
  );
}

/** Alleen het aantal, voor je eigen bericht (dat kun je zelf niet nuttig vinden). */
function Likes({ n, word }: { n: number; word?: boolean }) {
  if (!n) return word ? <View style={{ height: 32 }} /> : null;
  return (
    <View style={[st.act, { paddingLeft: 8 }]} accessibilityLabel={`${n} keer nuttig gevonden`}>
      <Icon name="thumbs-up" size={16} color={C.muted} />
      <Text style={[T.smallM, { color: C.muted, fontVariant: ['tabular-nums'] }]}>{word ? `${n} nuttig` : n}</Text>
    </View>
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
  post: { backgroundColor: C.card, borderRadius: R.card, borderCurve: 'continuous', padding: 20, gap: 14, ...shadowSm },
  title: { fontFamily: FONT.sb, fontSize: 24, lineHeight: 30, letterSpacing: -0.4, color: C.ink },
  postFoot: { marginTop: 2, marginLeft: -8 },
  count: { fontFamily: FONT.sb, fontSize: 15, lineHeight: 20, color: C.ink2, marginLeft: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.raised, borderRadius: R.control, paddingHorizontal: 12, height: 44 },
  thread: { backgroundColor: C.card, borderRadius: R.card, borderCurve: 'continuous', padding: 16, paddingBottom: 10, gap: 12, ...shadowSm },
  good: { borderWidth: 1.5, borderColor: '#E8B53A', backgroundColor: '#FFFBF0' },
  reply: { flexDirection: 'row', gap: 12 },
  kid: { marginLeft: 48, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  act: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 8, borderRadius: 16 },
  more: { marginLeft: 'auto', width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  locked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, backgroundColor: C.card },
});
