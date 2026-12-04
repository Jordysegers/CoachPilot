// Kop van een tab: grote titel op de pagina, rechts knoppen, eronder eventueel zoeken of een schakelaar.
// Geen verloop of decoratie: de kleur zit in de inhoud eronder.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, FONT, shadowCard, T } from '../lib/theme';
import { Glass, Icon, type IconName } from './ui';

export function Hero({
  title,
  kicker,
  sub,
  lead,
  right,
  children,
  bleed = 16,
}: {
  title: string;
  kicker?: string;
  sub?: string;
  /** Iets vóór de titel, zoals het P-bord. */
  lead?: ReactNode;
  right?: ReactNode;
  children?: ReactNode;
  /** Horizontale padding van de ouder, zodat de kop netjes uitlijnt. */
  bleed?: number;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[st.wrap, { marginHorizontal: -bleed, paddingTop: insets.top + 8 }]}>
      <View style={st.row} accessibilityRole="header">
        {lead}
        <View style={{ flex: 1 }}>
          {kicker ? <Text style={st.kicker}>{kicker}</Text> : null}
          <Text style={T.title} numberOfLines={1}>{title}</Text>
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
    <Pressable onPress={onPress} accessibilityRole="search" accessibilityLabel={label} style={({ pressed }) => [st.search, pressed && { opacity: 0.85 }]}>
      <Icon name="search" size={18} color={C.ink2} />
      <Text style={[T.body, { color: C.muted, flex: 1 }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** Ronde glazen knop in de kop. */
export function HeroBtn({ icon, label, onPress, n }: { icon: IconName; label: string; onPress: () => void; n?: number }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityRole="button" accessibilityLabel={n ? `${label}, ${n} nieuw` : label} style={({ pressed }) => [pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }]}>
      <Glass style={st.btn} interactive>
        <Icon name={icon} size={20} color={C.ink} />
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
  wrap: { paddingHorizontal: 16, paddingBottom: 8, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kicker: { fontFamily: FONT.m, fontSize: 13, lineHeight: 18, color: C.ink2 },
  sub: { fontFamily: FONT.r, fontSize: 14, lineHeight: 20, color: C.ink2, marginTop: -8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.08)', ...shadowCard },
  btn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg },
  n: { fontFamily: FONT.sb, fontSize: 10, lineHeight: 12, color: C.white },
});
