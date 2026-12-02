import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Button, Chip, ErrorText, Field, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc } from '../../lib/db';
import { DEFAULT_CATS, textToHtml, type Post } from '../../lib/domain';
import { useParkings } from '../../lib/parkings';
import { C } from '../../lib/theme';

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

  async function submit() {
    if (!uid) return setMsg('Log eerst in.');
    if (isBanned) return setMsg('Je account is geblokkeerd.');
    if (!cat) return setMsg('Kies een categorie, zodat anderen je vraag terugvinden.');
    if (!title.trim()) return setMsg('Geef je vraag een titel.');
    if (!body.trim()) return setMsg('Schrijf ook een bericht.');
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
    } catch (e: any) {
      setMsg('Plaatsen lukte niet: ' + (e?.message || 'onbekende fout'));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={s.label}>Categorie *</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DEFAULT_CATS.map((c) => (
            <Chip key={c.id} label={c.t} icon={c.ic} on={cat === c.id} onPress={() => setCat(c.id)} />
          ))}
        </View>
        <Field label="Titel" value={title} onChangeText={setTitle} maxLength={140} placeholder="Bijv. Nachtparkeren in Praag met 15m bus?" />
        <Field
          label="Bericht"
          value={body}
          onChangeText={setBody}
          multiline
          placeholder="Beschrijf je situatie: route, datum, buslengte, wat je al geprobeerd hebt…"
          style={{ minHeight: 160 }}
        />
        {place && <Text style={{ color: C.accent, fontWeight: '700' }}>📍 {place.name}</Text>}
        <ErrorText text={msg} />
        <Button title="Vraag plaatsen" onPress={submit} busy={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
