// Parking-detail: kop met P-bord, acties, voorzieningen, praktische info en beoordelingen.
import { Image } from 'expo-image';
import { useLightbox } from '../../components/Lightbox';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Chip, ErrorText, Field, Icon, PSign, Stars, Tag, type IconName } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { setDoc } from '../../lib/db';
import { approveClosure, rejectClosure, reopenClosure, saveClosure, saveParkingDoc } from '../../lib/modActions';
import { ago, CLOSE_REASONS, COUNTRIES_NL, isStop, kindOf, plural, REVIEW_TAGS, SVC, SVC_KEYS_ORDER, type Closure } from '../../lib/domain';
import { useBlocks, useContentMenu } from '../../lib/moderation';
import { openNavigation } from '../../lib/nav';
import { toggleFav, useFavs } from '../../lib/favorites';
import { accessText, nearestToilet, openText, walkUrl, type Toilet } from '../../lib/toilets';
import { useParkings } from '../../lib/parkings';
import { useSettings } from '../../lib/settings';
import { AdSlot } from '../../components/Ad';
import { C, R, T } from '../../lib/theme';

export default function ParkingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { byId, closureOf, closureDoc, reviewsOf, ratingOf } = useParkings();
  const { nameOf, uid, isMod } = useAuth();
  const [closeForm, setCloseForm] = useState(false);
  const [sat, setSat] = useState(true);
  const { blocked } = useBlocks();
  useSettings(); // tekent opnieuw als beheerders voorzieningen aanpassen
  const menu = useContentMenu();
  const lightbox = useLightbox();
  const { has: hasFav } = useFavs();
  const p = byId(String(id));

  if (!p) {
    return (
      <View style={{ flex: 1, padding: 24, paddingTop: 48, gap: 16 }}>
        <Text style={T.h2}>Parking niet gevonden</Text>
        <Text style={T.small}>Misschien is deze parking verwijderd</Text>
        <Button title="Sluiten" kind="soft" onPress={() => router.back()} />
      </View>
    );
  }

  const closure = closureOf(p);
  const rating = ratingOf(p.id);
  const reviews = reviewsOf(p.id).filter((r) => !blocked.has(r.author));
  const street = p.address && p.address.trim() !== p.name.trim() ? p.address.trim() : '';
  const place = [p.postcode, p.city].filter(Boolean).join('  ');
  const country = p.country && p.country !== 'NL' ? COUNTRIES_NL[p.country] || p.country : '';
  const addr = [street || p.address, place, country].filter(Boolean).join(', ');
  const photos = (p.photos || []).filter((x) => /^https?:/.test(x));
  const svcKeys = SVC_KEYS_ORDER(p.svc);
  const have = new Set(p.svc || []);

  // Street View in één tik: eerst de Google Maps-app, anders de website.
  function streetView() {
    const { lat, lon } = p!;
    const web = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`;
    Linking.openURL(`comgooglemaps://?center=${lat},${lon}&mapmode=streetview`)
      .catch(() => Linking.openURL(web))
      .catch(() => Alert.alert('Street View openen lukte niet'));
  }

  const navigate = () => openNavigation(p!.lat, p!.lon);
  // Naar de grote kaart, met deze parking geselecteerd.
  const showOnMap = () => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate({ pathname: '/kaart', params: { p: p!.id } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.card }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={st.grab} />
      <ScrollView keyboardDismissMode="interactive" contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: insets.bottom + 40, gap: 24 }} keyboardShouldPersistTaps="handled">
        {/* kop */}
        <View style={{ gap: 16 }}>
          <View style={st.head}>
            <PSign size={52} stop={isStop(p)} closed={!!closure} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={T.h2}>{p.name}</Text>
              <Text style={T.small}>{kindOf(p)}{p.city ? ' · ' + p.city : ''}</Text>
            </View>
            {(() => {
              const f = { id: 'p' + p.id, pid: p.id, name: p.name, sub: [p.city, COUNTRIES_NL[p.country || ''] || p.country].filter(Boolean).join(', '), lat: p.lat, lon: p.lon };
              const on = hasFav(f);
              return (
                <Pressable
                  style={st.close}
                  onPress={() => toggleFav(f)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={on ? 'Uit favorieten halen' : 'Bewaar als favoriet'}
                  hitSlop={8}
                >
                  <Icon name={on ? 'star' : 'star-outline'} color={on ? C.star : C.ink} />
                </Pressable>
              );
            })()}
            <Pressable style={st.close} onPress={() => router.back()} accessibilityLabel="Sluiten" accessibilityRole="button" hitSlop={8}>
              <Icon name="close" color={C.ink} />
            </Pressable>
          </View>

          {rating.n > 0 && (
            <View style={st.row}>
              <Stars value={rating.avg} size={16} />
              <Text style={T.smallM}>{rating.avg.toFixed(1).replace('.', ',')}</Text>
              <Text style={T.meta}>{plural(rating.n, 'beoordeling', 'beoordelingen')}</Text>
            </View>
          )}

          {closure && <ClosureBox pid={p.id} closure={{ ...closureDoc(p.id), ...closure }} />}

          <View style={st.acts}>
            <Act icon="navigate" label="Busroute" primary onPress={() => router.push({ pathname: '/route', params: { lat: String(p.lat), lon: String(p.lon), name: p.name } })} />
            <Act icon="walk-outline" label="Street View" onPress={streetView} />
            <Act
              icon="share-outline"
              label="Deel"
              onPress={() => Share.share({ message: `${p.name}${p.city ? ', ' + p.city : ''}\nhttps://maps.apple.com/?ll=${p.lat},${p.lon}&q=${encodeURIComponent(p.name)}` })}
            />
            <Act icon="chatbubble-outline" label="Stel vraag" onPress={() => router.push({ pathname: '/post/new', params: { place: p.id, cat: 'parkeren' } })} />
          </View>
        </View>

        <View style={st.mini}>
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <MapView
              style={StyleSheet.absoluteFill}
              mapType={sat ? 'hybrid' : 'standard'}
              initialRegion={{ latitude: p.lat, longitude: p.lon, latitudeDelta: 0.0035, longitudeDelta: 0.0035 }}
              scrollEnabled={false}
              zoomEnabled={false}
              rotateEnabled={false}
              pitchEnabled={false}
              toolbarEnabled={false}
              showsPointsOfInterests={false}
            >
              <Marker coordinate={{ latitude: p.lat, longitude: p.lon }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                <PSign size={32} stop={isStop(p)} closed={!!closure} />
              </Marker>
            </MapView>
          </View>
          <Pressable onPress={() => setSat(!sat)} style={({ pressed }) => [st.miniTag, { left: 8, right: undefined }, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={sat ? 'Toon als kaart' : 'Toon luchtfoto'}>
            <Icon name={sat ? 'map-outline' : 'image-outline'} size={15} color={C.ink} />
            <Text style={T.smallM}>{sat ? 'Kaart' : 'Luchtfoto'}</Text>
          </Pressable>
          <Pressable onPress={showOnMap} style={({ pressed }) => [st.miniTag, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel="Toon op de grote kaart">
            <Icon name="expand-outline" size={15} color={C.ink} />
            <Text style={T.smallM}>Op de kaart</Text>
          </Pressable>
        </View>

        {photos.length === 1 && (
          <Pressable onPress={() => lightbox(photos, 0)} accessibilityRole="imagebutton">
            <Image source={{ uri: photos[0] }} style={st.photo} contentFit="cover" accessibilityLabel={`Foto van ${p.name}`} />
          </Pressable>
        )}
        {photos.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }}>
            <View style={{ width: 12 }} />
            {photos.map((u, i) => (
              <Pressable key={u} onPress={() => lightbox(photos, i)} accessibilityRole="imagebutton">
                <Image source={{ uri: u }} style={st.photoSm} contentFit="cover" accessibilityLabel={`Foto ${i + 1} van ${p.name}`} />
              </Pressable>
            ))}
            <View style={{ width: 12 }} />
          </ScrollView>
        )}

        {/* voorzieningen */}
        <Section title="Voorzieningen">
          {svcKeys.some((k) => have.has(k)) ? (
            <View style={st.svcs}>
              {svcKeys
                .filter((k) => have.has(k))
                .map((k) => (
                  <View key={k} style={st.svc}>
                    <Icon name={SVC[k][1]} size={16} color={C.accentText} />
                    <Text style={T.smallM}>{SVC[k][0]}</Text>
                  </View>
                ))}
            </View>
          ) : (
            <Text style={T.small}>Nog geen voorzieningen bekend. Weet jij wat hier is? Geef het hieronder door.</Text>
          )}
        </Section>

        {/* praktisch */}
        {(addr || p.price || p.hours || p.spots || p.maxh || p.note) && (
          <Section title="Praktisch">
            {!!addr && (
              <Pressable onPress={navigate} style={({ pressed }) => [st.addr, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityHint="Navigeer hierheen">
                <View style={st.addrIc}>
                  <Icon name="location" size={18} color={C.accentText} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={T.bodyM} selectable>{street || p.address || p.name}</Text>
                  {!!(place || country) && <Text style={T.small} selectable>{[place, country].filter(Boolean).join(', ')}</Text>}
                </View>
                <Icon name="navigate-outline" size={18} color={C.accentText} />
              </Pressable>
            )}
            <View style={st.facts}>
              {!!p.price && <Fact icon="cash-outline" label="Tarief" value={p.price} />}
              {!!p.hours && <Fact icon="time-outline" label="Open" value={p.hours} />}
              {!!p.spots && <Fact icon="grid-outline" label="Plekken" value={String(p.spots)} />}
              {!!p.maxh && <Fact icon="hourglass-outline" label="Max. duur" value={p.maxh} />}
            </View>
            {!!p.note && <Text style={[T.body, { color: C.ink2 }]}>{p.note}</Text>}
          </Section>
        )}

        <NearToilet lat={p.lat} lon={p.lon} />

        <AdSlot slot="parking" />

        {/* bijdragen */}
        <Section title="Klopt er iets niet?">
          {closeForm ? (
            <ClosureForm pid={p.id} name={p.name} onDone={() => setCloseForm(false)} />
          ) : (
            <View style={{ gap: 8 }}>
              <Button
                kind="soft"
                icon="create-outline"
                title={isMod ? 'Parking bewerken' : 'Wijziging of foto doorgeven'}
                onPress={() => (uid ? router.push({ pathname: '/parking/edit', params: { id: p.id } }) : router.push('/login'))}
              />
              {!closure && (
                <Button kind="soft" icon="remove-circle-outline" title="Meld dat deze plek gesloten is" onPress={() => (uid ? setCloseForm(true) : router.push('/login'))} />
              )}
            </View>
          )}
        </Section>

        {/* beoordelingen */}
        <Section title="Beoordelingen">
          <ReviewForm parkingId={p.id} />
          {reviews.map((r) => (
            <View key={r.id} style={st.review}>
              <View style={st.row}>
                <Avatar id={r.author} size={32} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={T.smallM}>{nameOf(r.author)}</Text>
                  <View style={st.row}>
                    <Stars value={r.stars} size={12} />
                    <Text style={T.meta}>{ago(r.createdAt)}</Text>
                  </View>
                </View>
                <Pressable
                  hitSlop={12}
                  accessibilityLabel="Meer opties"
                  onPress={() => menu({ author: r.author, excerpt: r.text || '', reviewId: r.id, postTitle: 'Review: ' + p.name })}
                >
                  <Icon name="ellipsis-horizontal" />
                </Pressable>
              </View>
              {!!r.tags?.length && (
                <View style={st.wrap}>
                  {r.tags.map((t) => (
                    <Tag key={t} text={t} />
                  ))}
                </View>
              )}
              {!!r.text && <Text style={T.body}>{r.text}</Text>}
            </View>
          ))}
        </Section>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ClosureBox({ pid, closure: c }: { pid: string; closure: Closure }) {
  const { uid, isMod, nameOf } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const perm = c.type === 'perm';
  const when = c.until ? ' · t/m ' + new Date(c.until).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }) : '';
  async function run(k: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(k);
    try {
      await fn();
      if (done) Alert.alert(done);
    } catch {
      Alert.alert('Opslaan lukte niet', 'Controleer je verbinding.');
    } finally {
      setBusy(null);
    }
  }
  return (
    <View style={st.closed}>
      <Icon name={perm ? 'close-circle' : 'construct-outline'} size={20} color={C.danger} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[T.bodyM, { color: C.danger }]}>{perm ? (c.approved ? 'Permanent gesloten' : 'Gemeld als permanent gesloten') : 'Tijdelijk gesloten'}</Text>
        {!!(c.reason || c.note || when) && <Text style={T.small}>{[c.reason, c.note].filter(Boolean).join(' – ') + when}</Text>}
        {perm && !c.approved && <Text style={T.meta}>Een beheerder controleert deze melding</Text>}
        {!!c.by && <Text style={T.meta}>Gemeld door {nameOf(c.by)}{c.at ? ', ' + ago(c.at) : ''}</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          {!!uid && !(perm && c.approved) && (
            <Button small kind="soft" title="Weer open" busy={busy === 'o'} onPress={() => run('o', () => reopenClosure(uid, pid), 'Bedankt, de plek staat weer als open')} />
          )}
          {isMod && perm && !c.approved && <Button small title="Bevestigen" busy={busy === 'a'} onPress={() => run('a', () => approveClosure(pid, c))} />}
          {isMod && perm && c.approved && (
            <Button
              small
              kind="soft"
              title="Heropenen"
              busy={busy === 'h'}
              onPress={() => run('h', async () => {
                await saveParkingDoc(pid, { closed: false });
                await rejectClosure(pid).catch(() => {});
              })}
            />
          )}
          {isMod && !(perm && c.approved) && <Button small kind="ghost" title="Melding verwijderen" busy={busy === 'd'} onPress={() => run('d', () => rejectClosure(pid))} />}
        </View>
      </View>
    </View>
  );
}

function ClosureForm({ pid, name, onDone }: { pid: string; name: string; onDone: () => void }) {
  const { uid, isMod, isBanned } = useAuth();
  const [type, setType] = useState<'temp' | 'perm'>('temp');
  const [reason, setReason] = useState('');
  const [until, setUntil] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const reasons = CLOSE_REASONS.filter((r) => type === 'temp' || !['Evenement', 'Vol / niet bereikbaar'].includes(r));

  async function send() {
    if (isBanned) return setMsg('Je account is geblokkeerd');
    if (!reason) return setMsg('Kies een reden');
    let u = '';
    if (type === 'temp' && until.trim()) {
      const m = until.trim().match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?$/);
      if (!m) return setMsg('Schrijf de datum als dd-mm, bijvoorbeeld 24-12');
      const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : new Date().getFullYear();
      u = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    setBusy(true);
    const data: any = { parking: pid, parkingName: name, type, reason, note: note.trim(), until: u, by: uid, at: Date.now(), state: 'closed' };
    if (isMod && type === 'perm') data.approved = true;
    try {
      await saveClosure(pid, data);
      if (data.approved) await approveClosure(pid, data);
      Alert.alert('Bedankt', type === 'temp' ? 'Andere chauffeurs zien nu dat deze plek tijdelijk dicht is.' : 'Een beheerder controleert je melding.');
      onDone();
    } catch {
      setMsg('Melden lukte niet. Controleer je verbinding.');
      setBusy(false);
    }
  }

  return (
    <View style={st.rform}>
      <Text style={T.smallM}>Is deze plek gesloten?</Text>
      <View style={st.wrap}>
        <Chip label="Tijdelijk" icon="construct-outline" on={type === 'temp'} onPress={() => setType('temp')} />
        <Chip label="Permanent" icon="close-circle-outline" on={type === 'perm'} onPress={() => setType('perm')} />
      </View>
      <Text style={T.label}>Waarom?</Text>
      <View style={st.wrap}>
        {reasons.map((r) => (
          <Chip key={r} label={r} on={reason === r} onPress={() => setReason(r)} />
        ))}
      </View>
      {type === 'temp' && <Field label="Gesloten tot en met (als je het weet)" value={until} onChangeText={setUntil} placeholder="dd-mm" keyboardType="numbers-and-punctuation" maxLength={10} />}
      <Field label="Toelichting (optioneel)" value={note} onChangeText={setNote} maxLength={120} placeholder="Weg opgebroken, omleiding via de Kade" />
      <ErrorText text={msg} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Annuleer" kind="soft" onPress={onDone} style={{ flex: 1 }} />
        <Button title="Melden" onPress={send} busy={busy} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Text style={T.h3}>{title}</Text>
      {children}
    </View>
  );
}

function Act({ icon, label, onPress, primary, disabled }: { icon: IconName; label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [st.act, primary && { backgroundColor: C.accent }, disabled && { opacity: 0.4 }, pressed && { opacity: 0.8 }]}
    >
      <Icon name={icon} size={20} color={primary ? C.white : C.accentText} />
      <Text style={[T.label, { color: primary ? C.white : C.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** Dichtstbijzijnde openbare toilet (wcway, OpenStreetMap), alleen als die binnen een kilometer ligt. */
function NearToilet({ lat, lon }: { lat: number; lon: number }) {
  const [t, setT] = useState<Toilet | null>(null);
  useEffect(() => {
    let live = true;
    nearestToilet(lat, lon)
      .then((x) => live && setT(x && (x.distance_m ?? 0) <= 1000 ? x : null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [lat, lon]);
  if (!t) return null;
  const meta = [accessText(t), openText(t), t.wheelchair === 'yes' ? 'Rolstoeltoegankelijk' : ''].filter(Boolean).join(' · ');
  return (
    <Section title="Toilet in de buurt">
      <Pressable onPress={() => Linking.openURL(walkUrl(t)).catch(() => {})} style={({ pressed }) => [st.addr, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityHint="Looproute in Apple Kaarten">
        <View style={st.addrIc}>
          <Icon name="male-female" size={18} color={C.accentText} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={T.bodyM}>
            {t.name || 'Openbaar toilet'} · {t.distance_m} m
          </Text>
          <Text style={T.small}>{meta}</Text>
        </View>
        <Icon name="walk-outline" size={18} color={C.accentText} />
      </Pressable>
    </Section>
  );
}

function Fact({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      <Icon name={icon} size={18} />
      <Text style={[T.small, { width: 72 }]}>{label}</Text>
      <Text style={[T.small, { flex: 1, color: C.ink }]}>{value}</Text>
    </View>
  );
}

function ReviewForm({ parkingId }: { parkingId: string }) {
  const { uid, isBanned } = useAuth();
  const { reviewsOf } = useParkings();
  const mine = uid ? reviewsOf(parkingId).find((r) => r.author === uid) : undefined;
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setStars(mine?.stars || 0);
    setTags(mine?.tags || []);
    setText(mine?.text || '');
  }, [mine?.id]);

  if (isBanned) return <Text style={T.small}>Je account is geblokkeerd</Text>;

  if (!open)
    return (
      <Button
        title={mine ? 'Jouw beoordeling aanpassen' : 'Schrijf een beoordeling'}
        kind="soft"
        icon="star-outline"
        onPress={() => (uid ? setOpen(true) : router.push('/login'))}
      />
    );

  async function save() {
    if (!stars) return setMsg('Kies eerst 1 tot 5 sterren');
    setBusy(true);
    setMsg(null);
    const id = (parkingId + '_' + uid).replace(/[^A-Za-z0-9_\-.~:@+]/g, '-');
    try {
      await setDoc('reviews/' + id, { parking: parkingId, author: uid, stars, tags, text: text.trim(), createdAt: Date.now() });
      setOpen(false);
      Alert.alert('Bedankt voor je beoordeling');
    } catch {
      setMsg('Opslaan lukte niet. Controleer je verbinding.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={st.rform}>
      <Text style={T.smallM}>Hoe was deze parking?</Text>
      <View style={{ flexDirection: 'row', gap: 4 }} accessibilityRole="radiogroup">
        {[1, 2, 3, 4, 5].map((i) => (
          <Pressable
            key={i}
            onPress={() => setStars(i)}
            accessibilityRole="radio"
            accessibilityState={{ checked: stars === i }}
            accessibilityLabel={plural(i, 'ster', 'sterren')}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={i <= stars ? 'star' : 'star-outline'} size={32} color={i <= stars ? C.star : C.muted} />
          </Pressable>
        ))}
      </View>
      <View style={st.wrap}>
        {REVIEW_TAGS.map((t) => {
          const on = tags.includes(t);
          return (
            <Pressable
              key={t}
              onPress={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={[st.tagBtn, on && { backgroundColor: C.ink }]}
            >
              <Text style={[T.smallM, { color: on ? C.white : C.ink }]}>{t}</Text>
            </Pressable>
          );
        })}
      </View>
      <Field value={text} onChangeText={setText} multiline maxLength={600} placeholder="Tips voor collega’s: inrijden, drukte, voorzieningen" />
      <ErrorText text={msg} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Annuleer" kind="soft" onPress={() => setOpen(false)} style={{ flex: 1 }} />
        <Button title={mine ? 'Bijwerken' : 'Plaatsen'} onPress={save} busy={busy} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  grab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: C.line, marginTop: 8 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
  closed: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: R.control, backgroundColor: C.dangerSoft },
  acts: { flexDirection: 'row', gap: 8 },
  mini: { height: 200, borderRadius: R.card, overflow: 'hidden', backgroundColor: C.raised },
  miniTag: { position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.94)' },
  act: { flex: 1, height: 64, backgroundColor: C.raised, borderRadius: R.control, alignItems: 'center', justifyContent: 'center', gap: 4 },
  photo: { width: '100%', height: 184, borderRadius: R.card, backgroundColor: C.raised },
  photoSm: { width: 240, height: 160, borderRadius: R.card, backgroundColor: C.raised },
  svcs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  svc: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: C.accentSoft },
  addr: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: R.card, backgroundColor: C.bg },
  addrIc: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  svcIc: { width: 28, height: 28, borderRadius: R.tag, alignItems: 'center', justifyContent: 'center' },
  facts: { gap: 12 },
  review: { gap: 8, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rform: { gap: 12, padding: 16, borderRadius: R.card, backgroundColor: C.bg },
  tagBtn: { height: 36, paddingHorizontal: 12, borderRadius: R.control, backgroundColor: C.card, justifyContent: 'center' },
});
