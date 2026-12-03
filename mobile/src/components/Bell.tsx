// Belletje rechtsboven: ongelezen meldingen, en voor beheerders ook openstaande actiepunten.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useModQueue } from '../lib/modActions';
import { useNotifs } from '../lib/notifs';
import { C, FONT, R } from '../lib/theme';
import { Glass, Icon } from './ui';

export function Bell({ onTone }: { onTone?: boolean }) {
  const { uid, isMod } = useAuth();
  const { unread } = useNotifs();
  const { count } = useModQueue();
  if (!uid) return null;
  const n = unread + (isMod ? count : 0);
  const label = ['Meldingen', unread ? `${unread} ongelezen` : '', isMod && count ? `${count} actiepunten` : ''].filter(Boolean).join(', ');
  return (
    <Pressable onPress={() => router.push('/notifications')} style={({ pressed }) => [pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      <Glass style={st.bell} interactive dark={onTone}>
        <Icon name={n ? 'notifications' : 'notifications-outline'} size={20} color={onTone ? C.white : C.ink} />
      </Glass>
      {n > 0 && (
        <View style={st.badge}>
          <Text style={st.n}>{n > 9 ? '9+' : n}</Text>
        </View>
      )}
    </Pressable>
  );
}

const st = StyleSheet.create({
  bell: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg },
  n: { fontFamily: FONT.sb, fontSize: 10, lineHeight: 12, color: C.white, fontVariant: ['tabular-nums'] },
});
