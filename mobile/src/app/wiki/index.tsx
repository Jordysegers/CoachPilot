// Naslag: artikelen per onderwerp, met zoeken.
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Field, Icon, TintIcon, type IconName } from '../../components/ui';
import type { WikiArticle } from '../../data/wiki';
import { useAuth } from '../../lib/auth';
import { searchWiki, useWiki } from '../../lib/wiki';
import { C, FONT, R, T, TINT } from '../../lib/theme';

export const WIKI_TINT: Record<string, { bg: string; fg: string }> = { regels: TINT.violet, tacho: TINT.blue, buitenland: TINT.green, praktisch: TINT.amber };

export default function WikiIndex() {
  const { uid, isMod, isEditorId } = useAuth();
  const canEdit = isMod || isEditorId(uid);
  const { articles, cats } = useWiki();
  const [q, setQ] = useState('');
  const hits = useMemo(() => (q.trim() ? searchWiki(articles, q) : null), [articles, q]);

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <Stack.Screen
        options={{
          title: 'Naslag',
          headerRight: canEdit
            ? () => (
                <Pressable onPress={() => router.push('/wiki/edit')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Nieuw artikel">
                  <Icon name="add" size={24} color={C.accentText} />
                </Pressable>
              )
            : undefined,
        }}
      />
      <View style={{ gap: 4 }}>
        <Text style={T.small}>Regels en praktische kennis voor onderweg, bijgehouden door chauffeurs en de redactie.</Text>
      </View>
      <Field value={q} onChangeText={setQ} placeholder="Zoek, bijvoorbeeld pauze of tol" clearButtonMode="while-editing" returnKeyType="search" autoCorrect={false} />

      {hits ? (
        hits.length ? (
          <View style={st.group}>
            {hits.map((a, i) => (
              <Row key={a.id} a={a} first={i === 0} />
            ))}
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <Text style={T.body}>Niets gevonden voor “{q.trim()}”.</Text>
            <Pressable onPress={() => router.push(uid ? '/post/new' : '/login')} hitSlop={6}>
              <Text style={[T.bodyM, { color: C.accentText }]}>Stel het als vraag aan collega’s</Text>
            </Pressable>
          </View>
        )
      ) : (
        cats.map((c) => {
          const list = articles.filter((a) => a.cat === c.id);
          if (!list.length) return null;
          return (
            <View key={c.id} style={{ gap: 8 }}>
              <View style={st.catHead}>
                <TintIcon icon={c.ic as IconName} tint={WIKI_TINT[c.id] || TINT.blue} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={T.h3}>{c.t}</Text>
                  <Text style={T.meta}>{c.d}</Text>
                </View>
              </View>
              <View style={st.group}>
                {list.map((a, i) => (
                  <Row key={a.id} a={a} first={i === 0} />
                ))}
              </View>
            </View>
          );
        })
      )}
      {!hits && (
        <Text style={[T.small, { textAlign: 'center' }]}>
          Mis je een onderwerp? Stel het als vraag, dan nemen we het mee in de naslag.
        </Text>
      )}
    </ScrollView>
  );
}

function Row({ a, first }: { a: WikiArticle; first: boolean }) {
  return (
    <Pressable onPress={() => router.push(`/wiki/${a.id}`)} style={({ pressed }) => [st.row, !first && st.sep, pressed && { backgroundColor: C.raised }]} accessibilityRole="button">
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.title}>{a.title}</Text>
        <Text style={T.small} numberOfLines={2}>{a.summary}</Text>
      </View>
      <Icon name="chevron-forward" size={16} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  catHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  catIc: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#E7EAF3', alignItems: 'center', justifyContent: 'center' },
  group: { backgroundColor: C.card, borderRadius: R.card, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.10)', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 64 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(20,22,31,0.10)' },
  title: { fontFamily: FONT.sb, fontSize: 16, lineHeight: 22, color: C.ink },
});
