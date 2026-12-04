// Klein Pro-label met ster, voor in de kop. Voor wie Pro is een gouden label, voor de rest een uitnodiging.
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { C, FONT } from '../lib/theme';
import { Glass, Icon } from './ui';

export function ProPill() {
  const { uid, isMod, isProId } = useAuth();
  const mine = isMod || (!!uid && isProId(uid));
  const pill = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, height: 36, paddingHorizontal: 12, borderRadius: 18 };
  return (
    <Pressable onPress={() => router.push('/pro')} hitSlop={6} accessibilityRole="button" accessibilityLabel={mine ? 'Je bent Pro' : 'Word Pro'} style={({ pressed }) => [pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }]}>
      {mine ? (
        <View style={[pill, { backgroundColor: C.goldSoft, borderWidth: 1, borderColor: '#EFCB72' }]}>
          <Icon name="star" size={14} color={C.gold} />
          <Text style={{ fontFamily: FONT.sb, fontSize: 13, lineHeight: 16, color: '#8A5E05' }}>Pro</Text>
        </View>
      ) : (
        <Glass interactive style={pill}>
          <Icon name="star" size={14} color={C.star} />
          <Text style={{ fontFamily: FONT.sb, fontSize: 13, lineHeight: 16, color: C.ink }}>Pro</Text>
        </Glass>
      )}
    </Pressable>
  );
}
