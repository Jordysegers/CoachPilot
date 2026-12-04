// Tekst met tikbare @vermeldingen en foto's eronder.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type React from 'react';
import { Linking, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { parseBB, plainOf, safeUrl, type BBNode } from '../lib/bbcode';
import type { Mention } from '../lib/notify';
import { C, FONT, R, T } from '../lib/theme';

/** Tekst met BBCode-opmaak en tikbare @vermeldingen. */
export function RichText({ text, mentions, style }: { text: string; mentions?: unknown[]; style?: TextStyle }) {
  const ms = ((mentions || []) as Mention[]).filter((m) => m && m.id && m.name);
  const nodes = parseBB(text || '');
  // Blokken: citaten worden een eigen vlak, de rest loopt als tekst door.
  const blocks: BBNode[][] = [[]];
  const quotes: Record<number, Extract<BBNode, { tag: string }>> = {};
  for (const n of nodes) {
    if (typeof n !== 'string' && n.tag === 'quote') {
      quotes[blocks.length] = n;
      blocks.push([], []);
    } else blocks[blocks.length - 1].push(n);
  }
  return (
    <View style={{ gap: 8 }}>
      {blocks.map((b, i) => {
        const q = quotes[i];
        if (q)
          return (
            <View key={i} style={st.quote}>
              {!!q.arg && <Text style={[T.label, { color: C.ink2 }]}>{q.arg} schreef</Text>}
              <RichText text={q.kids.map(plainBB).join('')} mentions={mentions} style={{ ...style, color: C.ink2 }} />
            </View>
          );
        const lead = trimBlock(b);
        if (!lead.length) return null;
        return (
          <Text key={i} style={[T.body, style]} selectable>
            {lead.map((n, k) => inline(n, k, ms))}
          </Text>
        );
      })}
    </View>
  );
}

/** Zet een deelboom terug naar BBCode (voor citaten in citaten). */
function plainBB(n: BBNode): string {
  if (typeof n === 'string') return n;
  return `[${n.tag}${n.arg ? '=' + n.arg : ''}]${n.kids.map(plainBB).join('')}[/${n.tag}]`;
}

/** Witregels rond een citaat weghalen. */
function trimBlock(b: BBNode[]) {
  const l = [...b];
  if (typeof l[0] === 'string') l[0] = (l[0] as string).replace(/^\s*\n/, '');
  const e = l.length - 1;
  if (typeof l[e] === 'string') l[e] = (l[e] as string).replace(/\n\s*$/, '');
  return l.filter((x) => x !== '');
}

function inline(n: BBNode, key: number, ms: Mention[]): React.ReactNode {
  if (typeof n === 'string') return withMentions(n, key, ms);
  const kids = n.kids.map((c, i) => inline(c, i, ms));
  switch (n.tag) {
    case 'b':
      return <Text key={key} style={{ fontFamily: FONT.sb }}>{kids}</Text>;
    case 'i':
      return <Text key={key} style={{ fontStyle: 'italic' }}>{kids}</Text>;
    case 'u':
      return <Text key={key} style={{ textDecorationLine: 'underline' }}>{kids}</Text>;
    case 's':
      return <Text key={key} style={{ textDecorationLine: 'line-through' }}>{kids}</Text>;
    case 'code':
      return <Text key={key} style={st.code}>{plainOf(n)}</Text>;
    case 'url': {
      const u = safeUrl(n.arg || plainOf(n));
      if (!u) return <Text key={key}>{kids}</Text>;
      return (
        <Text key={key} style={{ color: C.accentText, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(u).catch(() => {})} accessibilityRole="link">
          {kids}
        </Text>
      );
    }
    default:
      return <Text key={key}>{kids}</Text>;
  }
}

function withMentions(text: string, key: number, ms: Mention[]): React.ReactNode {
  if (!ms.length) return <Text key={key}>{text}</Text>;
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
    <Text key={key}>
      {parts.map((x, i) =>
        typeof x === 'string' ? (
          x
        ) : (
          <Text key={i} style={{ color: C.accentText, fontFamily: FONT.m }} onPress={() => router.push(`/user/${x.id}`)} accessibilityRole="link">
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
  quote: { borderLeftWidth: 3, borderLeftColor: 'rgba(20,22,31,0.16)', backgroundColor: C.raised, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, gap: 4 },
  code: { fontFamily: 'Menlo', fontSize: 14, backgroundColor: C.raised, color: C.ink },
  one: { width: '100%', height: 220, borderRadius: R.control, backgroundColor: C.raised },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  cell: { width: '49%', aspectRatio: 1.3, borderRadius: R.control, backgroundColor: C.raised },
});
