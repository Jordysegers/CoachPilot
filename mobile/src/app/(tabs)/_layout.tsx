// Tabbalk: de native iOS-tabbalk. Op iOS 26 is dat liquid glass die bij het scrollen kleiner wordt.
import { router } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useEffect } from 'react';
import { welcomeSeen } from '../../lib/welcome';
import { useAuth } from '../../lib/auth';
import { useModQueue } from '../../lib/modActions';
import { useNotifs } from '../../lib/notifs';
import { useSocial } from '../../lib/social';
import { C } from '../../lib/theme';

const badge = (n: number) => (n > 0 ? (n > 9 ? '9+' : String(n)) : undefined);

export default function TabsLayout() {
  const { unread } = useNotifs();
  const { unreadChats, requests } = useSocial();
  const { isMod, uid } = useAuth();
  // Eerste keer ingelogd op dit toestel: laat de welkomstwizard zien.
  useEffect(() => {
    if (!uid) return;
    let live = true;
    welcomeSeen(uid).then((seen) => {
      if (live && !seen) setTimeout(() => router.push("/welcome"), 700);
    });
    return () => {
      live = false;
    };
  }, [uid]);
  const { count: modCount } = useModQueue();
  const chatN = badge(unreadChats + requests.length);
  const homeN = badge(unread);
  const modN = isMod ? badge(modCount) : undefined;
  return (
    <NativeTabs tintColor={C.accent} badgeBackgroundColor={C.accent} minimizeBehavior="never">
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={'house.fill'} />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        {homeN ? <NativeTabs.Trigger.Badge>{homeN}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="kaart" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={'map.fill'} />
        <NativeTabs.Trigger.Label>Kaart</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="community" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={'questionmark.bubble.fill'} />
        <NativeTabs.Trigger.Label>Vragen</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="hangout" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={'bubble.left.and.bubble.right.fill'} />
        <NativeTabs.Trigger.Label>Chat</NativeTabs.Trigger.Label>
        {chatN ? <NativeTabs.Trigger.Badge>{chatN}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={'person.crop.circle.fill'} />
        <NativeTabs.Trigger.Label>Profiel</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="beheer" hidden={!isMod} disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={'checkmark.shield.fill'} />
        <NativeTabs.Trigger.Label>Beheer</NativeTabs.Trigger.Label>
        {modN ? <NativeTabs.Trigger.Badge>{modN}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
