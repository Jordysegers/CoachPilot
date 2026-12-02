// Parking-detail: kop met P-bord, acties, voorzieningen, praktische info en beoordelingen.
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, ErrorText, Field, Icon, PSign, Stars, Tag, type IconName } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { setDoc } from '../../lib/db';
import { ago, COUNTRIES_NL, isStop, kindOf, plural, REVIEW_TAGS, SVC, SVC_KEYS_ORDER } from '../../lib/domain';
import { useBlocks, useContentMenu } from '../../lib/moderation';
import { useParkings } from '../../lib/parkings';
import { C, R, T } from '../../lib/theme';

export default function ParkingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { byId, closureOf, reviewsOf, ratingOf } = useParkings();
  const { nameOf } = useAuth();
  const { blocked } = useBlocks();
  const menu = useContentMenu();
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
  const addr = [p.address, [p.postcode, p.city].filter(Boolean).join(' '), COUNTRIES_NL[p.country || ''] || p.country].filter(Boolean).join(', ');
  const photo = (p.photos || []).find((x) => /^https?:/.test(x));
  const svcKeys = SVC_KEYS_ORDER(p.svc);
  const have = new Set(p.svc || []);

  function navigate() {
    const apple = `http://maps.apple.com/?daddr=${p!.lat},${p!.lon}&dirflg=d`;
    if (Platform.OS !== 'ios') return Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p!.lat},${p!.lon}`);
    const apps = [
      ['Apple Kaarten', apple],
      // Universele links: openen de app als die er is, anders de website. iOS laat Expo Go niet
      // controleren of comgooglemaps:// of waze:// bestaat, daarom geen canOpenURL meer.
      ['Google Maps', `https://www.google.com/maps/dir/?api=1&destination=${p!.lat},${p!.lon}&travelmode=driving`],
      ['Waze', `https://waze.com/ul?ll=${p!.lat},${p!.lon}&navigate=yes`],
    ];
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...apps.map((a) => a[0]), 'Annuleer'], cancelButtonIndex: apps.length, title: 'Navigeer met' },
      async (i) => {
        const url = apps[i]?.[1];
        if (!url) return;
        Linking.openURL(url).catch(() => Alert.alert(`${apps[i][0]} openen lukte niet`));
      },
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.card }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={st.grab} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: insets.bottom + 40, gap: 24 }} keyboardShouldPersistTaps="handled">
        {/* kop */}
        <View style={{ gap: 16 }}>
          <View style={st.head}>
            <PSign size={52} stop={isStop(p)} closed={!!closure} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={T.h2}>{p.name}</Text>
              <Text style={T.small}>{kindOf(p)}{p.city ? ' · ' + p.city : ''}</Text>
            </View>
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

          {closure && (
            <View style={st.closed}>
              <Icon name="close-circle" size={20} color={C.danger} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[T.bodyM, { color: C.danger }]}>{closure.type === 'perm' ? 'Gesloten' : 'Tijdelijk gesloten'}</Text>
                {!!closure.reason && <Text style={T.small}>{closure.reason}</Text>}
                {!!closure.until && <Text style={T.small}>Tot en met {closure.until}</Text>}
              </View>
            </View>
          )}

          <View style={st.acts}>
            <Act icon="navigate" label="Navigeer" primary onPress={navigate} />
            <Act icon="call-outline" label="Bel" disabled={!p.phone} onPress={() => p.phone && Linking.openURL('tel:' + p.phone.replace(/[^+\d]/g, ''))} />
            <Act
              icon="share-outline"
              label="Deel"
              onPress={() => Share.share({ message: `${p.name}${p.city ? ', ' + p.city : ''}\nhttps://maps.apple.com/?ll=${p.lat},${p.lon}&q=${encodeURIComponent(p.name)}` })}
            />
            <Act icon="chatbubble-outline" label="Stel vraag" onPress={() => router.push({ pathname: '/post/new', params: { place: p.id, cat: 'parkeren' } })} />
          </View>
        </View>

        {photo && <Image source={{ uri: photo }} style={st.photo} contentFit="cover" accessibilityLabel={`Foto van ${p.name}`} />}

        {/* voorzieningen */}
        <Section title="Voorzieningen">
          <View style={st.svcs}>
            {svcKeys.map((k) => {
              const on = have.has(k);
              return (
                <View key={k} style={st.svc} accessibilityLabel={`${SVC[k][0]}: ${on ? 'aanwezig' : 'niet aanwezig'}`}>
                  <View style={[st.svcIc, on ? { backgroundColor: C.accent } : { backgroundColor: C.raised }]}>
                    <Icon name={SVC[k][1]} size={16} color={on ? C.white : C.muted} />
                  </View>
                  <Text style={[T.small, { flex: 1, color: on ? C.ink : C.muted }]} numberOfLines={2}>
                    {SVC[k][0]}
                  </Text>
                </View>
              );
            })}
          </View>
        </Section>

        {/* praktisch */}
        {(addr || p.price || p.hours || p.spots || p.maxh || p.note) && (
          <Section title="Praktisch">
            <View style={st.facts}>
              {!!addr && <Fact icon="location-outline" label="Adres" value={addr} />}
              {!!p.price && <Fact icon="cash-outline" label="Tarief" value={p.price} />}
              {!!p.hours && <Fact icon="time-outline" label="Open" value={p.hours} />}
              {!!p.spots && <Fact icon="grid-outline" label="Plekken" value={String(p.spots)} />}
              {!!p.maxh && <Fact icon="hourglass-outline" label="Max. duur" value={p.maxh} />}
            </View>
            {!!p.note && <Text style={[T.body, { color: C.ink2 }]}>{p.note}</Text>}
          </Section>
        )}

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
      <Icon name={icon} size={20} color={primary ? C.white : C.ink} />
      <Text style={[T.label, { color: primary ? C.white : C.ink }]}>{label}</Text>
    </Pressable>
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
  act: { flex: 1, height: 64, backgroundColor: C.raised, borderRadius: R.control, alignItems: 'center', justifyContent: 'center', gap: 4 },
  photo: { width: '100%', height: 184, borderRadius: R.card, backgroundColor: C.raised },
  svcs: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, columnGap: 8 },
  svc: { width: '48%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  svcIc: { width: 28, height: 28, borderRadius: R.tag, alignItems: 'center', justifyContent: 'center' },
  facts: { gap: 12 },
  review: { gap: 8, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rform: { gap: 12, padding: 16, borderRadius: R.card, backgroundColor: C.bg },
  tagBtn: { height: 36, paddingHorizontal: 12, borderRadius: R.control, backgroundColor: C.card, justifyContent: 'center' },
});
