// Parking doorgeven of een wijziging voorstellen. Moderators slaan direct live op.
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { type Region } from 'react-native-maps';
import { Button, Chip, ErrorText, Field, Icon, PSign } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { addDoc, uploadImage } from '../../lib/db';
import { COUNTRIES_NL, SVC } from '../../lib/domain';
import { saveParkingDoc, type ParkingForm } from '../../lib/modActions';
import { useParkings } from '../../lib/parkings';
import { useSettings } from '../../lib/settings';
import { C, R, T } from '../../lib/theme';

export default function ParkingEdit() {
  const params = useLocalSearchParams<{ id?: string; lat?: string; lon?: string }>();
  const { uid, isMod, isBanned } = useAuth();
  const { byId } = useParkings();
  useSettings(); // tekent opnieuw als beheerders voorzieningen aanpassen
  const p = params.id ? byId(params.id) : undefined;
  const isNew = !p;
  const [d, setD] = useState({
    name: p?.name || '',
    address: p?.address || '',
    city: p?.city || '',
    country: p?.country || 'NL',
    price: p?.price || '',
    spots: p?.spots ? String(p.spots) : '',
    maxh: p?.maxh || '',
    note: p?.note || '',
    hours: p?.hours || '',
    phone: p?.phone || '',
    svc: [...(p?.svc || [])],
  });
  const start = p ? { lat: p.lat, lon: p.lon } : params.lat ? { lat: Number(params.lat), lon: Number(params.lon) } : null;
  const [loc, setLoc] = useState<{ lat: number; lon: number } | null>(start);
  const [photos, setPhotos] = useState<string[]>([]);
  const [modNote, setModNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const map = useRef<MapView>(null);
  const set = (k: keyof typeof d) => (v: string) => setD((x) => ({ ...x, [k]: v }));
  const center = start || { lat: 52.1, lon: 5.3 };

  if (!uid) return null;

  async function here() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return Alert.alert('Geen toegang tot je locatie', 'Zet locatie aan voor Coachpilot in Instellingen, of sleep de kaart.');
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    const l = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    setLoc(l);
    map.current?.animateToRegion({ latitude: l.lat, longitude: l.lon, latitudeDelta: 0.004, longitudeDelta: 0.004 }, 300);
  }

  async function addPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (r.canceled || !r.assets[0]) return;
    setUploading(true);
    try {
      const a = r.assets[0];
      const url = await uploadImage(a.uri, a.mimeType || 'image/jpeg');
      setPhotos((x) => [...x, url]);
    } catch {
      Alert.alert('Uploaden lukte niet', 'Probeer een kleinere foto of controleer je verbinding.');
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (isBanned) return setErr('Je account is geblokkeerd. Je kunt niets meer insturen.');
    const clean: ParkingForm = {
      name: d.name.trim(),
      address: d.address.trim(),
      city: d.city.trim(),
      country: d.country,
      price: d.price.trim(),
      spots: parseInt(d.spots, 10) || 0,
      maxh: d.maxh.trim(),
      note: d.note.trim(),
      hours: d.hours.trim(),
      phone: d.phone.trim(),
      svc: d.svc,
    };
    if (isNew) {
      const miss = [!clean.name && 'naam', !clean.city && 'plaats', !loc && 'locatie'].filter(Boolean);
      if (miss.length) return setErr('Vul nog in: ' + miss.join(', '));
    }
    setBusy(true);
    setErr(null);
    try {
      if (isMod) {
        if (isNew) {
          await saveParkingDoc('u' + Date.now().toString(36), { ...clean, lat: loc!.lat, lon: loc!.lon, photos, isNew: true, addedBy: uid, addedAt: Date.now() });
          Alert.alert('Parking staat live op de kaart');
        } else {
          const patch: any = { ...clean, lat: loc?.lat ?? p!.lat, lon: loc?.lon ?? p!.lon };
          if (!patch.name) delete patch.name;
          if (!patch.city) delete patch.city;
          if (!patch.spots) delete patch.spots;
          if (photos.length) patch.photos = [...(p!.photos || []), ...photos];
          await saveParkingDoc(p!.id, patch);
          Alert.alert('Wijziging staat live');
        }
        return router.back();
      }
      let sub: any;
      if (isNew) sub = { kind: 'new', parking: null, parkingName: clean.name, data: { ...clean, lat: loc!.lat, lon: loc!.lon } };
      else {
        const ch: any = {};
        (['name', 'price', 'maxh', 'address', 'note', 'hours', 'phone'] as const).forEach((k) => {
          if (clean[k] !== ((p as any)[k] || '') && (clean[k] || (p as any)[k])) ch[k] = clean[k];
        });
        if (clean.spots && clean.spots !== p!.spots) ch.spots = clean.spots;
        if ([...(p!.svc || [])].sort().join() !== [...clean.svc].sort().join()) ch.svc = clean.svc;
        if (!Object.keys(ch).length && !photos.length) {
          setBusy(false);
          return setErr('Je hebt nog niets gewijzigd en geen foto toegevoegd');
        }
        sub = { kind: Object.keys(ch).length ? 'edit' : 'photo', parking: p!.id, parkingName: p!.name, data: ch };
      }
      await addDoc('submissions', { ...sub, photos, note: modNote.trim(), by: uid, createdAt: Date.now(), status: 'pending' });
      Alert.alert('Bedankt voor je bijdrage', 'Een moderator bekijkt het zo snel mogelijk. Je ziet de status onder Account.');
      router.back();
    } catch {
      setErr(isMod ? 'Opslaan lukte niet. Controleer je verbinding.' : 'Insturen lukte niet. Probeer het opnieuw.');
      setBusy(false);
    }
  }

  function remove() {
    Alert.alert(`${p!.name} verwijderen?`, 'De parking verdwijnt van de kaart, in de app en op de website.', [
      { text: 'Annuleer', style: 'cancel' },
      {
        text: 'Verwijder',
        style: 'destructive',
        onPress: async () => {
          try {
            await saveParkingDoc(p!.id, { deleted: true });
            router.dismissAll();
          } catch {
            setErr('Verwijderen lukte niet. Controleer je verbinding.');
          }
        },
      },
    ]);
  }

  const title = isMod ? (isNew ? 'Parking toevoegen' : 'Parking bewerken') : isNew ? 'Parking doorgeven' : 'Wijziging doorgeven';

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={56}>
      <Stack.Screen
        options={{
          title,
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button">
              <Text style={[T.body, { color: C.accentText }]}>Annuleer</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={submit} disabled={busy} hitSlop={8} accessibilityRole="button">
              <Text style={[T.bodyM, { color: C.accentText, opacity: busy ? 0.4 : 1 }]}>{isMod ? 'Bewaar' : 'Stuur in'}</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Text style={T.small}>
          {isMod
            ? 'Als beheerder staat wat je opslaat direct live.'
            : isNew
              ? 'Ken je een busparking die nog niet in de app staat? Vul de basis in. Een moderator controleert het en zet hem live.'
              : `Klopt er iets niet bij ${p!.name}? Pas het aan of voeg foto’s toe. Een moderator controleert het voordat het live gaat.`}
        </Text>

        <Field label={'Naam van de parking' + (isNew ? ' *' : '')} value={d.name} onChangeText={set('name')} maxLength={80} placeholder="Busparking Stationsplein" />
        <Field label="Adres" value={d.address} onChangeText={set('address')} maxLength={120} placeholder="Straat en huisnummer, postcode" />

        {(isNew || isMod) && (
          <>
            <Field label={'Plaats' + (isNew ? ' *' : '')} value={d.city} onChangeText={set('city')} maxLength={50} />
            <View style={{ gap: 8 }}>
              <Text style={T.label}>Land</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {Object.entries(COUNTRIES_NL).map(([k, v]) => (
                  <Chip key={k} label={v} on={d.country === k} onPress={() => set('country')(k)} />
                ))}
              </ScrollView>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={T.label}>Locatie{isNew ? ' *' : ''}</Text>
              <View style={st.mapBox}>
                <MapView
                  ref={map}
                  style={StyleSheet.absoluteFill}
                  initialRegion={{ latitude: center.lat, longitude: center.lon, latitudeDelta: start ? 0.006 : 3, longitudeDelta: start ? 0.006 : 3 }}
                  onRegionChangeComplete={(r: Region, det?: { isGesture?: boolean }) => {
                    if (det?.isGesture === false && !loc) return;
                    setLoc({ lat: r.latitude, lon: r.longitude });
                  }}
                  showsPointsOfInterests={false}
                  rotateEnabled={false}
                  pitchEnabled={false}
                />
                <View style={st.pin} pointerEvents="none">
                  <PSign size={32} ring />
                </View>
              </View>
              <View style={st.locRow}>
                <Text style={[T.meta, { flex: 1 }]}>{loc ? `${loc.lat.toFixed(5)}, ${loc.lon.toFixed(5)}` : 'Sleep de kaart tot het bord op de ingang staat'}</Text>
                <Button small kind="soft" icon="locate-outline" title="Hier" onPress={here} />
              </View>
            </View>
          </>
        )}

        <Field label={'Aantal busplekken' + (isNew ? '' : '')} value={d.spots} onChangeText={set('spots')} keyboardType="number-pad" maxLength={4} />
        <Field label="Tarief" value={d.price} onChangeText={set('price')} maxLength={20} placeholder="€15/dag of Gratis" />
        <Field label="Maximale parkeerduur" value={d.maxh} onChangeText={set('maxh')} maxLength={20} placeholder="4u, 1 dag of geen" />
        <Field label="Tarief en opmerkingen" value={d.note} onChangeText={set('note')} multiline maxLength={400} placeholder="4 euro per uur, max. 40 euro per 24 uur. Alleen voor bezoekers van …" />
        <Field label="Openingstijden" value={d.hours} onChangeText={set('hours')} maxLength={80} placeholder="9.00 – 21.00" />
        <Field label="Telefoon" value={d.phone} onChangeText={set('phone')} maxLength={30} keyboardType="phone-pad" placeholder="020 123 45 67" />

        <View style={{ gap: 8 }}>
          <Text style={T.label}>Voorzieningen</Text>
          <View style={st.wrap}>
            {Object.keys(SVC).map((k) => (
              <Chip
                key={k}
                label={SVC[k][0]}
                icon={SVC[k][1]}
                on={d.svc.includes(k)}
                onPress={() => setD((x) => ({ ...x, svc: x.svc.includes(k) ? x.svc.filter((y) => y !== k) : [...x.svc, k] }))}
              />
            ))}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <Text style={T.label}>Foto’s (max. 4)</Text>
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
              <Pressable style={[st.ph, st.phAdd]} onPress={addPhoto} accessibilityRole="button" accessibilityLabel="Foto toevoegen">
                {uploading ? <ActivityIndicator color={C.muted} /> : <Icon name="camera-outline" size={22} />}
              </Pressable>
            )}
          </View>
        </View>

        {!isMod && <Field label="Toelichting voor de moderator" value={modNote} onChangeText={setModNote} multiline maxLength={500} placeholder="Ingang via de achterkant, ’s nachts afgesloten …" />}

        <ErrorText text={err} />
        <Button title={isMod ? 'Opslaan, direct live' : 'Insturen ter controle'} onPress={submit} busy={busy} />
        {isMod && !isNew && <Button title="Parking verwijderen" kind="danger" onPress={remove} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  mapBox: { height: 220, borderRadius: R.card, overflow: 'hidden', backgroundColor: C.raised },
  pin: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ph: { width: 80, height: 80, borderRadius: R.control, backgroundColor: C.raised },
  phAdd: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, borderStyle: 'dashed' },
  phX: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(20,22,31,0.7)', alignItems: 'center', justifyContent: 'center' },
});
