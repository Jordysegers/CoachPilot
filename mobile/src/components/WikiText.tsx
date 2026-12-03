// Toont artikeltekst: "## " is een kop, "- " een opsomming, een lege regel een nieuwe alinea.
import { StyleSheet, Text, View } from 'react-native';
import { C, FONT, T } from '../lib/theme';

export function WikiText({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, '').split(/\n{2,}/);
  return (
    <View style={{ gap: 12 }}>
      {blocks.map((b, i) => {
        const lines = b.split('\n').filter((l) => l.trim());
        if (!lines.length) return null;
        return (
          <View key={i} style={{ gap: 8 }}>
            {lines.map((l, j) => {
              if (l.startsWith('## ')) return <Text key={j} style={[st.h, i > 0 && j === 0 && { marginTop: 12 }]} accessibilityRole="header">{l.slice(3)}</Text>;
              if (/^[-•] /.test(l))
                return (
                  <View key={j} style={st.li}>
                    <View style={st.dot} />
                    <Text style={[T.body, { flex: 1 }]} selectable>{l.slice(2)}</Text>
                  </View>
                );
              return <Text key={j} style={T.body} selectable>{l}</Text>;
            })}
          </View>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  h: { fontFamily: FONT.sb, fontSize: 18, lineHeight: 24, color: C.ink },
  li: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingLeft: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.muted, marginTop: 9 },
});
