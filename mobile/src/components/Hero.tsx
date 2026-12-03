// Kop van een tab: zacht blauw verloop met ronde onderkant, een groot vaag symbool en witte tekst.
import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, FONT, R, T } from '../lib/theme';
import { Glass, Icon, type IconName } from './ui';

export const HERO = {
  home: ['#5470FF', '#3550E6', '#2A43C8'],
  comm: ['#4C67F0', '#2F4DD6', '#2440B4'],
  hang: ['#2A7BE0', '#1C68C8', '#1A57B0'],
  acc: ['#4A5D96', '#36487A', '#2C3B66'],
} as const;

export function Hero({
  title,
  kicker,
  sub,
  mark,
  colors = HERO.home,
  right,
  children,
  bleed = 16,
}: {
  title: string;
  kicker?: string;
  sub?: string;
  mark?: IconName;
  colors?: readonly string[];
  right?: ReactNode;
  children?: ReactNode;
  /** Horizontale padding van de ouder, zodat de kop tot de schermrand loopt. */
  bleed?: number;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        st.wrap,
        {
          marginHorizontal: -bleed,
          paddingTop: insets.top + 12,
          experimental_backgroundImage: `linear-gradient(160deg, ${colors[0]} 0%, ${colors[1]} 55%, ${colors[2]} 100%)`,
          backgroundColor: colors[1],
        },
      ]}
    >
      {mark ? (
        <View pointerEvents="none" style={st.mark}>
          <Ionicons name={mark} size={220} color="rgba(255,255,255,0.09)" />
        </View>
      ) : null}
      <View pointerEvents="none" style={st.glow} />
      <View style={st.row} accessibilityRole="header">
        <View style={{ flex: 1 }}>
          {kicker ? <Text style={st.kicker}>{kicker}</Text> : null}
          <Text style={[T.title, { color: C.white }]} numberOfLines={1}>{title}</Text>
        </View>
        {right ? <View style={st.right}>{right}</View> : null}
      </View>
      {sub ? <Text style={st.sub}>{sub}</Text> : null}
      {children}
    </View>
  );
}

/** Zoekbalk in de kop: opent het zoekscherm. */
export function HeroSearch({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="search" accessibilityLabel={label} style={({ pressed }) => [st.search, pressed && { opacity: 0.9 }]}>
      <Icon name="search" size={18} color={C.ink2} />
      <Text style={[T.body, { color: C.muted, flex: 1 }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** Ronde glazen knop op de kop. */
export function HeroBtn({ icon, label, onPress, n }: { icon: IconName; label: string; onPress: () => void; n?: number }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityRole="button" accessibilityLabel={n ? `${label}, ${n} nieuw` : label} style={({ pressed }) => [pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }]}>
      <Glass style={st.btn} interactive dark>
        <Icon name={icon} size={20} color={C.white} />
      </Glass>
      {!!n && n > 0 && (
        <View style={st.badge}>
          <Text style={st.n}>{n > 9 ? '9+' : n}</Text>
        </View>
      )}
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingBottom: 20, gap: 12, borderBottomLeftRadius: R.sheet + 4, borderBottomRightRadius: R.sheet + 4, borderCurve: 'continuous', overflow: 'hidden' },
  mark: { position: 'absolute', right: -36, bottom: -48, transform: [{ rotate: '-12deg' }] },
  glow: { position: 'absolute', left: -80, top: -120, width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(255,255,255,0.08)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kicker: { fontFamily: FONT.m, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.8)' },
  sub: { fontFamily: FONT.r, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.82)', marginTop: -6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 25, paddingHorizontal: 16, backgroundColor: C.card },
  btn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center' },
  n: { fontFamily: FONT.sb, fontSize: 10, lineHeight: 12, color: C.white },
});
