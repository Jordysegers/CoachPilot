// Vraag of reactie bewerken (eigen bericht, of als beheerder).
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ErrorText, Field, Icon } from '../../components/ui';
import { RichField } from '../../components/RichEditor';
import { useAuth } from '../../lib/auth';
import { getDoc, updateDoc, uploadImage } from '../../lib/db';
import { htmlToText, textToHtml } from '../../lib/domain';
import { C, R, T } from '../../lib/theme';

export default function EditPost() {
  const { id, reply } = useLocalSearchParams<{ id: string; reply?: string }>();
  const { uid } = useAuth();
  const path = reply ? `posts/${id}/replies/${reply}` : 'posts/' + id;
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [html, setHtml] = useState('');
  const [start, setStart] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    getDoc<any>(path).then((d) => {
      if (!d) return;
      setTitle(d.title || '');
      const t = reply ? d.text || htmlToText(d.textHtml) : d.body || htmlToText(d.bodyHtml);
      const h = (reply ? d.textHtml : d.bodyHtml) || textToHtml(t);
      setText(t);
      setHtml(h);
      setStart(h);
      setPhotos(d.photos || []);
      setReady(true);
    });
  }, [path, reply]);

  async function addPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (r.canceled || !r.assets[0]) return;
    setUploading(true);
    try {
      const a = r.assets[0];
      const url = await uploadImage(a.uri, a.mimeType || 'image/jpeg');
      setPhotos((x) => [...x, url]);
    } catch {
      Alert.alert('Uploaden lukte niet');
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    const t = text.trim();
    if (!t) return setErr('De tekst mag niet leeg zijn');
    if (!reply && title.trim().length < 5) return setErr('Geef je vraag een duidelijke titel');
    setBusy(true);
    const meta = { editedAt: Date.now(), editedBy: uid, photos };
    try {
      await updateDoc(path, reply ? { text: t, textHtml: html || textToHtml(t), ...meta } : { title: title.trim(), body: t, bodyHtml: html || textToHtml(t), ...meta });
      router.back();
    } catch {
      setErr('Opslaan lukte niet. Controleer je verbinding.');
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={56}>
      <Stack.Screen
        options={{
          title: reply ? 'Reactie bewerken' : 'Vraag bewerken',
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button">
              <Text style={[T.body, { color: C.accentText }]}>Annuleer</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={save} disabled={busy || !ready} hitSlop={8} accessibilityRole="button">
              <Text style={[T.bodyM, { color: C.accentText, opacity: busy || !ready ? 0.4 : 1 }]}>Bewaar</Text>
            </Pressable>
          ),
        }}
      />
      {!ready ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={C.muted} />
      ) : (
        <ScrollView keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
          {!reply && <Field label="Titel" value={title} onChangeText={setTitle} maxLength={140} />}
          <RichField
            label={reply ? 'Reactie' : 'Bericht'}
            placeholder="Schrijf je tekst"
            initialHtml={start}
            onChange={(v) => {
              setText(v.text);
              setHtml(v.html);
            }}
          />
          <View style={st.wrap}>
            {photos.map((u, i) => (
              <View key={u}>
                <Image source={{ uri: u }} style={st.ph} contentFit="cover" />
                <Pressable style={st.phX} onPress={() => setPhotos(photos.filter((_, j) => j !== i))} hitSlop={8} accessibilityLabel="Foto weghalen">
                  <Icon name="close" size={14} color={C.white} />
                </Pressable>
              </View>
            ))}
            {photos.length < 4 && (
              <Pressable style={[st.ph, st.add]} onPress={addPhoto} accessibilityRole="button" accessibilityLabel="Foto toevoegen">
                {uploading ? <ActivityIndicator color={C.muted} /> : <Icon name="camera-outline" size={22} />}
              </Pressable>
            )}
          </View>
          <ErrorText text={err} />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ph: { width: 80, height: 80, borderRadius: R.control, backgroundColor: C.raised },
  add: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, borderStyle: 'dashed' },
  phX: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(20,22,31,0.7)', alignItems: 'center', justifyContent: 'center' },
});
