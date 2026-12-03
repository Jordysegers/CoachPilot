import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { useAuth } from '../../lib/auth';
import { useModQueue } from '../../lib/modActions';
import { useNotifs } from '../../lib/notifs';
import { useSocial } from '../../lib/social';
import { C, FONT } from '../../lib/theme';

type N = ComponentProps<typeof Ionicons>['name'];
const icon =
  (name: N, active: N) =>
  ({ focused, color }: { focused: boolean; color: any }) => <Ionicons name={focused ? active : name} color={color} size={24} />;

const badge = (n: number) => (n > 0 ? (n > 9 ? '9+' : n) : undefined);


export default function TabsLayout() {
  const { unread } = useNotifs();
  const { unreadChats, requests } = useSocial();
  const { isMod } = useAuth();
  const { count: modCount } = useModQueue();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.accentText,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: { fontFamily: FONT.m, fontSize: 11 },
        tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line },
        tabBarBadgeStyle: { backgroundColor: C.accent, fontFamily: FONT.sb, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Parkeren', tabBarIcon: icon('map-outline', 'map') }} />
      <Tabs.Screen name="community" options={{ title: 'Community', tabBarIcon: icon('chatbubbles-outline', 'chatbubbles'), tabBarBadge: badge(unread) }} />
      <Tabs.Screen name="news" options={{ title: 'Nieuws', tabBarIcon: icon('newspaper-outline', 'newspaper') }} />
      <Tabs.Screen name="hangout" options={{ title: 'Hangout', tabBarIcon: icon('cafe-outline', 'cafe'), tabBarBadge: badge(unreadChats + requests.length) }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
      <Tabs.Screen name="beheer" options={{ title: 'Beheer', href: isMod ? undefined : null, tabBarIcon: icon('shield-outline', 'shield'), tabBarBadge: isMod ? badge(modCount) : undefined }} />
    </Tabs>
  );
}
