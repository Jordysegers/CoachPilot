// Parking-detail: info, voorzieningen, navigeren, beoordelingen.
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Card, ErrorText, Field, Icon, s, Stars, type IconName } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { setDoc } from '../../lib/db';
import { ago, COUNTRIES_NL, isStop, kindOf, REVIEW_TAGS, SVC, SVC_KEYS_ORDER } from '../../lib/domain';
import { useParkings } from '../../lib/parkings';
import { C } from '../../lib/theme';

export default function ParkingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { byId, closureOf, reviewsOf, ratingOf } = useParkings();
  const p = byId(String(id));

  if (!p) {
    return (
      <View style={{ flex: 1, padding: 24, paddingTop: insets.top + 24, gap: 16 }}>
        <Text style={s.h2}>Parking niet gevonden</Text>
        <Button title="Sluiten" kind="soft" onPress={() => router.back()} />
      </View>
    );
  }

  const closure = closureOf(p);
  const rating = ratingOf(p.id);
  const reviews = reviewsOf(p.id);
  const addr = [p.address, [p.postcode, p.city].filter(Boolean).join(' '), COUNTRIES_NL[p.country || ''] || p.country]
    .filter(Boolean)
    .join(', ');
  const photo = (p.photos || []).find((x) => /^https?:/.test(x));

  function navigate() {
    const apple = `http://maps.apple.com/?daddr=${p!.lat},${p!.lon}&dirflg=d`;
    const google = `comgooglemaps://?daddr=${p!.lat},${p!.lon}&directionsmode=driving`;
    const waze = `waze://?ll=${p!.lat},${p!.lon}&navigate=yes`;
    if (Platform.OS !== 'ios') return Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p!.lat},${p!.lon}`);
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['Apple Kaarten', 'Google Maps', 'Waze', 'Annuleer'], cancelButtonIndex: 3, title: 'Navigeer naar ' + p!.name },
      async (i) => {
        const url = [apple, google, waze][i];
        if (!url) return;
        if (i > 0 && !(await Linking.canOpenURL(url))) return Alert.alert('Niet geïnstalleerd', 'Deze app staat niet op je telefoon.');
        Linking.openURL(url);
      },
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.card }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <View style={st.head}>
          <View style={st.logo}>
            <Icon name={isStop(p) ? 'bus' : 'car'} size={26} color="#fff" />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={st.title}>{p.name}</Text>
            <View style={s.row}>
              <Text style={st.tag}>{kindOf(p)}</Text>
              {rating.n > 0 && (
                <View style={s.row}>
                  <Stars value={rating.avg} size={13} />
                  <Text style={s.muted}>{rating.avg.toFixed(1)} ({rating.n})</Text>
                </View>
              )}
            </View>
            {!!addr && <Text style={s.muted}>{addr}</Text>}
          </View>
          <Pressable style={st.close} onPress={() => router.back()} accessibilityLabel="Sluiten">
            <Icon name="close" />
          </Pressable>
        </View>

        {closure && (
          <View style={st.closed}>
            <Text style={{ fontWeight: '800', color: '#991B1B' }}>{closure.type === 'perm' ? '⛔ Gesloten' : '🚧 Tijdelijk gesloten'}</Text>
            {!!closure.reason && <Text style={{ color: '#7F1D1D' }}>{closure.reason}</Text>}
            {!!closure.until && <Text style={{ color: '#7F1D1D' }}>Tot en met {closure.until}</Text>}
          </View>
        )}

        <View style={st.acts}>
          <Act icon="navigate" label="Navigeer" primary onPress={navigate} />
          <Act
            icon="call-outline"
            label="Bel"
            disabled={!p.phone}
            onPress={() => p.phone && Linking.openURL('tel:' + p.phone.replace(/[^+\d]/g, ''))}
          />
          <Act
            icon="share-outline"
            label="Deel"
            onPress={() => Share.share({ message: `${p.name}${p.city ? ' – ' + p.city : ''}\nhttps://maps.apple.com/?ll=${p.lat},${p.lon}&q=${encodeURIComponent(p.name)}` })}
          />
          <Act
            icon="chatbubble-ellipses-outline"
            label="Vraag"
            onPress={() => router.push({ pathname: '/post/new', params: { place: p.id, cat: 'parkeren' } })}
          />
        </View>

        {photo && <Image source={{ uri: photo }} style={st.photo} contentFit="cover" />}

        {(p.price || p.hours || p.spots || p.maxh || p.note) && (
          <View style={st.facts}>
            {!!p.price && <Fact label="Tarief" value={p.price} />}
            {!!p.hours && <Fact label="Openingstijden" value={p.hours} />}
            {!!p.spots && <Fact label="Plekken" value={String(p.spots)} />}
            {!!p.maxh && <Fact label="Max. duur" value={p.maxh} />}
            {!!p.note && <Text style={{ color: C.ink, lineHeight: 20 }}>{p.note}</Text>}
          </View>
        )}

        <Text style={s.h3}>Voorzieningen</Text>
        <View style={st.svcs}>
          {SVC_KEYS_ORDER(p.svc).map((k) => {
            const on = (p.svc || []).includes(k);
            return (
              <View key={k} style={[st.svc, !on && { opacity: 0.35 }]}>
                <View style={st.svcIc}>
                  <Icon name={SVC[k][1]} size={16} color={C.accent} />
                </View>
                <Text style={[st.svcT, !on && { textDecorationLine: 'line-through' }]} numberOfLines={2}>
                  {SVC[k][0]}
                </Text>
              </View>
            );
          })}
        </View>

        <Text style={s.h3}>Beoordelingen</Text>
        {rating.n > 0 && (
          <View style={st.rsum}>
            <Text style={st.big}>{rating.avg.toFixed(1)}</Text>
            <View style={{ gap: 4 }}>
              <Stars value={rating.avg} size={18} />
              <Text style={s.muted}>{rating.n} {rating.n === 1 ? 'beoordeling' : 'beoordelingen'}</Text>
            </View>
          </View>
        )}
        <ReviewForm parkingId={p.id} />
        {reviews.map((r) => (
          <View key={r.id} style={st.review}>
            <View style={s.row}>
              <Avatar id={r.author} size={30} />
              <View style={{ flex: 1 }}>
                <AuthorName id={r.author} />
                <View style={s.row}>
                  <Stars value={r.stars} size={12} />
                  <Text style={s.muted}>{ago(r.createdAt)}</Text>
                </View>
              </View>
            </View>
            {!!r.tags?.length && (
              <View style={st.tags}>
                {r.tags.map((t) => (
                  <Text key={t} style={st.rtag}>{t}</Text>
                ))}
              </View>
            )}
            {!!r.text && <Text style={{ color: C.ink, lineHeight: 20 }}>{r.text}</Text>}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function AuthorName({ id }: { id: string }) {
  const { nameOf } = useAuth();
  return <Text style={{ fontWeight: '700', color: C.ink }}>{nameOf(id)}</Text>;
}

function Act({ icon, label, onPress, primary, disabled }: { icon: IconName; label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[st.act, primary && { backgroundColor: C.accent }, disabled && { opacity: 0.4 }]}>
      <View style={[st.actIc, primary && { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
        <Icon name={icon} size={20} color={primary ? '#fff' : C.accent} />
      </View>
      <Text style={[st.actT, primary && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={s.muted}>{label}</Text>
      <Text style={{ fontWeight: '700', color: C.ink, flexShrink: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

function ReviewForm({ parkingId }: { parkingId: string }) {
  const { uid, isBanned } = useAuth();
  const { reviewsOf } = useParkings();
  const mine = uid ? reviewsOf(parkingId).find((r) => r.author === uid) : undefined;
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

  if (!uid)
    return (
      <Card style={{ gap: 10, backgroundColor: C.soft, shadowOpacity: 0 }}>
        <Text style={s.muted}>Log in om deze parking te beoordelen.</Text>
        <Button title="Inloggen" kind="soft" onPress={() => { router.back(); router.navigate('/account'); }} />
      </Card>
    );
  if (isBanned) return <Text style={s.muted}>Je account is geblokkeerd.</Text>;

  async function save() {
    if (!stars) return setMsg('Kies eerst 1 tot 5 sterren.');
    setBusy(true);
    setMsg(null);
    const id = (parkingId + '_' + uid).replace(/[^A-Za-z0-9_\-.~:@+]/g, '-');
    try {
      await setDoc('reviews/' + id, { parking: parkingId, author: uid, stars, tags, text: text.trim(), createdAt: Date.now() });
      Alert.alert('Bedankt voor jouw bijdrage! ⭐');
    } catch {
      setMsg('Opslaan lukte niet.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={st.rform}>
      <Text style={{ fontWeight: '700', color: C.ink }}>{mine ? 'Jouw beoordeling' : 'Hoe was deze parking?'}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Pressable key={i} onPress={() => setStars(i)} accessibilityLabel={i + ' sterren'} hitSlop={6}>
            <Icon name={i <= stars ? 'star' : 'star-outline'} size={30} color={i <= stars ? C.star : C.line} />
          </Pressable>
        ))}
      </View>
      <View style={st.tags}>
        {REVIEW_TAGS.map((t) => {
          const on = tags.includes(t);
          return (
            <Pressable key={t} onPress={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}>
              <Text style={[st.rtag, on && { backgroundColor: C.accentSoft, borderColor: C.accent, color: C.accent }]}>{t}</Text>
            </Pressable>
          );
        })}
      </View>
      <Field value={text} onChangeText={setText} multiline maxLength={600} placeholder="Tips voor anderen: inrijden, drukte, voorzieningen…" />
      <ErrorText text={msg} />
      <Button title={mine ? 'Beoordeling bijwerken' : 'Beoordeling plaatsen'} onPress={save} busy={busy} />
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  logo: { width: 52, height: 52, borderRadius: 14, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 21, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  tag: { fontSize: 11, fontWeight: '700', color: C.accent, backgroundColor: C.accentSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, overflow: 'hidden' },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  closed: { padding: 14, borderRadius: 16, backgroundColor: '#FEF2F2', borderWidth: 1.5, borderColor: '#FCA5A5', gap: 4 },
  acts: { flexDirection: 'row', gap: 8 },
  act: { flex: 1, backgroundColor: C.soft, borderRadius: 16, paddingTop: 10, paddingBottom: 8, alignItems: 'center', gap: 5 },
  actIc: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  actT: { fontSize: 12, fontWeight: '700', color: C.ink },
  photo: { width: '100%', height: 180, borderRadius: 18, backgroundColor: C.soft },
  facts: { backgroundColor: C.soft, borderRadius: 16, padding: 14, gap: 8 },
  svcs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  svc: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 9, padding: 10, borderRadius: 14, backgroundColor: C.soft },
  svcIc: { width: 30, height: 30, borderRadius: 10, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  svcT: { flex: 1, fontSize: 13, fontWeight: '600', color: C.ink },
  rsum: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: C.soft, borderRadius: 18, padding: 14 },
  big: { fontSize: 38, fontWeight: '800', color: C.ink, letterSpacing: -1 },
  rform: { gap: 10, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 14 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rtag: { fontSize: 12, fontWeight: '600', borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, color: C.ink, overflow: 'hidden' },
  review: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line },
});
