// Patroon achter de oranje kop op Home: de app in icoontjes (bus, parkeren, route, chat, koffie,
// milieuzone, hotel, rijtijden...). Wit op lage dekking, licht gedraaid, zodat de tekst leesbaar blijft.
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { F } from '../lib/theme';

type Name = ComponentProps<typeof Ionicons>['name'] | 'P';
// [icoon, links in %, boven in px, grootte, draaiing in graden]
const ITEMS: [Name, number, number, number, number][] = [
  ['bus-outline', 4, 18, 30, -12],
  ['P', 22, 6, 26, 8],
  ['navigate-outline', 38, 22, 24, 14],
  ['cafe-outline', 54, 4, 26, -8],
  ['chatbubbles-outline', 70, 20, 28, 10],
  ['bed-outline', 88, 2, 26, -14],
  ['map-outline', 12, 74, 26, 10],
  ['time-outline', 30, 96, 24, -10],
  ['leaf-outline', 47, 70, 24, 16],
  ['bus-outline', 63, 92, 32, 6],
  ['location-outline', 82, 66, 26, -6],
  ['P', 95, 108, 22, -10],
  ['newspaper-outline', 2, 138, 24, 8],
  ['speedometer-outline', 19, 160, 26, -14],
  ['P', 36, 142, 24, 12],
  ['flag-outline', 52, 166, 24, -6],
  ['restaurant-outline', 69, 140, 24, 14],
  ['people-outline', 86, 164, 28, -8],
  ['star-outline', 9, 214, 22, 18],
  ['bus-outline', 26, 228, 30, -6],
  ['water-outline', 44, 208, 22, 10],
  ['trail-sign-outline', 60, 232, 26, -12],
  ['book-outline', 77, 210, 24, 8],
  ['compass-outline', 93, 236, 24, -16],
  ['cafe-outline', 4, 286, 24, 10],
  ['navigate-outline', 22, 300, 24, -14],
  ['chatbubble-outline', 40, 280, 24, 8],
  ['P', 57, 300, 24, -8],
  ['bed-outline', 74, 284, 24, 12],
  ['location-outline', 90, 304, 24, -6],
];

const INK = 'rgba(255,255,255,0.2)';

/** colors: verloop van de achtergrond (linksboven naar rechtsonder). */
export function HeroArt({ colors = ['#D4541C', '#C2410C', '#A63A0B'], ink = INK, pattern = true }: { colors?: [string, string, ...string[]]; ink?: string; pattern?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {pattern && ITEMS.map(([n, x, y, s, r], i) => (
        <View key={i} style={[st.it, { left: `${x}%`, top: y, transform: [{ rotate: `${r}deg` }] }]}>
          {n === 'P' ? (
            <View style={[st.p, { width: s, height: s, borderRadius: s * 0.22, borderColor: ink }]}>
              <Text style={[st.pT, { fontSize: s * 0.66, lineHeight: s * 0.86, color: ink }]}>P</Text>
            </View>
          ) : (
            <Ionicons name={n} size={s} color={ink} />
          )}
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  it: { position: 'absolute', marginLeft: -12 },
  p: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  pT: { ...F.b },
});
