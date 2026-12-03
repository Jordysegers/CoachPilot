// Nieuwsbericht schrijven of bewerken. Redacteuren en beheerders publiceren direct;
// anderen sturen het in ter beoordeling.
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Button, ErrorText, Field } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, getDoc, setDoc, updateDoc, uploadImage } from '../../lib/db';
import { htmlToText, textToHtml } from '../../lib/domain';
import { reviewSub, type Submission } from '../../lib/modActions';
import { sendPush } from '../../lib/notify';
import { C, R, T } from '../../lib/theme';

export default function NewsEdit() {
  const { id, tip } = useLocalSearchParams<{ id?: string; tip?: string }>();
  const { uid, isBanned, isEditorId } = useAuth();
  const pub = isEditorId(uid);
  const [d, setD] = useState({ title: '', body: '', source: '', sourceName: '', photo: '' });
  const [orig, setOrig] = useState<any>(null);
  const [tipSub, setTipSub] = useState<Submission | null>(null);
  const [push, setPush] = useState(false);
  const [ready, setReady] = useState(!id && !tip);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof d) => (v: string) => setD((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (id)
      getDoc<any>('news/' + id).then((n) => {
        if (n) {
          setOrig(n);
          setD({ title: n.title || '', body: n.body || htmlToText(n.bodyHtml), source: n.source || '', sourceName: n.sourceName || '', photo: n.photo || '' });
        }
        setReady(true);
      });
    else if (tip)
      getDoc<Submission>('submissions/' + tip).then((s) => {
        if (s) {
          setTipSub(s);
          setD({ title: s.data?.title || s.parkingName || '', body: s.note || '', source: s.data?.link || '', sourceName: '', photo: '' });
        }
        setReady(true);
      });
  }, [id, tip]);

  async function pickPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.75 });
    if (r.canceled || !r.assets[0]) return;
    setUploading(true);
    try {
      const a = r.assets[0];
      set('photo')(await uploadImage(a.uri, a.mimeType || 'image/jpeg'));
    } catch {
      Alert.alert('Uploaden lukte niet');
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (isBanned) return setErr('Je account is geblokkeerd');
    const t = d.title.trim();
    const body = d.body.trim();
    if (!t) return setErr('Geef het bericht een titel');
    if (!body && !d.photo) return setErr('Schrijf iets of voeg een foto toe');
    const s = d.source.trim();
    if (s && !/^https?:\/\//i.test(s)) return setErr('Laat de link beginnen met https://');
    const base = { title: t, body, bodyHtml: textToHtml(body), source: s, sourceName: d.sourceName.trim(), photo: d.photo };
    setBusy(true);
    setErr(null);
    try {
      if (pub) {
        if (orig) {
          await updateDoc('news/' + orig.id, { ...base, editedAt: Date.now() });
          router.back();
          return;
        }
        const nid = 'n' + Date.now().toString(36);
        await setDoc('news/' + nid, { ...base, author: tipSub?.by || uid, createdAt: Date.now(), editedAt: null });
        if (push) sendPush({ broadcast: { title: t, body: body.slice(0, 140), url: '/?open=news:' + nid } }).catch(() => {});
        if (tipSub) await reviewSub(uid!, tipSub, 'approved');
        router.replace(`/news/${nid}`);
      } else {
        await addDoc('submissions', { kind: 'newspost', parking: null, parkingName: t, data: base, note: '', photos: [], by: uid, createdAt: Date.now(), status: 'pending' });
        Alert.alert('Bedankt', 'Een moderator bekijkt je bericht voordat het verschijnt.');
        router.back();
      }
    } catch {
      setErr('Opslaan lukte niet. Controleer je verbinding.');
      setBusy(false);
    }
  }

  const action = orig ? 'Bewaar' : pub ? 'Publiceer' : 'Stuur in';
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={56}>
      <Stack.Screen
        options={{
          title: orig ? 'Bericht bewerken' : 'Nieuws delen',
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button">
              <Text style={[T.body, { color: C.accentText }]}>Annuleer</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={submit} disabled={busy || !ready} hitSlop={8} accessibilityRole="button">
              <Text style={[T.bodyM, { color: C.accentText, opacity: busy || !ready ? 0.4 : 1 }]}>{action}</Text>
            </Pressable>
          ),
        }}
      />
      {!ready ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={C.muted} />
      ) : (
        <ScrollView keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
          {!pub && <Text style={T.small}>Een moderator bekijkt je bericht voordat het verschijnt.</Text>}
          <Field label="Titel" value={d.title} onChangeText={set('title')} maxLength={140} placeholder="Nieuwe parkeerregels voor touringcars in Antwerpen" />
          <Field label="Bericht" value={d.body} onChangeText={set('body')} multiline style={{ minHeight: 160 }} placeholder="Wat verandert er, voor wie, vanaf wanneer?" />
          <View style={{ gap: 8 }}>
            <Text style={T.label}>Foto (optioneel)</Text>
            {!!d.photo && /^https?:/.test(d.photo) && <Image source={{ uri: d.photo }} style={{ width: '100%', height: 168, borderRadius: R.card }} contentFit="cover" />}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button small kind="soft" icon="image-outline" title={d.photo ? 'Andere foto' : 'Foto toevoegen'} busy={uploading} onPress={pickPhoto} />
              {!!d.photo && <Button small kind="ghost" title="Weghalen" onPress={() => set('photo')('')} />}
            </View>
          </View>
          <Field label="Link naar bron (optioneel)" value={d.source} onChangeText={set('source')} maxLength={300} placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} />
          <Field label="Naam van de bron" value={d.sourceName} onChangeText={set('sourceName')} maxLength={60} placeholder="Stad Antwerpen" />
          {pub && !orig && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={[T.body, { flex: 1 }]}>Stuur een pushmelding naar iedereen</Text>
              <Switch value={push} onValueChange={setPush} trackColor={{ true: C.accent }} />
            </View>
          )}
          <ErrorText text={err} />
          <Button title={orig ? 'Bewaar' : pub ? 'Publiceren' : 'Insturen ter beoordeling'} onPress={submit} busy={busy} />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
