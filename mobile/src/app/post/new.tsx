import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Chip, ErrorText, Field, PSign } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc } from '../../lib/db';
import { DEFAULT_CATS, textToHtml, type Post } from '../../lib/domain';
import { useParkings } from '../../lib/parkings';
import { C, R, T } from '../../lib/theme';

export default function NewPost() {
  const params = useLocalSearchParams<{ place?: string; cat?: string }>();
  const { uid, isBanned } = useAuth();
  const { byId } = useParkings();
  const place = params.place ? byId(params.place) : undefined;
  const [cat, setCat] = useState<string | null>(params.cat || null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = !!(title.trim() || body.trim());

  async function submit() {
    if (!uid) return router.push('/login');
    if (isBanned) return setMsg('Je account is geblokkeerd');
    if (!cat) return setMsg('Kies een categorie, zodat collega’s je vraag vinden');
    if (title.trim().length < 5) return setMsg('Geef je vraag een duidelijke titel');
    if (!body.trim()) return setMsg('Beschrijf je situatie in het bericht');
    setBusy(true);
    const now = Date.now();
    const post: Post = {
      title: title.trim(),
      body: body.trim(),
      bodyHtml: textToHtml(body.trim()),
      mentions: [],
      photos: [],
      cat,
      place: place ? { id: place.id, name: place.name } : null,
      author: uid,
      createdAt: now,
      lastAt: now,
      replyCount: 0,
      likes: [],
    };
    try {
      const id = await addDoc('posts', post);
      router.replace(`/post/${id}`);
    } catch {
      setMsg('Plaatsen lukte niet. Controleer je verbinding.');
      setBusy(false);
    }
  }

  function cancel() {
    if (!dirty) return router.back();
    Alert.alert('Vraag weggooien?', 'Wat je hebt getypt gaat verloren.', [
      { text: 'Verder schrijven', style: 'cancel' },
      { text: 'Weggooien', style: 'destructive', onPress: () => router.back() },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={56}>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Pressable onPress={cancel} hitSlop={8} accessibilityRole="button">
              <Text style={[T.body, { color: C.accentText }]}>Annuleer</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={submit} disabled={busy} hitSlop={8} accessibilityRole="button">
              <Text style={[T.bodyM, { color: C.accentText, opacity: busy ? 0.4 : 1 }]}>Plaats</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {place && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: R.control, padding: 12 }}>
            <PSign size={24} />
            <Text style={[T.smallM, { flex: 1 }]} numberOfLines={1}>Over {place.name}</Text>
          </View>
        )}
        <Field label="Titel" value={title} onChangeText={setTitle} maxLength={140} placeholder="Nachtparkeren in Praag met een 15 m-bus?" autoFocus={!place} />
        <Field
          label="Bericht"
          value={body}
          onChangeText={setBody}
          multiline
          placeholder="Route, datum, buslengte en wat je al geprobeerd hebt"
          style={{ minHeight: 160 }}
        />
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Categorie</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {DEFAULT_CATS.map((c) => (
              <Chip key={c.id} label={c.t} icon={c.ic} on={cat === c.id} onPress={() => setCat(c.id)} />
            ))}
          </View>
        </View>
        <ErrorText text={msg} />
        <Button title="Vraag plaatsen" onPress={submit} busy={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
