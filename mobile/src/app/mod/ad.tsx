// Advertentie maken of bewerken (beheerders).
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Button, Chip, ErrorText, Field } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, deleteDoc, setDoc, uploadImage } from '../../lib/db';
import { useSettings } from '../../lib/settings';
import { C, R, T } from '../../lib/theme';
import { AD_SLOTS } from './ads';

export default function AdEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { uid, isMod } = useAuth();
  const { ads } = useSettings();
  const a = id ? ads.find((x) => x.id === id) : undefined;
  const [d, setD] = useState({
    title: a?.title || '',
    kind: a?.kind || 'image',
    image: a?.image || '',
    link: a?.link || '',
    code: a?.code || '',
    slots: a?.slots || ([] as string[]),
    active: a?.active !== false,
    prio: a?.prio || 1,
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!isMod) return null;

  async function pick() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (r.canceled || !r.assets[0]) return;
    setUploading(true);
    try {
      const x = r.assets[0];
      const url = await uploadImage(x.uri, x.mimeType || 'image/jpeg');
      setD((v) => ({ ...v, image: url }));
    } catch {
      Alert.alert('Uploaden lukte niet');
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (!d.title.trim()) return setErr('Geef de advertentie een naam');
    if (d.kind === 'image' && !d.image) return setErr('Kies een afbeelding');
    if (d.kind === 'image' && d.link && !/^https?:\/\//.test(d.link)) return setErr('De link moet beginnen met https://');
    if (d.kind === 'code' && !d.code.trim()) return setErr('Plak de advertentiecode');
    setBusy(true);
    const doc = { ...d, title: d.title.trim(), link: d.link.trim(), updatedAt: Date.now(), by: uid, createdAt: a?.createdAt || Date.now() };
    try {
      if (a) await setDoc('ads/' + a.id, doc);
      else await addDoc('ads', doc);
      router.back();
    } catch {
      setErr('Opslaan lukte niet. Controleer je verbinding.');
      setBusy(false);
    }
  }

  function remove() {
    Alert.alert('Advertentie verwijderen?', undefined, [
      { text: 'Annuleer', style: 'cancel' },
      { text: 'Verwijder', style: 'destructive', onPress: () => deleteDoc('ads/' + a!.id).then(() => router.back()).catch(() => Alert.alert('Verwijderen lukte niet')) },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={56}>
      <Stack.Screen
        options={{
          title: a ? 'Advertentie bewerken' : 'Nieuwe advertentie',
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8}>
              <Text style={[T.body, { color: C.accentText }]}>Annuleer</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Field label="Naam (alleen voor jou zichtbaar)" value={d.title} onChangeText={(v) => setD({ ...d, title: v })} maxLength={60} placeholder="Zomeractie Hotel X" />
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Soort</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Afbeelding" icon="image-outline" on={d.kind === 'image'} onPress={() => setD({ ...d, kind: 'image' })} />
            <Chip label="Code (Google Ads)" icon="code-slash-outline" on={d.kind === 'code'} onPress={() => setD({ ...d, kind: 'code' })} />
          </View>
        </View>
        {d.kind === 'image' ? (
          <>
            {!!d.image && <Image source={{ uri: d.image }} style={{ width: '100%', aspectRatio: 4, borderRadius: R.control, backgroundColor: C.raised }} contentFit="cover" />}
            <Button small kind="soft" icon="image-outline" title={d.image ? 'Andere afbeelding' : 'Afbeelding kiezen'} busy={uploading} onPress={pick} style={{ alignSelf: 'flex-start' }} />
            <Text style={T.meta}>Een liggende afbeelding werkt het best, bijvoorbeeld 1200 × 300 pixels.</Text>
            <Field label="Link" value={d.link} onChangeText={(v) => setD({ ...d, link: v })} placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} />
          </>
        ) : (
          <>
            <Field label="Advertentiecode" value={d.code} onChangeText={(v) => setD({ ...d, code: v })} multiline autoCapitalize="none" autoCorrect={false} style={{ minHeight: 120, fontSize: 13 }} />
            <Text style={T.meta}>Code-advertenties verschijnen alleen op de website, niet in de app.</Text>
          </>
        )}
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Waar tonen</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Overal" on={!d.slots.length} onPress={() => setD({ ...d, slots: [] })} />
            {AD_SLOTS.map(([k, t]) => (
              <Chip key={k} label={t} on={d.slots.includes(k)} onPress={() => setD({ ...d, slots: d.slots.includes(k) ? d.slots.filter((x) => x !== k) : [...d.slots, k] })} />
            ))}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Prioriteit</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Chip key={n} label={String(n)} on={d.prio === n} onPress={() => setD({ ...d, prio: n })} />
            ))}
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={[T.body, { flex: 1 }]}>Actief</Text>
          <Switch value={d.active} onValueChange={(v) => setD({ ...d, active: v })} trackColor={{ true: C.accent }} />
        </View>
        <ErrorText text={err} />
        <Button title="Opslaan" onPress={save} busy={busy} />
        {a && <Button title="Verwijderen" kind="danger" onPress={remove} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
