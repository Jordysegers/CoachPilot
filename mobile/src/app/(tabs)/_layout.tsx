// Tabbalk: de native iOS-tabbalk. Op iOS 26 is dat liquid glass die bij het scrollen kleiner wordt.
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useAuth } from '../../lib/auth';
import { useModQueue } from '../../lib/modActions';
import { useNotifs } from '../../lib/notifs';
import { useSocial } from '../../lib/social';
import { C } from '../../lib/theme';

const badge = (n: number) => (n > 0 ? (n > 9 ? '9+' : String(n)) : undefined);

export default function TabsLayout() {
  const { unread } = useNotifs();
  const { unreadChats, requests } = useSocial();
  const { isMod } = useAuth();
  const { count: modCount } = useModQueue();
  const chatN = badge(unreadChats + requests.length);
  const homeN = badge(unread);
  const modN = isMod ? badge(modCount) : undefined;
  return (
    <NativeTabs tintColor={C.accent} badgeBackgroundColor={C.accent} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        {homeN ? <NativeTabs.Trigger.Badge>{homeN}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="kaart" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} />
        <NativeTabs.Trigger.Label>Kaart</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="community" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left.and.bubble.right', selected: 'bubble.left.and.bubble.right.fill' }} />
        <NativeTabs.Trigger.Label>Vragen</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="hangout" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'cup.and.saucer', selected: 'cup.and.saucer.fill' }} />
        <NativeTabs.Trigger.Label>Chat</NativeTabs.Trigger.Label>
        {chatN ? <NativeTabs.Trigger.Badge>{chatN}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} />
        <NativeTabs.Trigger.Label>Profiel</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="beheer" hidden={!isMod} disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'checkmark.shield', selected: 'checkmark.shield.fill' }} />
        <NativeTabs.Trigger.Label>Beheer</NativeTabs.Trigger.Label>
        {modN ? <NativeTabs.Trigger.Badge>{modN}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
