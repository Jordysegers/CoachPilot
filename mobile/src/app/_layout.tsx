import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../lib/auth';
import { ParkingsProvider } from '../lib/parkings';
import { C } from '../lib/theme';

export default function RootLayout() {
  return (
    <AuthProvider>
      <ParkingsProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerTintColor: C.accent,
            headerTitleStyle: { color: C.ink, fontWeight: '700' },
            contentStyle: { backgroundColor: C.bg },
            headerBackTitle: 'Terug',
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="parking/[id]" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="post/[id]" options={{ title: 'Community' }} />
          <Stack.Screen name="post/new" options={{ title: 'Nieuwe vraag', presentation: 'modal' }} />
          <Stack.Screen name="news/[id]" options={{ title: 'Nieuws' }} />
        </Stack>
      </ParkingsProvider>
    </AuthProvider>
  );
}
