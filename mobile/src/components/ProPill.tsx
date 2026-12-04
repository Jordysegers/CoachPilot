// Klein Pro-label met ster, voor in de kop. Verdwijnt voor wie al Pro is.
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useAuth } from '../lib/auth';
import { C, FONT } from '../lib/theme';
import { Glass, Icon } from './ui';

export function ProPill() {
  const { uid, isMod, isProId } = useAuth();
  if (isMod || (uid && isProId(uid))) return null;
  return (
    <Pressable onPress={() => router.push('/pro')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Word Pro" style={({ pressed }) => [pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }]}>
      <Glass interactive style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 12, borderRadius: 18 }}>
        <Icon name="star" size={14} color="#E0A21B" />
        <Text style={{ fontFamily: FONT.sb, fontSize: 13, lineHeight: 16, color: C.ink }}>Pro</Text>
      </Glass>
    </Pressable>
  );
}
