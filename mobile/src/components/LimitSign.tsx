// Rond verkeersbord in eigen stijl: C19 (doorrijhoogte), C21 (gewicht) en C17 (lengte).
import { Text, View } from 'react-native';
import type { Limit } from '../lib/ndw';
import { C, FONT } from '../lib/theme';

export function LimitSign({ it, size = 30 }: { it: Limit; size?: number }) {
  const txt = String(it[3]).replace('.', ',') + (it[2] === 't' ? 't' : 'm');
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.white, borderWidth: size * 0.13, borderColor: '#D7262E', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: FONT.sb, fontSize: size * (txt.length >= 5 ? 0.24 : 0.3), color: '#111', includeFontPadding: false }} numberOfLines={1}>
        {txt}
      </Text>
    </View>
  );
}

