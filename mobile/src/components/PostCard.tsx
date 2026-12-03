import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import type { WithId } from '../lib/db';
import { useCats } from '../lib/cats';
import { ago, htmlToText, type Post } from '../lib/domain';
import { C, R, shadowSm, T } from '../lib/theme';
import { Avatar, Icon } from './ui';

export function PostCard({ p }: { p: WithId<Post> }) {
  const { nameOf } = useAuth();
  const { catOf } = useCats();
  const cat = catOf(p.cat);
  const body = p.body || htmlToText(p.bodyHtml);
  const n = p.replyCount || 0;
  return (
    <Pressable
      onPress={() => router.push(`/post/${p.id}`)}
      style={({ pressed }) => [st.card, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
    >
      <View style={st.top}>
        {p.pinned && <Icon name="pin" size={14} color={C.accentText} />}
        <Text style={T.label} numberOfLines={1}>{cat.t}</Text>
      </View>
      <Text style={T.h3}>{p.title}</Text>
      {!!body && <Text style={T.small} numberOfLines={2}>{body}</Text>}
      <View style={st.foot}>
        <Avatar id={p.author} size={20} />
        <Text style={[T.meta, { flexShrink: 1 }]} numberOfLines={1}>
          {nameOf(p.author)} · {ago(p.createdAt)}
        </Text>
        <View style={st.right}>
          {n === 0 ? (
            <Text style={[T.label, { color: C.accentText }]}>Nog geen antwoord</Text>
          ) : (
            <>
              <Icon name="chatbubble-outline" size={14} />
              <Text style={T.meta}>{n}</Text>
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.card, padding: 16, gap: 8, ...shadowSm },
  top: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
});
