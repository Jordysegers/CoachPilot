// Pro aanprijzen: een donkerblauwe kaart, als een bord langs de snelweg. Verdwijnt voor wie al Pro is.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { euro, useSettings } from '../lib/settings';
import { C, FONT, R, T } from '../lib/theme';
import { Icon } from './ui';

export function ProCard({ compact }: { compact?: boolean }) {
  const { uid, isMod, isProId } = useAuth();
  const { pro, saleActive } = useSettings();
  if (isMod || (uid && isProId(uid))) return null;
  const yr = saleActive ? pro.sale.yearly : pro.yearly;
  const perMonth = euro(Math.floor((yr / 12) * 100) / 100);
  return (
    <Pressable onPress={() => router.push('/pro')} style={({ pressed }) => [st.card, pressed && { opacity: 0.94, transform: [{ scale: 0.99 }] }]} accessibilityRole="button" accessibilityLabel={`Coachpilot Pro, vanaf ${perMonth} per maand`}>
      {/* binnenrand zoals een verkeersbord */}
      <View pointerEvents="none" style={st.rim} />
      <View style={st.top}>
        <View style={st.star}>
          <Icon name="star" size={16} color="#13265C" />
        </View>
        <Text style={st.brand}>Coachpilot Pro</Text>
        {saleActive && <Text style={st.sale}>{pro.sale.label || 'Actie'}</Text>}
      </View>
      {!compact && <Text style={st.title}>Rijd zonder advertenties en steun de app die chauffeurs zelf maken</Text>}
      <View style={st.foot}>
        <Text style={st.price}>
          Vanaf <Text style={{ fontFamily: FONT.sb, color: C.white }}>{perMonth}</Text> per maand
        </Text>
        <View style={st.btn}>
          <Text style={[T.smallM, { color: '#13265C' }]}>Bekijk Pro</Text>
          <Icon name="arrow-forward" size={16} color="#13265C" />
        </View>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: '#13265C', borderRadius: R.card, borderCurve: 'continuous', padding: 20, gap: 12, overflow: 'hidden' },
  rim: { position: 'absolute', top: 5, left: 5, right: 5, bottom: 5, borderRadius: R.card - 5, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  star: { width: 28, height: 28, borderRadius: 8, backgroundColor: '#FFC83D', alignItems: 'center', justifyContent: 'center' },
  brand: { fontFamily: FONT.sb, fontSize: 15, lineHeight: 20, color: C.white, flex: 1 },
  sale: { fontFamily: FONT.m, fontSize: 12, lineHeight: 16, color: '#13265C', backgroundColor: '#FFC83D', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  title: { fontFamily: FONT.sb, fontSize: 20, lineHeight: 26, letterSpacing: -0.3, color: C.white },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  price: { flex: 1, fontFamily: FONT.r, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.78)' },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: C.white },
});
