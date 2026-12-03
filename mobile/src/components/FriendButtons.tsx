// Vriend toevoegen, verzoek accepteren, bericht sturen of ontvrienden.
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useSocial } from '../lib/social';
import { Button, Tag } from './ui';

export function FriendButtons({ id }: { id: string }) {
  const { uid, nameOf } = useAuth();
  const { stateOf, add, accept, remove } = useSocial();
  const [busy, setBusy] = useState(false);
  if (!uid || id === uid) return null;
  const st = stateOf(id);

  async function run(fn: () => Promise<void>, done?: string) {
    setBusy(true);
    try {
      await fn();
      if (done) Alert.alert(done);
    } catch (e: any) {
      Alert.alert('Dat lukte niet', e?.message || 'Controleer je verbinding.');
    } finally {
      setBusy(false);
    }
  }
  const confirm = (title: string, label: string) =>
    Alert.alert(title, undefined, [
      { text: 'Annuleer', style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => run(() => remove(id)) },
    ]);

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      {st === 'none' && <Button small icon="person-add-outline" title="Vriend toevoegen" busy={busy} onPress={() => run(() => add(id), 'Vriendschapsverzoek verstuurd')} />}
      {st === 'sent' && (
        <>
          <Tag text="Verzoek verstuurd" />
          <Button small kind="ghost" title="Intrekken" onPress={() => confirm('Verzoek intrekken?', 'Intrekken')} />
        </>
      )}
      {st === 'received' && (
        <>
          <Button small icon="checkmark" title="Verzoek accepteren" busy={busy} onPress={() => run(() => accept(id), `Jij en ${nameOf(id)} zijn nu vrienden`)} />
          <Button small kind="soft" title="Weigeren" onPress={() => confirm('Verzoek weigeren?', 'Weigeren')} />
        </>
      )}
      {st === 'friends' && (
        <>
          <Button small icon="chatbubble-outline" title="Bericht sturen" onPress={() => router.push(`/chat/${id}`)} />
          <Tag text="Vrienden" tone="accent" />
          <Button small kind="ghost" title="Ontvrienden" onPress={() => confirm(`${nameOf(id)} ontvrienden?`, 'Ontvrienden')} />
        </>
      )}
    </View>
  );
}
