// Tekst met tikbare @vermeldingen en foto's eronder.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type React from 'react';
import { Linking, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { useLightbox } from './Lightbox';
import { parseBB, plainOf, safeUrl, type BBNode } from '../lib/bbcode';
import { htmlToNodes } from '../lib/html';
import type { Mention } from '../lib/notify';
import { C, FONT, R, T } from '../lib/theme';

/** Opgemaakte tekst (HTML van de editor, of BBCode) met tikbare @vermeldingen, lijsten en citaten. */
export function RichText({ text, html, mentions, style }: { text?: string; html?: string; mentions?: unknown[]; style?: TextStyle }) {
  const ms = ((mentions || []) as Mention[]).filter((m) => m && m.id && m.name);
  const nodes = html ? htmlToNodes(html) : parseBB(text || '');
  return <Blocks nodes={nodes} ms={ms} style={style} />;
}

const BLOCKS = new Set(['quote', 'list', 'olist']);

/** Zet knopen om in blokken: lijsten en citaten krijgen een eigen vlak, de rest loopt als tekst. */
function Blocks({ nodes, ms, style }: { nodes: BBNode[]; ms: Mention[]; style?: TextStyle }) {
  const blocks: (BBNode[] | Extract<BBNode, { tag: string }>)[] = [];
  let run: BBNode[] = [];
  for (const n of nodes) {
    if (typeof n !== 'string' && BLOCKS.has(n.tag)) {
      if (run.length) blocks.push(run);
      blocks.push(n);
      run = [];
    } else run.push(n);
  }
  if (run.length) blocks.push(run);
  return (
    <View style={{ gap: 6 }}>
      {blocks.map((b, i) => {
        if (!Array.isArray(b)) {
          if (b.tag === 'quote') {
            const cite = b.arg || plainOf(b.kids.find((k) => typeof k !== 'string' && k.tag === 'cite') || '');
            return (
              <View key={i} style={st.quote}>
                {!!cite && <Text style={[T.label, { color: C.ink2 }]}>{cite} schreef</Text>}
                <Blocks nodes={b.kids.filter((k) => typeof k === 'string' || k.tag !== 'cite')} ms={ms} style={{ ...style, color: C.ink2 }} />
              </View>
            );
          }
          const items = b.kids.filter((k) => typeof k !== 'string' && k.tag === 'li') as Extract<BBNode, { tag: string }>[];
          return (
            <View key={i} style={{ gap: 4 }}>
              {items.map((li, k) => (
                <View key={k} style={st.li}>
                  <Text style={[T.body, style, st.mark]}>{b.tag === 'olist' ? `${k + 1}.` : '•'}</Text>
                  <View style={{ flex: 1 }}>
                    <Blocks nodes={li.kids} ms={ms} style={style} />
                  </View>
                </View>
              ))}
            </View>
          );
        }
        const lead = trimBlock(b);
        if (!lead.length || lead.every((x) => typeof x === 'string' && !x.trim())) return null;
        return (
          <Text key={i} style={[T.body, style]} selectable>
            {lead.map((n, k) => inline(n, k, ms, {}))}
          </Text>
        );
      })}
    </View>
  );
}

/** Witregels rond een blok weghalen. */
function trimBlock(b: BBNode[]) {
  const l = [...b];
  if (typeof l[0] === 'string') l[0] = (l[0] as string).replace(/^\s*\n/, '');
  const e = l.length - 1;
  if (typeof l[e] === 'string') l[e] = (l[e] as string).replace(/\n\s*$/, '');
  return l.filter((x) => x !== '');
}

type Ctx = { b?: boolean; i?: boolean };
// Cursief kan alleen met het schuine lettertype; iOS maakt een eigen lettertype niet zelf schuin.
const face = (c: Ctx) => (c.b ? (c.i ? FONT.sbi : FONT.sb) : c.i ? FONT.ri : undefined);

function inline(n: BBNode, key: number, ms: Mention[], ctx: Ctx): React.ReactNode {
  if (typeof n === 'string') return withMentions(n, key, ms);
  const next = n.tag === 'b' ? { ...ctx, b: true } : n.tag === 'i' ? { ...ctx, i: true } : ctx;
  const kids = n.kids.map((c, i) => inline(c, i, ms, next));
  switch (n.tag) {
    case 'b':
    case 'i':
      return <Text key={key} style={{ fontFamily: face(next) }}>{kids}</Text>;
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
  const open = useLightbox();
  const list = (urls || []).filter((u) => /^https?:/.test(u)).slice(0, 4);
  if (!list.length) return null;
  if (list.length === 1)
    return (
      <Pressable onPress={() => open(list, 0)} accessibilityRole="imagebutton" accessibilityLabel="Foto vergroten">
        <Image source={{ uri: list[0] }} style={[st.one, !big && { height: 168 }]} contentFit="cover" />
      </Pressable>
    );
  return (
    <View style={st.grid}>
      {list.map((u, i) => (
        <Pressable key={u} onPress={() => open(list, i)} style={st.cell} accessibilityRole="imagebutton" accessibilityLabel={`Foto ${i + 1} vergroten`}>
          <Image source={{ uri: u }} style={{ width: '100%', height: '100%', borderRadius: R.control }} contentFit="cover" />
        </Pressable>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  li: { flexDirection: 'row', gap: 8 },
  mark: { minWidth: 16, color: C.ink2 },
  quote: { borderLeftWidth: 3, borderLeftColor: 'rgba(20,22,31,0.16)', backgroundColor: C.raised, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, gap: 4 },
  code: { fontFamily: 'Menlo', fontSize: 14, backgroundColor: C.raised, color: C.ink },
  one: { width: '100%', height: 220, borderRadius: R.control, backgroundColor: C.raised },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  cell: { width: '49%', aspectRatio: 1.3, borderRadius: R.control, backgroundColor: C.raised },
});
