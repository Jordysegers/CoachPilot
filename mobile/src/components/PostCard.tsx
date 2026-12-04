import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { stripBB } from '../lib/bbcode';
import type { WithId } from '../lib/db';
import { useCats } from '../lib/cats';
import { ago, htmlToText, type Post } from '../lib/domain';
import { C, FONT, hueTint, R, T, TINT, TONE, shadowCard } from '../lib/theme';
import { Avatar, Icon, SoftTag } from './ui';

export function PostCard({ p }: { p: WithId<Post> }) {
  const { nameOf } = useAuth();
  const { catOf } = useCats();
  const cat = catOf(p.cat);
  const body = stripBB(p.body || htmlToText(p.bodyHtml));
  const n = p.replyCount || 0;
  const hue = (cat as any).hue ?? 220;
  return (
    <Pressable
      onPress={() => router.push(`/post/${p.id}`)}
      style={({ pressed }) => [st.card, pressed && { backgroundColor: C.raised }]}
      accessibilityRole="button"
    >
      <View style={st.top}>
        {p.type === 'tip' ? (
          <SoftTag icon="megaphone-outline" text={'Melding · ' + cat.t} tint={{ bg: C.accentSoft, fg: C.accentText }} />
        ) : (
          <SoftTag text={cat.t} tint={hueTint(hue)} />
        )}
        {p.pinned && <Icon name="pin" size={14} color={TONE.comm} />}
      </View>
      <Text style={st.title}>{p.title}</Text>
      {!!body && <Text style={T.small} numberOfLines={2}>{body}</Text>}
      <View style={st.foot}>
        <Avatar id={p.author} size={24} />
        <Text style={[T.meta, { flexShrink: 1 }]} numberOfLines={1}>
          {nameOf(p.author)} · {ago(p.createdAt)}
        </Text>
        <View style={[st.count, n === 0 && p.type !== 'tip' && st.open, !!p.bestReply && st.solved]}>
          {p.type === 'tip' ? (
            <>
              <Icon name="chatbubble-outline" size={14} color={C.ink2} />
              <Text style={[T.label, { color: C.ink2, fontVariant: ['tabular-nums'] }]}>{n === 1 ? '1 reactie' : `${n} reacties`}</Text>
            </>
          ) : p.bestReply ? (
            <>
              <Icon name="checkmark-circle" size={14} color={C.gold} />
              <Text style={[T.label, { color: C.gold }]}>Opgelost</Text>
            </>
          ) : n === 0 ? (
            <Text style={[T.label, { color: TINT.amber.fg }]}>Nog geen antwoord</Text>
          ) : (
            <>
              <Icon name="chatbubble-outline" size={14} color={C.ink2} />
              <Text style={[T.label, { color: C.ink2, fontVariant: ['tabular-nums'] }]}>{n === 1 ? '1 antwoord' : `${n} antwoorden`}</Text>
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.card, borderCurve: 'continuous', padding: 18, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.06)', ...shadowCard },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: FONT.sb, fontSize: 17, lineHeight: 23, color: C.ink },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto', height: 24, paddingHorizontal: 8, borderRadius: 12, backgroundColor: C.raised },
  open: { backgroundColor: TINT.amber.bg },
  solved: { backgroundColor: C.goldSoft },
});
