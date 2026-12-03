// Naslagartikel.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WikiText } from '../../components/WikiText';
import { Button, Empty, ErrorText, Field, Icon, SoftTag } from '../../components/ui';
import { WIKI_TINT } from './index';
import { useAuth } from '../../lib/auth';
import { addDoc } from '../../lib/db';
import { useWiki } from '../../lib/wiki';
import { C, FONT, R, T, TINT } from '../../lib/theme';

const ASK_CAT: Record<string, string> = { regels: 'rijtijden', tacho: 'rijtijden', buitenland: 'routes' };

export default function WikiArticleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, isMod, isEditorId, nameOf } = useAuth();
  const { byId, cats, loading } = useWiki();
  const a = byId(String(id));
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const canEdit = isMod || isEditorId(uid);

  if (!a) return <Empty loading={loading} icon="book-outline" text="Dit artikel bestaat niet meer" />;
  const cat = cats.find((c) => c.id === a.cat);

  async function suggest() {
    if (note.trim().length < 5) return setErr('Schrijf kort wat er beter kan');
    setBusy(true);
    setErr(null);
    try {
      await addDoc('submissions', { kind: 'wiki', parking: null, parkingName: a!.title, data: { article: a!.id, title: a!.title }, note: note.trim(), by: uid, createdAt: Date.now(), status: 'pending' });
      setOpen(false);
      setNote('');
      Alert.alert('Bedankt', 'De redactie kijkt naar je voorstel.');
    } catch {
      setErr('Versturen lukte niet. Controleer je verbinding.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: C.card }} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
      <Stack.Screen
        options={{
          title: '',
          headerRight: canEdit
            ? () => (
                <Pressable onPress={() => router.push({ pathname: '/wiki/edit', params: { id: a.id } })} hitSlop={8} accessibilityRole="button">
                  <Text style={[T.body, { color: C.accentText }]}>Bewerk</Text>
                </Pressable>
              )
            : undefined,
        }}
      />
      <View style={{ gap: 8 }}>
        {cat && <SoftTag text={cat.t} tint={WIKI_TINT[cat.id] || TINT.blue} />}
        <Text style={st.h1} accessibilityRole="header">{a.title}</Text>
        <Text style={[T.body, { color: C.ink2 }]}>{a.summary}</Text>
        {!!a.updatedAt && (
          <Text style={T.meta}>
            Bijgewerkt {new Date(a.updatedAt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}
            {a.by ? ' door ' + nameOf(a.by) : ''}
          </Text>
        )}
      </View>

      <WikiText text={a.body} />

      {!!a.sources?.length && (
        <View style={st.box}>
          <Text style={T.label}>Bronnen</Text>
          {a.sources.map((s) => (
            <Pressable key={s.url} onPress={() => Linking.openURL(s.url)} style={st.src} accessibilityRole="link" hitSlop={4}>
              <Icon name="open-outline" size={16} color={C.accentText} />
              <Text style={[T.smallM, { color: C.accentText, flex: 1 }]}>{s.t}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={{ gap: 8 }}>
        <Button
          kind="soft"
          icon="chatbubble-outline"
          title="Stel een vraag hierover"
          onPress={() => (uid ? router.push({ pathname: '/post/new', params: ASK_CAT[a.cat] ? { cat: ASK_CAT[a.cat] } : {} }) : router.push('/login'))}
        />
        {open ? (
          <View style={[st.box, { gap: 12 }]}>
            <Field label="Wat klopt er niet of wat mist er?" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Bijvoorbeeld: in Oostenrijk is sinds dit jaar..." />
            <ErrorText text={err} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button small title="Versturen" busy={busy} onPress={suggest} />
              <Button small kind="ghost" title="Annuleer" onPress={() => setOpen(false)} />
            </View>
          </View>
        ) : (
          <Button kind="ghost" icon="create-outline" title="Verbetering voorstellen" onPress={() => (uid ? setOpen(true) : router.push('/login'))} />
        )}
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  h1: { fontFamily: FONT.sb, fontSize: 26, lineHeight: 32, color: C.ink, letterSpacing: -0.3 },
  box: { backgroundColor: C.bg, borderRadius: R.card, padding: 16, gap: 8 },
  src: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
});
