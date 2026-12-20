// Vraag of melding in een lijst: wie, in welke categorie, de vraag zelf en onderin likes, antwoorden en status.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { stripBB } from '../lib/bbcode';
import { updateDoc, type WithId } from '../lib/db';
import { notify } from '../lib/notify';
import { useCats } from '../lib/cats';
import { ago, htmlToText, type Post } from '../lib/domain';
import { C, F, R, T, TINT } from '../lib/theme';
import { Avatar, Icon } from './ui';

/** flat: over de volle breedte zonder hoeken, voor de Vragen-lijst. */
export function PostCard({ p, flat }: { p: WithId<Post>; flat?: boolean }) {
  const { nameOf, isModId, uid } = useAuth();
  const { catOf } = useCats();
  const cat = catOf(p.cat);
  const body = stripBB(p.body || htmlToText(p.bodyHtml));
  const n = p.replyCount || 0;
  // Direct bijwerken op het scherm; de database volgt.
  const [mine, setMine] = useState<string[] | null>(null);
  const list = mine || p.likes || [];
  const likes = list.length;
  const liked = !!uid && list.includes(uid);
  const own = uid === p.author;
  async function like() {
    if (!uid) return router.push('/login');
    if (own) return;
    const next = liked ? list.filter((x) => x !== uid) : [...list, uid];
    setMine(next);
    try {
      await updateDoc('posts/' + p.id, { likes: next });
      if (!liked) notify(uid, [{ to: p.author, type: 'like', postId: p.id, title: p.title, replyId: null }]);
    } catch {
      setMine(list);
      Alert.alert('Dat lukte niet', 'Controleer je verbinding.');
    }
  }
  const tip = p.type === 'tip';
  const photo = (p.photos || []).find((u) => /^https?:/.test(u));
  return (
    <Pressable onPress={() => router.push(`/post/${p.id}`)} style={({ pressed }) => [st.card, flat && st.flat, pressed && { backgroundColor: '#F7F7F9' }]} accessibilityRole="button">
      <View style={st.head}>
        <Pressable onPress={() => router.push(`/user/${p.author}`)} hitSlop={4} accessibilityRole="link" accessibilityLabel={nameOf(p.author)}>
          <Avatar id={p.author} size={40} />
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={st.who}>
            <Text style={st.name} numberOfLines={1}>{nameOf(p.author)}</Text>
            <Icon name="chevron-forward" size={13} color={C.muted} />
            <Text style={st.cat} numberOfLines={1}>{cat.t}</Text>
          </View>
          <View style={st.who}>
            {isModId(p.author) && (
              <View style={st.mod}>
                <Icon name="shield-checkmark" size={11} color={C.accentText} />
                <Text style={st.modT}>Beheerder</Text>
              </View>
            )}
            {tip && (
              <View style={[st.mod, { backgroundColor: TINT.rose.bg }]}>
                <Icon name="megaphone" size={11} color={TINT.rose.fg} />
                <Text style={[st.modT, { color: TINT.rose.fg }]}>Melding</Text>
              </View>
            )}
            <Text style={T.meta}>{ago(p.createdAt)}</Text>
            {!tip && !!p.bestReply && (
              <View style={[st.mod, { backgroundColor: C.goldSoft, marginLeft: 4 }]}>
                <Icon name="checkmark-circle" size={11} color={C.gold} />
                <Text style={[st.modT, { color: '#8A5E05' }]}>Opgelost</Text>
              </View>
            )}
          </View>
        </View>
        {p.pinned && <Icon name="pin" size={15} color={C.muted} />}
      </View>

      <Text style={st.title}>{p.title}</Text>
      {!!body && body !== p.title && <Text style={st.body} numberOfLines={3}>{body}</Text>}
      {photo && <Image source={{ uri: photo }} style={st.photo} contentFit="cover" transition={150} />}

      <View style={st.foot}>
        <Pressable onPress={like} hitSlop={8} style={({ pressed }) => [st.act, pressed && { opacity: 0.5 }]} accessibilityRole="button" accessibilityState={{ selected: liked }} accessibilityLabel={own ? `${likes} keer nuttig gevonden` : liked ? 'Niet meer nuttig' : 'Nuttig'}>
          <Icon name={liked ? 'heart' : 'heart-outline'} size={19} color={liked ? C.danger : C.ink2} />
          <Text style={[st.statT, liked && { color: C.danger }]}>{likes || (own ? 0 : 'Nuttig')}</Text>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id, reply: '1' } })} hitSlop={8} style={({ pressed }) => [st.act, pressed && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel="Reageer">
          <Icon name="chatbubble-outline" size={18} color={C.ink2} />
          <Text style={[st.statT, !tip && n === 0 && { color: TINT.amber.fg }]}>{n ? n : tip ? 'Reageer' : 'Beantwoord'}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => Share.share({ message: `${p.title}${body && body !== p.title ? '\n\n' + body : ''}\n\nGezien in BusConnect` })}
          hitSlop={8}
          style={({ pressed }) => [st.act, pressed && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel="Delen"
        >
          <Icon name="arrow-redo-outline" size={18} color={C.ink2} />
          <Text style={st.statT}>Deel</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.card, borderCurve: 'continuous', padding: 16, gap: 10 },
  flat: { borderRadius: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  name: { ...F.sb, fontSize: 15, color: C.ink, flexShrink: 0, maxWidth: '62%' },
  cat: { ...F.m, fontSize: 15, color: C.ink2, flexShrink: 2 },
  mod: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: C.accentSoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, marginRight: 4 },
  modT: { ...F.m, fontSize: 11, color: C.accentText },
  title: { ...F.sb, fontSize: 17, lineHeight: 23, color: C.ink },
  body: { ...F.r, fontSize: 15, lineHeight: 21, color: C.ink2, marginTop: -4 },
  photo: { width: '100%', height: 180, borderRadius: 12, backgroundColor: C.raised },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  statT: { ...F.m, fontSize: 14, color: C.ink2, fontVariant: ['tabular-nums'] },
  solved: { backgroundColor: C.goldSoft, borderRadius: 8, paddingHorizontal: 8, height: 26 },
});
