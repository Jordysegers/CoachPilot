// Pro aanprijzen: een warme donkere kaart met een gouden ster. Verdwijnt voor wie al Pro is.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { euro, useSettings } from '../lib/settings';
import { C, FONT, R } from '../lib/theme';
import { Icon } from './ui';

const GOLD = '#F2B53A';
const PERKS = ['Geen advertenties', 'Een ster bij je naam', 'Je steunt de app'];

export function ProCard() {
  const { uid, isMod, isProId } = useAuth();
  const { pro, saleActive } = useSettings();
  if (isMod || (uid && isProId(uid))) return null;
  const yr = saleActive ? pro.sale.yearly : pro.yearly;
  const perMonth = euro(Math.floor((yr / 12) * 100) / 100);
  return (
    <Pressable onPress={() => router.push('/pro')} style={({ pressed }) => [st.card, pressed && { opacity: 0.94, transform: [{ scale: 0.99 }] }]} accessibilityRole="button" accessibilityLabel={`Coachpilot Pro, vanaf ${perMonth} per maand`}>
      <View style={st.top}>
        <View style={st.star}>
          <Icon name="star" size={18} color="#2B2724" />
        </View>
        <Text style={st.brand}>Coachpilot Pro</Text>
        {saleActive && <Text style={st.sale}>{pro.sale.label || 'Actie'}</Text>}
      </View>
      <View style={{ gap: 6 }}>
        {PERKS.map((t) => (
          <View key={t} style={st.perk}>
            <Icon name="checkmark" size={16} color={GOLD} />
            <Text style={st.perkT}>{t}</Text>
          </View>
        ))}
      </View>
      <View style={st.foot}>
        <View style={{ flex: 1 }}>
          <Text style={st.price}>{perMonth}</Text>
          <Text style={st.per}>per maand, per jaar betaald</Text>
        </View>
        <View style={st.btn}>
          <Text style={st.btnT}>Word Pro</Text>
        </View>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: '#2B2724', borderRadius: R.card, borderCurve: 'continuous', padding: 20, gap: 16 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  star: { width: 32, height: 32, borderRadius: 16, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  brand: { fontFamily: FONT.sb, fontSize: 17, lineHeight: 22, color: C.white, flex: 1 },
  sale: { fontFamily: FONT.m, fontSize: 12, lineHeight: 16, color: '#2B2724', backgroundColor: GOLD, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  perkT: { fontFamily: FONT.r, fontSize: 15, lineHeight: 20, color: 'rgba(255,255,255,0.86)' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.16)' },
  price: { fontFamily: FONT.sb, fontSize: 22, lineHeight: 26, color: C.white, fontVariant: ['tabular-nums'] },
  per: { fontFamily: FONT.r, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.6)' },
  btn: { height: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: FONT.sb, fontSize: 15, lineHeight: 20, color: '#2B2724' },
});
