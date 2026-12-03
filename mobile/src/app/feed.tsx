// Feed aanpassen: kies wat er op Home verschijnt, en welke soorten vragen.
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { TintIcon } from '../components/ui';
import { useCats } from '../lib/cats';
import { FEED_KINDS, toggleCat, toggleKind, useFeedPrefs } from '../lib/feed';
import { C, hueTint, R, shadowCard, T, TINT } from '../lib/theme';

const KIND_TINT = { post: TINT.blue, news: TINT.sky, closure: TINT.rose, review: TINT.green };

export default function FeedSettings() {
  const prefs = useFeedPrefs();
  const { cats } = useCats();
  const postsOn = prefs.kinds.includes('post');
  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }}>
      <Text style={T.small}>Kies wat er in je feed op Home komt. Je kunt meerdere dingen aanzetten.</Text>
      <View style={st.group}>
        {FEED_KINDS.map((f, i) => {
          const on = prefs.kinds.includes(f.k);
          return (
            <Pressable key={f.k} onPress={() => toggleKind(f.k)} style={[st.row, i > 0 && st.sep]} accessibilityRole="switch" accessibilityState={{ checked: on }}>
              <TintIcon icon={f.ic} tint={KIND_TINT[f.k]} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={T.bodyM}>{f.t}</Text>
                <Text style={T.meta}>{f.d}</Text>
              </View>
              <Switch value={on} onValueChange={() => toggleKind(f.k)} trackColor={{ true: C.accent }} />
            </Pressable>
          );
        })}
      </View>

      <View style={{ gap: 8, opacity: postsOn ? 1 : 0.45 }} pointerEvents={postsOn ? 'auto' : 'none'}>
        <Text style={T.h3}>Soorten vragen</Text>
        <View style={st.group}>
          {cats.map((c, i) => {
            const on = !prefs.hiddenCats.includes(c.id);
            return (
              <Pressable key={c.id} onPress={() => toggleCat(c.id)} style={[st.row, i > 0 && st.sep]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <TintIcon icon={(c as any).ic || 'chatbubble-outline'} tint={hueTint((c as any).hue ?? 220)} size={32} />
                <Text style={[T.body, { flex: 1 }]}>{c.t}</Text>
                <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? C.accent : C.muted} />
              </Pressable>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  group: { backgroundColor: C.card, borderRadius: R.card, borderCurve: 'continuous', paddingHorizontal: 14, ...shadowCard },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
});
