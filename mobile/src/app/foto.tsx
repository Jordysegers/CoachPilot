// Foto delen: een moment onderweg voor je vrienden en collega's. Komt in de Home-feed van je
// vrienden en op je profiel. Opgeslagen als bericht met type 'photo' (niet bij Vragen).
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Icon } from '../components/ui';
import { useAuth } from '../lib/auth';
import { addDoc, uploadImage } from '../lib/db';
import type { Post } from '../lib/domain';
import { C, F, T } from '../lib/theme';

type Pic = { uri: string; url?: string; failed?: boolean };
const MAX = 4;

export default function Foto() {
  const insets = useSafeAreaInsets();
  const { uid, nameOf, isBanned } = useAuth();
  const [pics, setPics] = useState<Pic[]>([]);
  const [text, setText] = useState('');
  const [where, setWhere] = useState('');
  const [here, setHere] = useState('');
  const [busy, setBusy] = useState(false);

  // Plaatsnaam voorstellen (alleen als je al toestemming gaf), nooit automatisch toevoegen.
  useEffect(() => {
    (async () => {
      try {
        const p = await Location.getForegroundPermissionsAsync();
        if (!p.granted) return;
        const pos = await Location.getLastKnownPositionAsync();
        if (!pos) return;
        const [a] = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setHere(a?.city || a?.subregion || '');
      } catch {}
    })();
  }, []);

  async function add(camera: boolean) {
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert('Geen toegang tot de camera', 'Zet de camera aan voor BusConnect in Instellingen.');
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: !camera, selectionLimit: MAX - pics.length };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled) return;
    const fresh = r.assets.slice(0, MAX - pics.length);
    setPics((x) => [...x, ...fresh.map((a) => ({ uri: a.uri }))]);
    // Meteen uploaden, zodat "Plaats" snel klaar is.
    for (const a of fresh) {
      uploadImage(a.uri, a.mimeType || 'image/jpeg', 1600)
        .then((url) => setPics((x) => x.map((p) => (p.uri === a.uri ? { ...p, url } : p))))
        .catch(() => setPics((x) => x.map((p) => (p.uri === a.uri ? { ...p, failed: true } : p))));
    }
  }

  const uploading = pics.some((p) => !p.url && !p.failed);
  const ready = pics.some((p) => p.url) && !uploading && !busy;

  async function post() {
    if (!uid) return router.push('/login');
    if (isBanned) return Alert.alert('Je account is geblokkeerd');
    setBusy(true);
    const now = Date.now();
    const data: Post = {
      type: 'photo',
      title: '',
      body: text.trim(),
      photos: pics.filter((p) => p.url).map((p) => p.url!),
      author: uid,
      createdAt: now,
      lastAt: now,
      replyCount: 0,
      likes: [],
      ...(where.trim() ? { where: where.trim() } : {}),
    };
    try {
      await addDoc('posts', data);
      router.back();
    } catch (e: any) {
      setBusy(false);
      Alert.alert('Plaatsen lukte niet', e?.message || 'Controleer je verbinding.');
    }
  }

  function cancel() {
    if (!pics.length && !text.trim()) return router.back();
    Alert.alert('Foto weggooien?', undefined, [
      { text: 'Verder', style: 'cancel' },
      { text: 'Weggooien', style: 'destructive', onPress: () => router.back() },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.card }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[st.bar, { paddingTop: insets.top > 30 ? 12 : insets.top + 8 }]}>
        <Pressable onPress={cancel} hitSlop={8} accessibilityRole="button">
          <Text style={st.cancel}>Annuleer</Text>
        </Pressable>
        <Text style={T.h3}>Foto delen</Text>
        <Pressable onPress={post} disabled={!ready} hitSlop={8} style={[st.post, !ready && { opacity: 0.4 }]} accessibilityRole="button">
          {busy || uploading ? <ActivityIndicator size="small" color={C.white} /> : <Text style={st.postT}>Plaats</Text>}
        </Pressable>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ paddingBottom: 40 }}>
        {pics.length === 0 ? (
          <View style={st.pick}>
            <Pressable onPress={() => add(false)} style={({ pressed }) => [st.big, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Icon name="images-outline" size={34} color={C.accent} />
              <Text style={st.bigT}>Kies uit je foto's</Text>
              <Text style={T.meta}>Tot {MAX} foto's</Text>
            </Pressable>
            <Pressable onPress={() => add(true)} style={({ pressed }) => [st.big, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Icon name="camera-outline" size={34} color={C.accent} />
              <Text style={st.bigT}>Maak een foto</Text>
              <Text style={T.meta}>Met je camera</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView horizontal pagingEnabled={pics.length > 1} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 8 }}>
            {pics.map((p) => (
              <View key={p.uri} style={[st.shot, pics.length > 1 && { width: 280 }]}>
                <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                {!p.url && !p.failed && (
                  <View style={st.veil}>
                    <ActivityIndicator color={C.white} />
                  </View>
                )}
                {p.failed && (
                  <View style={st.veil}>
                    <Text style={[T.smallM, { color: C.white }]}>Uploaden mislukt</Text>
                  </View>
                )}
                <Pressable onPress={() => setPics((x) => x.filter((q) => q.uri !== p.uri))} hitSlop={8} style={st.x} accessibilityRole="button" accessibilityLabel="Foto weghalen">
                  <Icon name="close" size={16} color={C.white} />
                </Pressable>
              </View>
            ))}
            {pics.length < MAX && (
              <Pressable onPress={() => add(false)} style={({ pressed }) => [st.more, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Nog een foto toevoegen">
                <Icon name="add" size={28} color={C.accent} />
              </Pressable>
            )}
          </ScrollView>
        )}

        <View style={st.compose}>
          {!!uid && <Avatar id={uid} size={36} />}
          <View style={{ flex: 1, gap: 2 }}>
            {!!uid && <Text style={T.bodyM}>{nameOf(uid)}</Text>}
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Vertel er iets bij (mag leeg)"
              placeholderTextColor={C.muted}
              multiline
              maxLength={500}
              style={st.input}
            />
          </View>
        </View>

        <View style={st.whereRow}>
          <Icon name="location-outline" size={18} color={C.ink2} />
          <TextInput value={where} onChangeText={setWhere} placeholder="Plaats (mag leeg)" placeholderTextColor={C.muted} maxLength={40} style={st.whereIn} />
          {!!here && !where && (
            <Pressable onPress={() => setWhere(here)} style={st.chip} accessibilityRole="button">
              <Text style={st.chipT}>{here}</Text>
            </Pressable>
          )}
        </View>
        <Text style={[T.meta, { paddingHorizontal: 20, paddingTop: 12 }]}>Je foto komt in de feed van je vrienden en op je profiel. Alle chauffeurs kunnen hem zien.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  cancel: { ...F.r, fontSize: 17, color: C.accent },
  post: { height: 34, minWidth: 72, paddingHorizontal: 14, borderRadius: 17, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  postT: { ...F.sb, fontSize: 15, color: C.white },
  pick: { flexDirection: 'row', gap: 12, padding: 16 },
  big: { flex: 1, aspectRatio: 0.9, borderRadius: 16, borderCurve: 'continuous', backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', gap: 6 },
  bigT: { ...F.sb, fontSize: 15, color: C.ink, textAlign: 'center' },
  shot: { width: 343, aspectRatio: 4 / 5, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: C.raised },
  veil: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  x: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  more: { width: 80, aspectRatio: 4 / 5, alignSelf: 'center', borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  compose: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 16 },
  input: { ...F.r, fontSize: 17, lineHeight: 22, color: C.ink, minHeight: 66, textAlignVertical: 'top', paddingTop: 2 },
  whereRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  whereIn: { flex: 1, ...F.r, fontSize: 16, color: C.ink, height: 36 },
  chip: { height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: C.raised, justifyContent: 'center' },
  chipT: { ...F.m, fontSize: 14, color: C.ink },
});
