// Bedrijf toevoegen of bewerken (beheerders).
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Button, ErrorText, Field } from '../../components/ui';
import { CompanyLogo } from '../../components/Company';
import { useAuth } from '../../lib/auth';
import { ckey, useCompanies } from '../../lib/companies';
import { uploadImage } from '../../lib/db';
import { C, R, T } from '../../lib/theme';

export default function CompanyEditor() {
  const { name: param } = useLocalSearchParams<{ name?: string }>();
  const { isMod } = useAuth();
  const { get, save, names } = useCompanies();
  const co = param ? get(param) : undefined;
  const [f, setF] = useState({ name: co?.name || param || '', city: co?.city || '', website: co?.website || '', about: co?.about || '', logo: co?.logo || '' });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const isNew = !co;

  if (!isMod) return null;

  async function pickLogo() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled || !r.assets[0]) return;
    setUploading(true);
    try {
      const a = r.assets[0];
      set('logo')(await uploadImage(a.uri, a.mimeType || 'image/png'));
    } catch {
      Alert.alert('Uploaden lukte niet', 'Probeer een kleiner bestand of controleer je verbinding.');
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    const name = f.name.trim();
    if (!name) return setErr('Vul de naam van het bedrijf in');
    const clash = names.find((n) => ckey(n) === ckey(name));
    if (clash && (isNew || ckey(name) !== ckey(co!.name))) return setErr(`“${clash}” staat al in de lijst`);
    let website = f.website.trim();
    if (website && !/^https?:\/\//.test(website)) website = 'https://' + website;
    setBusy(true);
    setErr(null);
    try {
      await save(name, { name, city: f.city.trim(), website, about: f.about.trim(), logo: f.logo, deleted: false });
      if (co && ckey(co.name) !== ckey(name)) await save(co.name, { deleted: true, mergedInto: name });
      router.back();
    } catch {
      setErr('Opslaan lukte niet. Controleer je verbinding.');
      setBusy(false);
    }
  }

  function remove() {
    Alert.alert(`${co!.name} verwijderen?`, 'Het bedrijf verdwijnt uit de lijst. Profielen houden de naam als gewone tekst.', [
      { text: 'Annuleer', style: 'cancel' },
      {
        text: 'Verwijder',
        style: 'destructive',
        onPress: async () => {
          try {
            await save(co!.name, { deleted: true });
            router.back();
          } catch {
            setErr('Verwijderen lukte niet. Controleer je verbinding.');
          }
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={56}>
      <Stack.Screen
        options={{
          title: isNew ? 'Nieuw bedrijf' : 'Bedrijf bewerken',
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button">
              <Text style={[T.body, { color: C.accentText }]}>Annuleer</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={submit} disabled={busy} hitSlop={8} accessibilityRole="button">
              <Text style={[T.bodyM, { color: C.accentText, opacity: busy ? 0.4 : 1 }]}>Bewaar</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Field label="Naam" value={f.name} onChangeText={set('name')} maxLength={60} autoFocus={isNew} />
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Logo</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {f.logo && /^https?:/.test(f.logo) ? (
              <Image source={{ uri: f.logo }} style={{ width: 120, height: 48, borderRadius: R.tag, backgroundColor: C.white }} contentFit="contain" />
            ) : (
              <CompanyLogo name={f.name || '?'} size={48} />
            )}
            <Button small kind="soft" icon="image-outline" title={f.logo ? 'Wijzigen' : 'Uploaden'} busy={uploading} onPress={pickLogo} />
            {!!f.logo && <Button small kind="ghost" title="Weghalen" onPress={() => set('logo')('')} />}
          </View>
        </View>
        <Field label="Vestigingsplaats" value={f.city} onChangeText={set('city')} maxLength={50} />
        <Field label="Website" value={f.website} onChangeText={set('website')} maxLength={120} placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} />
        <Field label="Over het bedrijf" value={f.about} onChangeText={set('about')} multiline maxLength={600} />
        <ErrorText text={err} />
        <Button title="Bewaar" onPress={submit} busy={busy} />
        {!isNew && <Button title="Verwijder uit de lijst" kind="danger" onPress={remove} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
