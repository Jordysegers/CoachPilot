// Belletje rechtsboven: ongelezen meldingen, en voor beheerders ook openstaande actiepunten.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useModQueue } from '../lib/modActions';
import { useNotifs } from '../lib/notifs';
import { C, FONT, R } from '../lib/theme';
import { Icon } from './ui';

export function Bell({ onTone }: { onTone?: boolean }) {
  const { uid, isMod } = useAuth();
  const { unread } = useNotifs();
  const { count } = useModQueue();
  if (!uid) return null;
  const n = unread + (isMod ? count : 0);
  const label = ['Meldingen', unread ? `${unread} ongelezen` : '', isMod && count ? `${count} actiepunten` : ''].filter(Boolean).join(', ');
  return (
    <Pressable onPress={() => router.push('/notifications')} style={({ pressed }) => [st.bell, onTone && st.onTone, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      <Icon name={n ? 'notifications' : 'notifications-outline'} size={20} color={onTone ? C.white : C.ink} />
      {n > 0 && (
        <View style={st.badge}>
          <Text style={st.n}>{n > 9 ? '9+' : n}</Text>
        </View>
      )}
    </Pressable>
  );
}

const st = StyleSheet.create({
  bell: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.12)' },
  onTone: { backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'transparent' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg },
  n: { fontFamily: FONT.sb, fontSize: 10, lineHeight: 12, color: C.white, fontVariant: ['tabular-nums'] },
});
