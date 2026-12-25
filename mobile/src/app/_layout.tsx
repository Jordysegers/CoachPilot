import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../lib/auth';
import { LightboxProvider } from '../components/Lightbox';
import { SettingsProvider } from '../lib/settings';
import { SocialProvider } from '../lib/social';
import { NotifsProvider } from '../lib/notifs';
import { CatsProvider } from '../lib/cats';
import { CompaniesProvider } from '../lib/companies';
import { BlockProvider } from '../lib/moderation';
import { ParkingsProvider } from '../lib/parkings';
import { F, C, FONT } from '../lib/theme';
import '../lib/navgps'; // achtergrondtaak voor de navigatie moet bij het opstarten bestaan

export default function RootLayout() {
  return (
    <AuthProvider>
      <SettingsProvider>
      <BlockProvider>
        <CompaniesProvider>
        <CatsProvider>
        <NotifsProvider>
        <SocialProvider>
        <ParkingsProvider>
          <LightboxProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerTintColor: C.accentText,
              headerTitleStyle: { ...F.sb, fontSize: 17, color: C.ink },
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: C.bg },
              contentStyle: { backgroundColor: C.bg },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="parking/[id]" options={{ presentation: 'modal', headerShown: false }} />
            <Stack.Screen name="parking/edit" options={{ title: 'Parking', presentation: 'modal' }} />
            <Stack.Screen name="post/[id]" options={{ title: '' }} />
            <Stack.Screen name="post/edit" options={{ title: 'Bewerken', presentation: 'modal' }} />
            <Stack.Screen name="post/new" options={{ title: 'Nieuwe vraag', presentation: 'modal' }} />
            <Stack.Screen name="wiki/index" options={{ title: 'Naslag' }} />
            <Stack.Screen name="wiki/[id]" options={{ title: '' }} />
            <Stack.Screen name="wiki/edit" options={{ title: 'Artikel', presentation: 'modal' }} />
            <Stack.Screen name="news/index" options={{ title: 'Nieuws' }} />
            <Stack.Screen name="news/[id]" options={{ title: 'Nieuws' }} />
            <Stack.Screen name="news/edit" options={{ title: 'Nieuws', presentation: 'modal' }} />
            <Stack.Screen name="search" options={{ title: 'Zoeken' }} />
            <Stack.Screen name="welcome" options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }} />
            <Stack.Screen name="login" options={{ title: 'Inloggen', presentation: 'modal' }} />
            <Stack.Screen name="pro" options={{ headerShown: false }} />
            <Stack.Screen name="zones" options={{ title: 'Milieuzones' }} />
            <Stack.Screen name="bus" options={{ title: 'Mijn bussen', presentation: 'modal' }} />
            <Stack.Screen name="bus-edit" options={{ title: 'Bus' }} />
            <Stack.Screen name="waar" options={{ headerShown: false, presentation: 'modal' }} />
            <Stack.Screen name="foto" options={{ headerShown: false, presentation: 'modal' }} />
            <Stack.Screen name="route" options={{ title: 'Busroute', presentation: 'modal' }} />
            <Stack.Screen name="navigate" options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }} />
            <Stack.Screen name="mod/ads" options={{ title: 'Advertenties' }} />
            <Stack.Screen name="mod/ad" options={{ title: 'Advertentie', presentation: 'modal' }} />
            <Stack.Screen name="mod/fac" options={{ title: 'Voorziening', presentation: 'modal' }} />
            <Stack.Screen name="friends" options={{ title: 'Vrienden' }} />
            <Stack.Screen name="messages" options={{ title: 'Berichten' }} />
            <Stack.Screen name="chat/[id]" options={{ title: '' }} />
            <Stack.Screen name="notifications" options={{ title: 'Meldingen' }} />
            <Stack.Screen name="companies" options={{ title: 'Bedrijven' }} />
            <Stack.Screen name="company/[name]" options={{ title: '' }} />
            <Stack.Screen name="user/[id]" options={{ title: '' }} />
            <Stack.Screen name="mod/index" options={{ title: 'Beheer' }} />
            <Stack.Screen name="mod/company" options={{ title: 'Bedrijf', presentation: 'modal' }} />
          </Stack>
          </LightboxProvider>
        </ParkingsProvider>
        </SocialProvider>
        </NotifsProvider>
        </CatsProvider>
        </CompaniesProvider>
      </BlockProvider>
      </SettingsProvider>
    </AuthProvider>
  );
}
