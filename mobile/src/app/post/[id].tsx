// Een vraag met reacties: antwoorden op reacties, foto's, @vermeldingen, "meest nuttig",
// bewerken, en een moderatiebalk (vastzetten, sluiten, verplaatsen, verwijderen).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, FlatList, Share, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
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
import { F, C, FONT, R, shadowSm, T } from '../../lib/theme';

type P = Post & { locked?: boolean; bestReply?: string | null; editedAt?: number };
type Rp = WithId<Reply & { editedAt?: number }>;

export default function Thread() {
  const { id, reply: wantReply } = useLocalSearchParams<{ id: string; reply?: string }>();
  const insets = useSafeAreaInsets();
  const { uid, nameOf, isMod, isModId, isBanned } = useAuth();
  const { blocked } = useBlocks();
  const { cats, catOf } = useCats();
  const menu = useContentMenu();
  const { doc: p, loading } = useDoc<P>('posts/' + id);
  const { docs: replies } = useCollection<Reply>(`posts/${id}/replies`, { orderBy: 'createdAt', dir: 'asc' });
  const [replyTo, setReplyTo] = useState<Rp | null>(null);
  const [focusN, setFocusN] = useState(0);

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
  const photo = post.type === 'photo';
  const noBest = tip || photo;
  const liked = !!uid && (post.likes || []).includes(uid);
  const best =
    (post.bestReply && vis.find((r) => r.id === post.bestReply)) ||
    vis.reduce<Rp | null>((m, r) => ((r.likes || []).length > (m?.likes || []).length ? r : m), null);
  const bestId = !noBest && best && (post.bestReply === best.id || (best.likes || []).length >= 2) ? best.id : null;
  const goodId = !noBest && post.bestReply && vis.some((r) => r.id === post.bestReply) ? post.bestReply : null;
  const canEdit = (author: string) => !!uid && (uid === author || isMod);
  const canBest = !noBest && !post.locked && !!uid && (isMod || post.author === uid);

  async function toggleLike(path: string, item: { likes?: string[]; author: string }, replyId: string | null) {
    if (!uid) return router.push('/login');
    if (item.author === uid) return; // je eigen bericht kun je niet nuttig vinden
    const likes = item.likes || [];
    const adding = !likes.includes(uid);
    try {
      await updateDoc(path, { likes: adding ? [...likes, uid] : likes.filter((x) => x !== uid) });
      if (adding) notify(uid, [{ to: item.author, type: 'like', postId: post.id, title: post.title || 'je foto', replyId }]);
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
      const base = { postId: post.id, title: post.title || 'je foto' };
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
    const nL = r.likes?.length || 0;
    return (
      <View style={[st.reply, child && { marginLeft: 46 }]}>
        <Pressable onPress={() => router.push(`/user/${r.author}`)} accessibilityRole="link" accessibilityLabel={nameOf(r.author)}>
          <Avatar id={r.author} size={child ? 28 : 36} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <View style={[st.bubble, isGood && st.bubbleGood]}>
            <View style={st.row}>
              <Text style={st.rName} numberOfLines={1}>{nameOf(r.author)}</Text>
              {isModId(r.author) && (
                <View style={st.badge}>
                  <Icon name="shield-checkmark" size={11} color={C.accentText} />
                  <Text style={st.badgeT}>Beheerder</Text>
                </View>
              )}
            </View>
            {isGood && (
              <View style={[st.row, { gap: 4, marginTop: 2 }]}>
                <Icon name="checkmark-circle" size={13} color={C.gold} />
                <Text style={[st.badgeT, { color: '#8A5E05' }]}>Goed antwoord · gekozen door {post.author === uid ? 'jou' : nameOf(post.author)}</Text>
              </View>
            )}
            {isBest && (
              <View style={[st.row, { gap: 4, marginTop: 2 }]}>
                <Icon name="heart" size={12} color={C.danger} />
                <Text style={[st.badgeT, { color: C.danger }]}>Meest nuttig</Text>
              </View>
            )}
            {child && !!r.replyTo && r.replyTo !== r.author && <Text style={[T.meta, { marginTop: 2 }]}>Antwoord aan {nameOf(r.replyTo)}</Text>}
            <View style={{ marginTop: 2 }}>
              <RichText html={r.textHtml} text={r.text} mentions={r.mentions} />
            </View>
          </View>
          <Photos urls={r.photos} />
          <View style={st.rActs}>
            <Text style={T.meta}>{ago(r.createdAt)}{r.editedAt ? ' · bewerkt' : ''}</Text>
            {r.author === uid ? (
              nL > 0 && <Text style={st.rAct}>{nL} nuttig</Text>
            ) : (
              <Pressable onPress={() => toggleLike(`posts/${post.id}/replies/${r.id}`, r, r.id)} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel="Markeer als nuttig">
                <Text style={[st.rAct, on && { color: C.danger }]}>{on ? `Nuttig · ${nL}` : nL ? `Nuttig · ${nL}` : 'Nuttig'}</Text>
              </Pressable>
            )}
            {!post.locked && !!uid && (
              <Pressable onPress={() => setReplyTo(r)} hitSlop={8} accessibilityRole="button">
                <Text style={st.rAct}>Antwoord</Text>
              </Pressable>
            )}
            {canBest && !child && r.author !== post.author && (
              <Pressable onPress={() => setPost({ bestReply: isGood ? null : r.id })} hitSlop={8} accessibilityRole="button">
                <Text style={[st.rAct, isGood && { color: C.gold }]}>{isGood ? 'Gekozen' : 'Goed antwoord'}</Text>
              </Pressable>
            )}
            <Pressable hitSlop={12} style={{ marginLeft: 'auto' }} accessibilityLabel="Meer opties" onPress={() => replyMenu(r)}>
              <Icon name="ellipsis-horizontal" size={16} />
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  const share = () => {
    const body = post.body || htmlToText(post.bodyHtml);
    Share.share({ message: `${[post.title, body].filter(Boolean).join('\n\n')}\n\nGezien in BusConnect`, ...(photo && post.photos?.[0] ? { url: post.photos[0] } : {}) });
  };
  const nLikes = post.likes?.length || 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 44}>
      <Stack.Screen options={{ title: photo ? 'Foto' : tip ? 'Melding' : 'Vraag' }} />
      <FlatList
        style={{ backgroundColor: C.bg }}
        contentContainerStyle={{ paddingBottom: 24 }}
        data={threads}
        keyExtractor={(x) => x.r.id}
        keyboardDismissMode="interactive"
        ListHeaderComponent={
          <View>
            <View style={st.post}>
              <View style={st.head}>
                <Pressable onPress={() => router.push(`/user/${post.author}`)} hitSlop={4} accessibilityRole="link" accessibilityLabel={nameOf(post.author)}>
                  <Avatar id={post.author} size={44} />
                </Pressable>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={st.row}>
                    <Text style={st.pName} numberOfLines={1}>{nameOf(post.author)}</Text>
                    <Icon name="chevron-forward" size={13} color={C.muted} />
                    <Text style={st.pCat} numberOfLines={1}>{photo ? 'Foto' : cat.t}</Text>
                  </View>
                  <View style={[st.row, { gap: 6 }]}>
                    {isModId(post.author) && (
                      <View style={st.badge}>
                        <Icon name="shield-checkmark" size={11} color={C.accentText} />
                        <Text style={st.badgeT}>Beheerder</Text>
                      </View>
                    )}
                    {tip && (
                      <View style={[st.badge, { backgroundColor: '#FCE8E6' }]}>
                        <Icon name="megaphone" size={11} color="#B0352A" />
                        <Text style={[st.badgeT, { color: '#B0352A' }]}>Melding</Text>
                      </View>
                    )}
                    {post.pinned && <Tag text="Vastgezet" />}
                    {post.locked && <Tag text="Gesloten" tone="danger" />}
                    <Text style={T.meta}>{ago(post.createdAt)}{post.editedAt ? ' · bewerkt' : ''}</Text>
                  </View>
                </View>
                <Pressable hitSlop={12} style={st.more} accessibilityLabel="Meer opties" onPress={postMenu}>
                  <Icon name="ellipsis-horizontal" size={20} />
                </Pressable>
              </View>

              {!!post.title && <Text style={st.title}>{post.title}</Text>}
              {!!(post.body || post.bodyHtml) && <RichText html={post.bodyHtml} text={post.body} mentions={post.mentions} />}
              <Photos urls={post.photos} big />
              {post.place?.id && (
                <Pressable style={st.place} onPress={() => router.push(`/parking/${post.place!.id}`)} accessibilityRole="link">
                  <PSign size={24} />
                  <Text style={[T.smallM, { flex: 1 }]} numberOfLines={1}>{post.place.name}</Text>
                  <Icon name="chevron-forward" size={16} />
                </Pressable>
              )}

              {(nLikes > 0 || n > 0) && (
                <View style={[st.row, { justifyContent: 'space-between' }]}>
                  <Text style={T.meta}>{nLikes ? `${nLikes} vond${nLikes === 1 ? '' : 'en'} dit ${photo ? 'leuk' : 'nuttig'}` : ''}</Text>
                  <Text style={T.meta}>{n ? plural(n, 'reactie', 'reacties') : ''}</Text>
                </View>
              )}
              <View style={st.bar}>
                <Pressable
                  onPress={() => toggleLike('posts/' + post.id, post, null)}
                  disabled={post.author === uid}
                  style={({ pressed }) => [st.barBtn, pressed && { opacity: 0.5 }, post.author === uid && { opacity: 0.4 }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: liked, disabled: post.author === uid }}
                  accessibilityLabel="Markeer als nuttig"
                >
                  <Icon name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? C.danger : C.ink2} />
                  <Text style={[st.barT, liked && { color: C.danger }]}>{photo ? 'Leuk' : 'Nuttig'}</Text>
                </Pressable>
                <Pressable onPress={() => {
                    if (!uid) return router.push('/login');
                    setReplyTo(null);
                    setFocusN((x) => x + 1);
                  }} style={({ pressed }) => [st.barBtn, pressed && { opacity: 0.5 }]} accessibilityRole="button">
                  <Icon name="chatbubble-outline" size={19} color={C.ink2} />
                  <Text style={st.barT}>{tip || photo ? 'Reageer' : 'Beantwoord'}</Text>
                </Pressable>
                <Pressable onPress={share} style={({ pressed }) => [st.barBtn, pressed && { opacity: 0.5 }]} accessibilityRole="button">
                  <Icon name="arrow-redo-outline" size={19} color={C.ink2} />
                  <Text style={st.barT}>Deel</Text>
                </Pressable>
              </View>
            </View>
            {n > 0 && <Text style={st.count}>Reacties</Text>}
          </View>
        }
        renderItem={({ item: { r, kids } }) => {
          const isGood = r.id === goodId;
          return (
            <View style={st.thread}>
              {renderReply(r, false, isGood)}
              {kids.map((c) => (
                <View key={c.id} style={{ marginTop: 10 }}>
                  {renderReply(c, true, false)}
                </View>
              ))}
            </View>
          );
        }}
        ListEmptyComponent={
          post.locked ? undefined : (
            <Text style={[T.small, { textAlign: 'center', paddingVertical: 24, paddingHorizontal: 24 }]}>
              {photo
                ? 'Nog geen reacties. Zeg iets leuks.'
                : tip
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
          placeholder={photo ? 'Reageer' : replyTo ? 'Schrijf je antwoord' : tip ? 'Reageer of vul aan' : 'Schrijf een antwoord'}
          onSend={reply}
          bottomInset={insets.bottom}
          photos
          mentions
          rich
          replyTo={replyTo ? nameOf(replyTo.author) : null}
          onCancelReply={() => setReplyTo(null)}
          autoFocus={wantReply === '1'}
          focusKey={focusN}
        />
      ) : (
        <View style={{ padding: 12, paddingBottom: insets.bottom + 12, backgroundColor: C.card }}>
          <Button title="Log in om te reageren" onPress={() => router.push('/login')} />
        </View>
      )}
    </KeyboardAvoidingView>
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
  post: { backgroundColor: C.card, padding: 16, paddingBottom: 4, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pName: { ...F.sb, fontSize: 15, color: C.ink, flexShrink: 0, maxWidth: '62%' },
  pCat: { ...F.m, fontSize: 15, color: C.ink2, flexShrink: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: C.accentSoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  badgeT: { ...F.m, fontSize: 11, color: C.accentText },
  title: { ...F.b, fontSize: 22, lineHeight: 28, color: C.ink },
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, marginTop: 2 },
  barBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46 },
  barT: { ...F.m, fontSize: 15, color: C.ink2 },
  count: { ...F.sb, fontSize: 17, color: C.ink, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, backgroundColor: C.card, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.raised, borderRadius: R.control, paddingHorizontal: 12, height: 44 },
  thread: { backgroundColor: C.card, paddingHorizontal: 16, paddingVertical: 8 },
  reply: { flexDirection: 'row', gap: 10 },
  bubble: { alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: '#F0F2F5', borderRadius: 18, borderCurve: 'continuous', paddingHorizontal: 12, paddingVertical: 8 },
  bubbleGood: { backgroundColor: '#FFF8E6', borderWidth: 1, borderColor: '#E8B53A' },
  rName: { ...F.sb, fontSize: 14, color: C.ink, flexShrink: 1 },
  rActs: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 12, paddingTop: 4, minHeight: 28 },
  rAct: { ...F.sb, fontSize: 13, color: C.ink2 },
  more: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  locked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, backgroundColor: C.card },
});
