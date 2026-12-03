// Coachpilot Pro: voordelen, prijzen en je eigen abonnement.
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Icon, Tag, type IconName } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useDoc } from '../lib/db';
import { euro, useSettings } from '../lib/settings';
import { C, R, T } from '../lib/theme';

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
  const { uid, isMod, isProId } = useAuth();
  const { pro, saleActive } = useSettings();
  const { doc: mine } = useDoc<{ plan?: string; until?: number }>(uid ? 'pro/' + uid : null);
  const mo = saleActive ? pro.sale.monthly : pro.monthly;
  const yr = saleActive ? pro.sale.yearly : pro.yearly;
  const save = Math.round((1 - yr / (mo * 12)) * 100);
  const buy = () => Alert.alert('Binnenkort', 'Online betalen wordt binnenkort gekoppeld. Tot die tijd kan een beheerder Pro voor je aanzetten.');

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }}>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 8 }}>
        <View style={st.hero}>
          <Icon name="star" size={28} color={C.accentText} />
        </View>
        <Text style={T.title}>Coachpilot Pro</Text>
        <Text style={[T.body, { textAlign: 'center', color: C.ink2 }]}>Voor chauffeurs die de app elke rit gebruiken. Zonder advertenties, met een ster bij je naam, en je helpt de app groeien.</Text>
      </View>

      <Card style={{ gap: 16 }}>
        {BENEFITS.map(([ic, t, d]) => (
          <View key={t} style={{ flexDirection: 'row', gap: 12 }}>
            <Icon name={ic} size={20} color={C.ink2} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={T.bodyM}>{t}</Text>
              <Text style={T.small}>{d}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Text style={T.h3}>{uid && isProId(uid) ? 'Jouw abonnement' : 'Kies je abonnement'}</Text>
      {isMod ? (
        <Card>
          <Text style={T.body}>Als beheerder heb je automatisch alle Pro-voordelen.</Text>
        </Card>
      ) : uid && isProId(uid) ? (
        <Card style={{ gap: 4 }}>
          <Text style={T.bodyM}>Je bent Pro</Text>
          {!!mine?.until && <Text style={T.small}>Tot {new Date(mine.until).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}</Text>}
        </Card>
      ) : (
        <>
          {saleActive && (
            <Tag
              text={(pro.sale.label || 'Actie') + (pro.sale.until ? ' · t/m ' + new Date(pro.sale.until).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }) : '')}
              tone="accent"
            />
          )}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Plan label="Maandelijks" per="/maand" base={pro.monthly} price={mo} sale={saleActive} onPress={buy} />
            <Plan label="Jaarlijks" per="/jaar" base={pro.yearly} price={yr} sale={saleActive} onPress={buy} best extra={save > 0 ? `${save}% voordeliger` : ''} />
          </View>
          <Text style={T.meta}>Maandelijks opzegbaar. Prijzen inclusief btw.</Text>
        </>
      )}

      <Text style={T.h3}>Veelgestelde vragen</Text>
      <Card style={{ gap: 16 }}>
        {FAQ.map(([q, a]) => (
          <View key={q} style={{ gap: 4 }}>
            <Text style={T.bodyM}>{q}</Text>
            <Text style={T.small}>{a}</Text>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

function Plan({ label, per, base, price, sale, onPress, best, extra }: { label: string; per: string; base: number; price: number; sale: boolean; onPress: () => void; best?: boolean; extra?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.plan, best && st.best, pressed && { opacity: 0.8 }]} accessibilityRole="button">
      {best && <Text style={[T.label, { color: C.accentText }]}>Voordeligst</Text>}
      <Text style={T.bodyM}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        {sale && <Text style={[T.small, { textDecorationLine: 'line-through' }]}>{euro(base)}</Text>}
        <Text style={[T.h2, { fontVariant: ['tabular-nums'] }]}>{euro(price)}</Text>
        <Text style={T.meta}>{per}</Text>
      </View>
      {!!extra && <Text style={T.meta}>{extra}</Text>}
    </Pressable>
  );
}

const st = StyleSheet.create({
  hero: { width: 64, height: 64, borderRadius: R.card, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  plan: { flex: 1, backgroundColor: C.card, borderRadius: R.card, padding: 16, gap: 4, borderWidth: 1, borderColor: C.line },
  best: { borderColor: C.accent },
});
