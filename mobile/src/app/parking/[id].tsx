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
import { C, F, R, T } from '../../lib/theme';

export default function ParkingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { byId, closureOf, closureDoc, reviewsOf, ratingOf } = useParkings();
  const { nameOf, uid, isMod } = useAuth();
  const [closeForm, setCloseForm] = useState(false);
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

  const fav = { id: 'p' + p.id, pid: p.id, name: p.name, sub: [p.city, COUNTRIES_NL[p.country || ''] || p.country].filter(Boolean).join(', '), lat: p.lat, lon: p.lon };
  const isFav = hasFav(fav);
  const stats = [p.spots ? ['Plekken', String(p.spots)] : null, p.price ? ['Tarief', p.price] : null, p.hours ? ['Open', p.hours] : null].filter(Boolean) as [string, string][];
  const share = () => Share.share({ message: `${p.name}${p.city ? ', ' + p.city : ''}\nhttps://maps.apple.com/?ll=${p.lat},${p.lon}&q=${encodeURIComponent(p.name)}` });

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardDismissMode="interactive" contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        {/* kop: foto van een collega, anders de luchtfoto */}
        <View style={st.hero}>
          {photos.length ? (
            <Pressable onPress={() => lightbox(photos, 0)} style={StyleSheet.absoluteFill} accessibilityRole="imagebutton" accessibilityLabel={`Foto van ${p.name}`}>
              <Image source={{ uri: photos[0] }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
            </Pressable>
          ) : (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <MapView
                style={StyleSheet.absoluteFill}
                mapType="satellite"
                initialRegion={{ latitude: p.lat, longitude: p.lon, latitudeDelta: 0.0025, longitudeDelta: 0.0025 }}
                scrollEnabled={false}
                zoomEnabled={false}
                rotateEnabled={false}
                pitchEnabled={false}
                toolbarEnabled={false}
              />
            </View>
          )}
          <View style={st.heroBar}>
            <HeroBtn icon={isFav ? 'star' : 'star-outline'} label={isFav ? 'Uit favorieten halen' : 'Bewaar als favoriet'} color={isFav ? C.star : C.white} onPress={() => toggleFav(fav)} />
            <HeroBtn icon="share-outline" label="Deel" onPress={share} />
            <View style={{ flex: 1 }} />
            <HeroBtn icon="close" label="Sluiten" onPress={() => router.back()} />
          </View>
          <View style={st.heroTag}>
            <Text style={st.heroTagT}>{photos.length ? (photos.length > 1 ? `${photos.length} foto's` : 'Foto') : 'Luchtfoto'}</Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 16, gap: 4 }}>
          <Text style={st.name}>{p.name}</Text>
          <Text style={T.small}>{kindOf(p)}{p.city ? ' · ' + p.city : ''}</Text>
          {rating.n > 0 && (
            <View style={[st.row, { marginTop: 4 }]}>
              <Stars value={rating.avg} size={15} />
              <Text style={T.smallM}>{rating.avg.toFixed(1).replace('.', ',')}</Text>
              <Text style={T.meta}>{plural(rating.n, 'beoordeling', 'beoordelingen')}</Text>
            </View>
          )}
        </View>

        {closure && (
          <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
            <ClosureBox pid={p.id} closure={{ ...closureDoc(p.id), ...closure }} />
          </View>
        )}

        <View style={st.acts}>
          <Act icon="navigate" label="Busroute" primary onPress={() => router.push({ pathname: '/route', params: { lat: String(p.lat), lon: String(p.lon), name: p.name } })} />
          <Act icon="walk-outline" label="Street View" onPress={streetView} />
          <Act icon="map-outline" label="Kaart" onPress={showOnMap} />
          <Act icon="chatbubble-outline" label="Vraag" onPress={() => router.push({ pathname: '/post/new', params: { place: p.id, cat: 'parkeren' } })} />
        </View>

        {stats.length > 0 && (
          <View style={[st.group, st.stats]}>
            {stats.map(([k, v], i) => (
              <View key={k} style={[st.stat, i > 0 && st.statSep]}>
                <Text style={st.statK}>{k}</Text>
                <Text style={st.statV} numberOfLines={2}>{v}</Text>
              </View>
            ))}
          </View>
        )}

        {photos.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ marginTop: 12 }}>
            {photos.slice(1).map((u, i) => (
              <Pressable key={u} onPress={() => lightbox(photos, i + 1)} accessibilityRole="imagebutton">
                <Image source={{ uri: u }} style={st.photoSm} contentFit="cover" accessibilityLabel={`Foto ${i + 2} van ${p.name}`} />
              </Pressable>
            ))}
          </ScrollView>
        )}

        <Head text="Informatie" />
        <View style={st.group}>
          {!!addr && (
            <Pressable onPress={navigate} style={({ pressed }) => [st.cellWrap, pressed && st.pressed]} accessibilityRole="button" accessibilityHint="Navigeer hierheen">
              <View style={st.cell}>
                <Text style={[T.body, { width: 92, color: C.ink2 }]}>Adres</Text>
                <Text style={[T.body, { flex: 1, textAlign: 'right' }]} selectable>{[street || p.address || p.name, [place, country].filter(Boolean).join(', ')].filter(Boolean).join('\n')}</Text>
              </View>
            </Pressable>
          )}
          {!!p.maxh && <Cell k="Max. duur" v={p.maxh} />}
          <Cell
            k="Voorzieningen"
            v={svcKeys.some((k) => have.has(k)) ? svcKeys.filter((k) => have.has(k)).map((k) => SVC[k][0]).join(', ') : 'Nog niet bekend'}
            last={!p.note}
          />
          {!!p.note && (
            <View style={st.cellWrap}>
              <Text style={[T.body, { color: C.ink2, paddingVertical: 12, paddingRight: 16 }]}>{p.note}</Text>
            </View>
          )}
        </View>

        <NearToilet lat={p.lat} lon={p.lon} />

        <View style={{ paddingHorizontal: 16, marginTop: 24 }}>
          <AdSlot slot="parking" />
        </View>

        <Head text="Beoordelingen" />
        <View style={st.group}>
          <View style={{ padding: 12 }}>
            <ReviewForm parkingId={p.id} />
          </View>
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
                <Pressable hitSlop={12} accessibilityLabel="Meer opties" onPress={() => menu({ author: r.author, excerpt: r.text || '', reviewId: r.id, postTitle: 'Review: ' + p.name })}>
                  <Icon name="ellipsis-horizontal" />
                </Pressable>
              </View>
              {!!r.tags?.length && <Text style={T.small}>{r.tags.join(' · ')}</Text>}
              {!!r.text && <Text style={T.body}>{r.text}</Text>}
            </View>
          ))}
        </View>

        <Head text="Klopt er iets niet?" />
        {closeForm ? (
          <View style={[st.group, { padding: 12 }]}>
            <ClosureForm pid={p.id} name={p.name} onDone={() => setCloseForm(false)} />
          </View>
        ) : (
          <View style={st.group}>
            <LinkCell
              text={isMod ? 'Parking bewerken' : 'Wijziging of foto doorgeven'}
              last={!!closure}
              onPress={() => (uid ? router.push({ pathname: '/parking/edit', params: { id: p.id } }) : router.push('/login'))}
            />
            {!closure && <LinkCell text="Meld dat deze plek gesloten is" danger last onPress={() => (uid ? setCloseForm(true) : router.push('/login'))} />}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function HeroBtn({ icon, label, onPress, color = C.white }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.heroBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      <Icon name={icon} size={19} color={color} />
    </Pressable>
  );
}

function Head({ text }: { text: string }) {
  return <Text style={st.head}>{text}</Text>;
}

function Cell({ k, v, last }: { k: string; v: string; last?: boolean }) {
  return (
    <View style={st.cellWrap}>
      <View style={[st.cell, !last && st.sep]}>
        <Text style={[T.body, { width: 120, color: C.ink2 }]}>{k}</Text>
        <Text style={[T.body, { flex: 1, textAlign: 'right' }]}>{v}</Text>
      </View>
    </View>
  );
}

function LinkCell({ text, onPress, danger, last }: { text: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.cellWrap, pressed && st.pressed]} accessibilityRole="button">
      <View style={[st.cell, !last && st.sep]}>
        <Text style={[T.body, { flex: 1, color: danger ? C.danger : C.accent }]}>{text}</Text>
      </View>
    </Pressable>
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
      <Icon name={icon} size={20} color={primary ? C.white : C.accent} />
      <Text style={[st.actT, { color: primary ? C.white : C.accent }]}>{label}</Text>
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
    <>
      <Head text="Toilet in de buurt" />
      <Pressable onPress={() => Linking.openURL(walkUrl(t)).catch(() => {})} style={({ pressed }) => [st.group, st.toilet, pressed && st.pressed]} accessibilityRole="button" accessibilityHint="Looproute in Apple Kaarten">
        <View style={st.sq}>
          <Icon name="male-female" size={17} color={C.white} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={T.bodyM}>
            {t.name || 'Openbaar toilet'} · {t.distance_m} m
          </Text>
          <Text style={T.small}>{meta}</Text>
        </View>
        <Icon name="walk-outline" size={18} color={C.accent} />
      </Pressable>
    </>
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
  hero: { height: 300, backgroundColor: '#C9CFC4' },
  heroBar: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', gap: 10 },
  heroBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  heroTag: { position: 'absolute', right: 12, bottom: 12, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  heroTagT: { ...F.m, fontSize: 12, color: C.white },
  name: { ...F.b, fontSize: 28, lineHeight: 34, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  closed: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: R.card, backgroundColor: C.dangerSoft },
  acts: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 16 },
  act: { flex: 1, height: 58, backgroundColor: C.card, borderRadius: 12, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', gap: 3 },
  actT: { ...F.sb, fontSize: 13 },
  group: { marginHorizontal: 16, backgroundColor: C.card, borderRadius: 12, borderCurve: 'continuous', overflow: 'hidden' },
  stats: { flexDirection: 'row', marginTop: 12, paddingVertical: 12 },
  stat: { flex: 1, paddingHorizontal: 14, gap: 2 },
  statSep: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: C.line },
  statK: { ...F.m, fontSize: 12, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.2 },
  statV: { ...F.sb, fontSize: 17, color: C.ink },
  head: { ...F.r, fontSize: 13, color: C.muted, paddingHorizontal: 32, paddingTop: 26, paddingBottom: 7 },
  cellWrap: { paddingLeft: 16 },
  cell: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingRight: 16 },
  sep: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  pressed: { backgroundColor: '#E5E5EA' },
  toilet: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingLeft: 16 },
  sq: { width: 29, height: 29, borderRadius: 7, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' },
  photoSm: { width: 200, height: 130, borderRadius: 12, backgroundColor: C.raised },
  review: { gap: 8, padding: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rform: { gap: 12 },
  tagBtn: { height: 36, paddingHorizontal: 12, borderRadius: R.control, backgroundColor: C.raised, justifyContent: 'center' },
});
