// Naslagartikel schrijven of bewerken (beheerders en redacteuren).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Chip, ErrorText, Field } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { setDoc } from '../../lib/db';
import { slug, useWiki } from '../../lib/wiki';
import { C, T } from '../../lib/theme';

export default function WikiEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { uid, isMod, isEditorId } = useAuth();
  const { byId, cats } = useWiki();
  const a = id ? byId(String(id)) : undefined;
  const [f, setF] = useState({ title: a?.title || '', summary: a?.summary || '', cat: a?.cat || cats[0].id, body: a?.body || '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!(isMod || isEditorId(uid))) return null;

  async function save() {
    if (!f.title.trim()) return setErr('Geef het artikel een titel');
    if (f.body.trim().length < 20) return setErr('De tekst is nog erg kort');
    setBusy(true);
    setErr(null);
    const key = a?.id || slug(f.title) + '-' + Date.now().toString(36).slice(-4);
    try {
      await setDoc('wiki/' + key, {
        ...(a || {}),
        id: undefined,
        title: f.title.trim(),
        summary: f.summary.trim(),
        cat: f.cat,
        body: f.body.trim(),
        updatedAt: Date.now(),
        by: uid,
      });
      router.back();
    } catch {
      setErr('Opslaan lukte niet. Vraag een beheerder of de naslag al aan staat in de database.');
      setBusy(false);
    }
  }

  function remove() {
    Alert.alert('Artikel verwijderen?', undefined, [
      { text: 'Annuleer', style: 'cancel' },
      {
        text: 'Verwijder',
        style: 'destructive',
        onPress: () =>
          setDoc('wiki/' + a!.id, { ...a, id: undefined, deleted: true, updatedAt: Date.now(), by: uid })
            .then(() => router.dismissTo('/wiki'))
            .catch(() => Alert.alert('Verwijderen lukte niet')),
      },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={56}>
      <Stack.Screen
        options={{
          title: a ? 'Artikel bewerken' : 'Nieuw artikel',
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8}>
              <Text style={[T.body, { color: C.accentText }]}>Annuleer</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <Field label="Titel" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} maxLength={80} />
        <Field label="Korte samenvatting" value={f.summary} onChangeText={(v) => setF({ ...f, summary: v })} maxLength={160} />
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Onderwerp</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {cats.map((c) => (
              <Chip key={c.id} label={c.t} on={f.cat === c.id} onPress={() => setF({ ...f, cat: c.id })} />
            ))}
          </View>
        </View>
        <Field
          label="Tekst"
          hint="Begin een regel met ## voor een kopje en met - voor een opsomming. Een lege regel start een nieuwe alinea."
          value={f.body}
          onChangeText={(v) => setF({ ...f, body: v })}
          multiline
          style={{ minHeight: 280 }}
        />
        <ErrorText text={err} />
        <Button title="Opslaan" onPress={save} busy={busy} />
        {a && isMod && <Button title="Verwijderen" kind="danger" onPress={remove} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
