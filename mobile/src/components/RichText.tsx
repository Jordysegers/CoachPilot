// Tekst met tikbare @vermeldingen en foto's eronder.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import type { Mention } from '../lib/notify';
import { C, R, T } from '../lib/theme';

export function RichText({ text, mentions, style }: { text: string; mentions?: unknown[]; style?: TextStyle }) {
  const ms = ((mentions || []) as Mention[]).filter((m) => m && m.id && m.name);
  if (!ms.length) return <Text style={[T.body, style]} selectable>{text}</Text>;
  const parts: (string | Mention)[] = [];
  let rest = text;
  for (;;) {
    let hit: { i: number; m: Mention } | null = null;
    for (const m of ms) {
      const i = rest.indexOf('@' + m.name);
      if (i >= 0 && (!hit || i < hit.i)) hit = { i, m };
    }
    if (!hit) {
      parts.push(rest);
      break;
    }
    parts.push(rest.slice(0, hit.i), hit.m);
    rest = rest.slice(hit.i + hit.m.name.length + 1);
  }
  return (
    <Text style={[T.body, style]} selectable>
      {parts.map((x, i) =>
        typeof x === 'string' ? (
          x
        ) : (
          <Text key={i} style={{ color: C.accentText, fontFamily: T.bodyM.fontFamily }} onPress={() => router.push(`/user/${x.id}`)} accessibilityRole="link">
            @{x.name}
          </Text>
        ),
      )}
    </Text>
  );
}

export function Photos({ urls, big }: { urls?: string[]; big?: boolean }) {
  const list = (urls || []).filter((u) => /^https?:/.test(u)).slice(0, 4);
  if (!list.length) return null;
  if (list.length === 1) return <Image source={{ uri: list[0] }} style={[st.one, !big && { height: 168 }]} contentFit="cover" />;
  return (
    <View style={st.grid}>
      {list.map((u) => (
        <Image key={u} source={{ uri: u }} style={st.cell} contentFit="cover" />
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  one: { width: '100%', height: 220, borderRadius: R.control, backgroundColor: C.raised },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  cell: { width: '49%', aspectRatio: 1.3, borderRadius: R.control, backgroundColor: C.raised },
});
