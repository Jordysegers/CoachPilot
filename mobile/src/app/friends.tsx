// Vrienden: verzoeken, mijn vrienden en chauffeurs zoeken.
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar, Button, Card, Field, Icon } from '../components/ui';
import { useAuth } from '../lib/auth';
import { matches } from '../lib/companies';
import { ago } from '../lib/domain';
import { useSocial } from '../lib/social';
import { C, T } from '../lib/theme';

export default function Friends() {
  const { uid, profiles, nameOf } = useAuth();
  const { friends, requests, stateOf, add, accept, remove } = useSocial();
  const [q, setQ] = useState('');
  const qq = q.replace(/^@/, '').trim();
  const hits = qq.length < 2 ? [] : Object.entries(profiles).filter(([id, p]) => id !== uid && p?.name && matches([p.name, p.username, p.company].filter(Boolean).join(' '), qq)).slice(0, 10);
  const sub = (id: string) => [profiles[id]?.username && '@' + profiles[id]?.username, profiles[id]?.company].filter(Boolean).join(' · ');
  const run = (fn: () => Promise<void>) => fn().catch((e) => Alert.alert('Dat lukte niet', e?.message || 'Controleer je verbinding.'));

  if (!uid) return <Button title="Log in om vrienden toe te voegen" onPress={() => router.push('/login')} style={{ margin: 16 }} />;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      {requests.length > 0 && (
        <>
          <Text style={T.h3}>Verzoeken</Text>
          <Card style={{ paddingVertical: 4 }}>
            {requests.map((f, i) => (
              <View key={f.id} style={[st.row, i > 0 && st.sep]}>
                <Pressable onPress={() => router.push(`/user/${f.from}`)} style={[st.row, { flex: 1 }]} accessibilityRole="link">
                  <Avatar id={f.from} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={T.bodyM} numberOfLines={1}>{nameOf(f.from)}</Text>
                    <Text style={T.meta}>wil vrienden worden · {ago(f.at)}</Text>
                  </View>
                </Pressable>
                <Button small title="Accepteer" onPress={() => run(() => accept(f.from))} />
                <Pressable onPress={() => run(() => remove(f.from))} hitSlop={8} accessibilityLabel="Weigeren" style={st.x}>
                  <Icon name="close" />
                </Pressable>
              </View>
            ))}
          </Card>
        </>
      )}

      <Text style={T.h3}>Mijn vrienden</Text>
      <Card style={{ paddingVertical: 4 }}>
        {[...friends]
          .sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'nl'))
          .map((id, i) => (
            <View key={id} style={[st.row, i > 0 && st.sep]}>
              <Pressable onPress={() => router.push(`/user/${id}`)} style={[st.row, { flex: 1 }]} accessibilityRole="link">
                <Avatar id={id} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={T.bodyM} numberOfLines={1}>{nameOf(id)}</Text>
                  {!!sub(id) && <Text style={T.meta} numberOfLines={1}>{sub(id)}</Text>}
                </View>
              </Pressable>
              <Pressable onPress={() => router.push(`/chat/${id}`)} style={st.x} hitSlop={6} accessibilityLabel={`Bericht aan ${nameOf(id)}`}>
                <Icon name="chatbubble-outline" color={C.accentText} />
              </Pressable>
            </View>
          ))}
        {!friends.length && <Text style={[T.small, { paddingVertical: 12 }]}>Nog geen vrienden. Zoek hieronder een chauffeur, of tik op iemands naam in Community.</Text>}
      </Card>

      <Text style={T.h3}>Chauffeurs zoeken</Text>
      <Field value={q} onChangeText={setQ} placeholder="Naam of @gebruikersnaam" autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing" />
      {hits.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {hits.map(([id, p], i) => {
            const s = stateOf(id);
            return (
              <View key={id} style={[st.row, i > 0 && st.sep]}>
                <Pressable onPress={() => router.push(`/user/${id}`)} style={[st.row, { flex: 1 }]} accessibilityRole="link">
                  <Avatar id={id} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={T.bodyM} numberOfLines={1}>{p.name}</Text>
                    {!!sub(id) && <Text style={T.meta} numberOfLines={1}>{sub(id)}</Text>}
                  </View>
                </Pressable>
                {s === 'none' ? (
                  <Button small kind="soft" icon="person-add-outline" title="Voeg toe" onPress={() => run(() => add(id))} />
                ) : (
                  <Text style={T.meta}>{{ sent: 'Verstuurd', received: 'Wacht op jou', friends: 'Vriend' }[s]}</Text>
                )}
              </View>
            );
          })}
        </Card>
      )}
      {qq.length >= 2 && !hits.length && <Text style={T.small}>Niemand gevonden</Text>}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 4 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  x: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
