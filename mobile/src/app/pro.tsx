// BusConnect Pro: voordelen, prijzen en je eigen abonnement.
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeroArt } from '../components/HeroArt';
import { Icon, Tag, type IconName } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useDoc } from '../lib/db';
import { euro, useSettings } from '../lib/settings';
import { C, F, T } from '../lib/theme';

const BENEFITS: [IconName, string, string][] = [
  ['eye-off-outline', 'Geen advertenties', 'Nergens in de app: niet op de kaart, niet in de community en niet bij het nieuws.'],
  ['star-outline', 'Pro-ster bij je naam', 'Andere chauffeurs zien in de community en de Hangout dat je Pro bent.'],
  ['construct-outline', 'Steun de ontwikkeling', 'Je bijdrage gaat naar nieuwe parkeerplekken, functies en onderhoud.'],
  ['heart-outline', 'Gewoon opzegbaar', 'Maandelijks opzegbaar, zonder kleine lettertjes.'],
];
const FAQ: [string, string][] = [
  ['Kan ik altijd opzeggen?', 'Ja. Een maandabonnement zeg je per maand op, een jaarabonnement loopt tot het einde van het jaar.'],
  ['Wat zie ik nog wel?', 'Alles. Pro haalt alleen de advertenties weg en geeft je een ster. Alle functies blijven voor iedereen gratis.'],
  ['Hoe betaal ik?', 'Online betalen wordt binnenkort gekoppeld. Tot die tijd kan een beheerder Pro voor je aanzetten.'],
];

export default function Pro() {
  const insets = useSafeAreaInsets();
  const { uid, isMod, isProId } = useAuth();
  const { pro, saleActive } = useSettings();
  const { doc: mine } = useDoc<{ plan?: string; until?: number }>(uid ? 'pro/' + uid : null);
  const mo = saleActive ? pro.sale.monthly : pro.monthly;
  const yr = saleActive ? pro.sale.yearly : pro.yearly;
  const save = Math.round((1 - yr / (mo * 12)) * 100);
  const [plan, setPlan] = useState<'mo' | 'yr'>('yr');
  const isPro = isMod || (!!uid && isProId(uid));
  const buy = () => {
    if (!uid) return router.push('/login');
    Alert.alert('Binnenkort', 'Online betalen wordt binnenkort gekoppeld. Tot die tijd kan een beheerder Pro voor je aanzetten.');
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: isPro ? 48 : 140 }}>
        <View style={[st.hero, { paddingTop: insets.top + 64 }]}>
          <HeroArt colors={['#2A1A12', '#5A230B', '#C2410C']} ink="rgba(255,214,140,0.16)" />
          <View style={st.badge}>
            <Icon name="star" size={30} color="#FFD27A" />
          </View>
          <Text style={st.title}>BusConnect Pro</Text>
          <Text style={st.sub}>Voor chauffeurs die de app elke rit gebruiken. Geen advertenties, een ster bij je naam, en je helpt de app groeien.</Text>
          {!isPro && (
            <View style={st.from}>
              <Text style={st.fromT}>Vanaf {euro(yr / 12)} per maand</Text>
            </View>
          )}
          {isPro && (
            <View style={st.from}>
              <Icon name="checkmark-circle" size={16} color="#FFD27A" />
              <Text style={st.fromT}>{isMod ? 'Inbegrepen als beheerder' : 'Je bent Pro'}{!isMod && mine?.until ? ' · tot ' + new Date(mine.until).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</Text>
            </View>
          )}
        </View>

        <View style={{ padding: 16, gap: 12, marginTop: -28 }}>
          <View style={st.card}>
            {BENEFITS.map(([ic, t, d], i) => (
              <View key={t} style={[st.ben, i > 0 && st.benLine]}>
                <View style={st.benIc}>
                  <Icon name={ic} size={20} color={C.accentText} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={T.bodyM}>{t}</Text>
                  <Text style={T.small}>{d}</Text>
                </View>
              </View>
            ))}
          </View>

          {!isPro && (
            <>
              <View style={st.headRow}>
                <Text style={T.h3}>Kies je abonnement</Text>
                {saleActive && <Tag text={(pro.sale.label || 'Actie') + (pro.sale.until ? ' · t/m ' + new Date(pro.sale.until).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }) : '')} tone="accent" />}
              </View>
              <Plan label="Jaarlijks" per="per jaar" base={pro.yearly} price={yr} sale={saleActive} on={plan === 'yr'} onPress={() => setPlan('yr')} extra={`${euro(yr / 12)} per maand${save > 0 ? ` · ${save}% voordeliger` : ''}`} best />
              <Plan label="Maandelijks" per="per maand" base={pro.monthly} price={mo} sale={saleActive} on={plan === 'mo'} onPress={() => setPlan('mo')} extra="Per maand opzegbaar" />
            </>
          )}

          <Text style={[T.h3, { marginTop: 12 }]}>Veelgestelde vragen</Text>
          <View style={st.card}>
            {FAQ.map(([q, a], i) => (
              <View key={q} style={[{ gap: 4, padding: 16 }, i > 0 && st.benLine]}>
                <Text style={T.bodyM}>{q}</Text>
                <Text style={T.small}>{a}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <Pressable onPress={() => router.back()} hitSlop={8} style={[st.back, { top: insets.top + 8 }]} accessibilityRole="button" accessibilityLabel="Terug">
        <Icon name="chevron-back" size={22} color={C.white} />
      </Pressable>

      {!isPro && (
        <View style={[st.cta, { paddingBottom: insets.bottom + 12 }]}>
          <Pressable onPress={buy} style={({ pressed }) => [st.ctaBtn, pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] }]} accessibilityRole="button">
            <Icon name="star" size={18} color={C.white} />
            <Text style={st.ctaT}>Word Pro · {euro(plan === 'yr' ? yr : mo)} {plan === 'yr' ? 'per jaar' : 'per maand'}</Text>
          </Pressable>
          <Text style={[T.meta, { textAlign: 'center' }]}>Prijzen inclusief btw. Opzeggen kan altijd.</Text>
        </View>
      )}
    </View>
  );
}

function Plan({ label, per, base, price, sale, on, onPress, best, extra }: { label: string; per: string; base: number; price: number; sale: boolean; on: boolean; onPress: () => void; best?: boolean; extra?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.plan, on && st.planOn, pressed && { opacity: 0.85 }]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
      <View style={[st.radio, on && st.radioOn]}>{on && <View style={st.radioDot} />}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={T.bodyM}>{label}</Text>
          {best && (
            <View style={st.bestTag}>
              <Text style={st.bestT}>Voordeligst</Text>
            </View>
          )}
        </View>
        {!!extra && <Text style={T.meta}>{extra}</Text>}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {sale && <Text style={[T.meta, { textDecorationLine: 'line-through' }]}>{euro(base)}</Text>}
        <Text style={st.price}>{euro(price)}</Text>
        <Text style={T.meta}>{per}</Text>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  hero: { overflow: 'hidden', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 56, gap: 10 },
  badge: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(255,210,122,0.16)', borderWidth: 1, borderColor: 'rgba(255,210,122,0.5)', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { ...F.b, fontSize: 32, lineHeight: 38, color: C.white, textAlign: 'center' },
  sub: { ...F.r, fontSize: 16, lineHeight: 22, color: 'rgba(255,255,255,0.85)', textAlign: 'center' },
  from: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)' },
  fromT: { ...F.sb, fontSize: 14, color: C.white },
  back: { position: 'absolute', left: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 16, borderCurve: 'continuous', overflow: 'hidden' },
  ben: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  benLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  benIc: { width: 40, height: 40, borderRadius: 12, borderCurve: 'continuous', backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, borderCurve: 'continuous', padding: 16, borderWidth: 2, borderColor: 'transparent' },
  planOn: { borderColor: C.accent },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.accent },
  bestTag: { backgroundColor: C.accentSoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  bestT: { ...F.sb, fontSize: 11, color: C.accentText },
  price: { ...F.b, fontSize: 20, lineHeight: 24, color: C.ink, fontVariant: ['tabular-nums'] },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, gap: 8, backgroundColor: 'rgba(242,242,247,0.96)', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  ctaBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, borderRadius: 14, borderCurve: 'continuous', backgroundColor: C.accent },
  ctaT: { ...F.sb, fontSize: 17, color: C.white },
});
