import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { C } from '../../lib/theme';

type N = ComponentProps<typeof Ionicons>['name'];
const icon =
  (name: N, active: N) =>
  ({ focused, color, size }: { focused: boolean; color: any; size: number }) => (
    <Ionicons name={focused ? active : name} color={color} size={size} />
  );

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.accent,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
        tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Parkeren', tabBarIcon: icon('map-outline', 'map') }} />
      <Tabs.Screen name="community" options={{ title: 'Community', tabBarIcon: icon('chatbubbles-outline', 'chatbubbles') }} />
      <Tabs.Screen name="news" options={{ title: 'Nieuws', tabBarIcon: icon('newspaper-outline', 'newspaper') }} />
      <Tabs.Screen name="hangout" options={{ title: 'Hangout', tabBarIcon: icon('cafe-outline', 'cafe') }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
