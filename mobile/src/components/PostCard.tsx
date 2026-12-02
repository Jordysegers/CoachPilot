import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import type { WithId } from '../lib/db';
import { ago, catOf, htmlToText, type Post } from '../lib/domain';
import { C, shadow } from '../lib/theme';
import { Avatar, Icon } from './ui';

export function catColors(hue: number) {
  return { bg: `hsl(${hue}, 85%, 94%)`, fg: `hsl(${hue}, 55%, 32%)` };
}

export function PostCard({ p }: { p: WithId<Post> }) {
  const { nameOf, uid } = useAuth();
  const cat = catOf(p.cat);
  const cc = catColors(cat.hue);
  const body = p.body || htmlToText(p.bodyHtml);
  const open = !(p.replyCount || 0);
  return (
    <Pressable onPress={() => router.push(`/post/${p.id}`)} style={[st.card, open && { borderColor: '#FFE3A3' }]}>
      <View style={st.head}>
        <Avatar id={p.author} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={st.name} numberOfLines={1}>{nameOf(p.author)}</Text>
          <Text style={st.meta}>{ago(p.createdAt)}</Text>
        </View>
        {p.pinned && <Text style={st.pin}>📌 Vast</Text>}
        <Text style={[st.cat, { backgroundColor: cc.bg, color: cc.fg }]} numberOfLines={1}>{cat.t}</Text>
      </View>
      <Text style={st.title}>{p.title}</Text>
      {!!body && <Text style={st.body} numberOfLines={2}>{body}</Text>}
      <View style={st.foot}>
        <View style={st.fi}>
          <Icon name="chatbubble-outline" size={14} color={C.muted} />
          <Text style={st.meta}>{p.replyCount || 0}</Text>
        </View>
        <View style={st.fi}>
          <Icon name={uid && p.likes?.includes(uid) ? 'thumbs-up' : 'thumbs-up-outline'} size={14} color={C.muted} />
          <Text style={st.meta}>{p.likes?.length || 0}</Text>
        </View>
        {p.place?.name ? <Text style={[st.meta, { color: C.accent, flexShrink: 1 }]} numberOfLines={1}>📍 {p.place.name}</Text> : null}
        {open && <Text style={st.help}>Kun jij helpen?</Text>}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 20, padding: 14, gap: 8, borderWidth: 1.5, borderColor: 'transparent', ...shadow, shadowOpacity: 0.05 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontWeight: '700', fontSize: 13, color: C.ink },
  meta: { fontSize: 12, color: C.muted, fontWeight: '600' },
  cat: { fontSize: 11, fontWeight: '700', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden', maxWidth: '45%' },
  pin: { fontSize: 11, fontWeight: '700', color: C.accent },
  title: { fontSize: 16, fontWeight: '700', color: C.ink, lineHeight: 21 },
  body: { fontSize: 14, color: C.muted, lineHeight: 19 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  fi: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  help: { marginLeft: 'auto', fontSize: 12, fontWeight: '700', color: '#8A5A00' },
});
