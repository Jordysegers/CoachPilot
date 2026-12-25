import type React from 'react';
// Account: inloggen, of je profiel, geblokkeerde gebruikers en accountbeheer.
import { Appear } from '../../components/Appear';
import * as ImagePicker from 'expo-image-picker';
import { Banner, useBannerImage } from '../../components/Banner';
import { Bell } from '../../components/Bell';
import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { ActionSheetIOS, ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthForm } from '../../components/AuthForm';
import { Badges } from '../../components/Badges';
import { useTabOverlap } from '../../lib/tabbar';
import { CompanyLink, CompanyPicker } from '../../components/Company';
import { Avatar, Button, Card, Chip, ErrorText, Field, Icon, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { busLine, busName, useBus, useBuses } from '../../lib/bus';
import { useParkings } from '../../lib/parkings';
import { useCompanies } from '../../lib/companies';
import { uploadImage, useCollection } from '../../lib/db';
import { ago, ROLES } from '../../lib/domain';
import { useSettings } from '../../lib/settings';
import { ProCard } from '../../components/ProCard';
import { useBlocks } from '../../lib/moderation';
import { subKind, type Submission } from '../../lib/modActions';
import { F, C, FONT, R, T, TONE } from '../../lib/theme';

export default function Account() {
  const insets = useSafeAreaInsets();
  const tab = useTabOverlap();
  const { ready, uid } = useAuth();
  return (
    <Appear style={{ backgroundColor: C.bg }}>
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView onLayout={tab.onLayout} keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 16, paddingBottom: tab.overlap + 24 }} keyboardShouldPersistTaps="handled">
        {!ready ? <ActivityIndicator style={{ marginTop: 48 }} color={C.muted} /> : uid ? <Profile /> : <AuthForm />}
      </ScrollView>
    </KeyboardAvoidingView>
    </Appear>
  );
}

function Profile() {
  const { uid, me, session, isMod, isProId, saveProfile, signOut, nameOf } = useAuth();
  const { bus } = useBus();
  const { list: buses } = useBuses();
  const { blocked, unblock } = useBlocks();
  const { request } = useCompanies();
  const { roles } = useSettings();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ name: '', username: '', role: ROLES[0], company: '', base: '', since: '', bio: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [bannerBusy, setBannerBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const hasBanner = !!useBannerImage(uid);
  useFocusEffect(
    useCallback(() => {
      if (edit || !hasBanner) return;
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, [edit, hasBanner]),
  );

  useEffect(() => {
    if (me)
      setF({ name: me.name || '', username: me.username || '', role: me.role || ROLES[0], company: me.company || '', base: me.base || '', since: me.since || '', bio: me.bio || '' });
  }, [me, edit]);

  async function save() {
    if (!f.name.trim()) return setErr('Vul je naam in');
    setBusy(true);
    setErr(null);
    try {
      const company = f.company.trim();
      await saveProfile({ ...f, name: f.name.trim(), company });
      if (company) request(company).catch(() => {});
      setEdit(false);
    } catch (e: any) {
      setErr(e?.message || 'Opslaan lukte niet. Controleer je verbinding.');
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled || !r.assets[0]) return;
    setUploading(true);
    try {
      const a = r.assets[0];
      await saveProfile({ photo: await uploadImage(a.uri, a.mimeType || 'image/jpeg', 480) });
    } catch {
      Alert.alert('Uploaden lukte niet', 'Probeer een kleinere foto of controleer je verbinding.');
    } finally {
      setUploading(false);
    }
  }

  async function pickBanner() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled || !r.assets[0]) return;
    setBannerBusy(true);
    try {
      const a = r.assets[0];
      await saveProfile({ banner: await uploadImage(a.uri, a.mimeType || 'image/jpeg', 1400) });
    } catch {
      Alert.alert('Uploaden lukte niet', 'Probeer een andere foto of controleer je verbinding.');
    } finally {
      setBannerBusy(false);
    }
  }

  function choose(title: string, has: boolean, pick: () => void, remove: () => void) {
    if (!has) return pick();
    const opts = ['Nieuwe kiezen', 'Verwijderen', 'Annuleer'];
    if (Platform.OS === 'ios')
      ActionSheetIOS.showActionSheetWithOptions({ title, options: opts, destructiveButtonIndex: 1, cancelButtonIndex: 2 }, (i) => (i === 0 ? pick() : i === 1 ? remove() : null));
    else
      Alert.alert(title, undefined, [
        { text: 'Nieuwe kiezen', onPress: pick },
        { text: 'Verwijderen', style: 'destructive', onPress: remove },
        { text: 'Annuleer', style: 'cancel' },
      ]);
  }
  const drop = (patch: object) => saveProfile(patch).catch(() => Alert.alert('Verwijderen lukte niet', 'Controleer je verbinding.'));
  const photoMenu = () => choose('Profielfoto', !!me?.photo, pickPhoto, () => drop({ photo: '' }));
  const bannerMenu = () => choose('Banner', !!me?.banner, pickBanner, () => drop({ banner: '' }));

  function confirmSignOut() {
    Alert.alert('Uitloggen?', undefined, [
      { text: 'Annuleer', style: 'cancel' },
      { text: 'Uitloggen', style: 'destructive', onPress: signOut },
    ]);
  }

  function confirmDelete() {
    Alert.alert('Account verwijderen', 'Je account en profiel worden verwijderd. We verwerken je verzoek binnen 30 dagen.', [
      { text: 'Annuleer', style: 'cancel' },
      {
        text: 'Verzoek sturen',
        style: 'destructive',
        onPress: () =>
          Linking.openURL(
            `mailto:info@coachpilot.app?subject=${encodeURIComponent('Account verwijderen')}&body=${encodeURIComponent('Verwijder mijn BusConnect-account. Account-id: ' + uid)}`,
          ),
      },
    ]);
  }

  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  if (edit)
    return (
      <>
        <View style={st.editHead}>
          <Pressable onPress={() => setEdit(false)} hitSlop={8}>
            <Text style={[T.body, { color: C.accentText }]}>Annuleer</Text>
          </Pressable>
          <Text style={T.h3}>Profiel</Text>
          <Pressable onPress={save} disabled={busy} hitSlop={8}>
            <Text style={[T.bodyM, { color: C.accentText, opacity: busy ? 0.4 : 1 }]}>Bewaar</Text>
          </Pressable>
        </View>
        <Card style={{ gap: 16 }}>
          <Field label="Naam" value={f.name} onChangeText={set('name')} autoComplete="name" />
          <Field label="Gebruikersnaam" value={f.username} onChangeText={set('username')} autoCapitalize="none" autoCorrect={false} hint="3–20 tekens: kleine letters, cijfers en _" />
          <View style={{ gap: 8 }}>
            <Text style={T.label}>Functie</Text>
            <View style={st.wrap}>
              {[...roles, ...(f.role && !roles.includes(f.role) ? [f.role] : [])].map((r) => (
                <Chip key={r} label={r} on={f.role === r} onPress={() => set('role')(r)} />
              ))}
            </View>
          </View>
          <CompanyPicker value={f.company} onChange={set('company')} />
          <Field label="Standplaats" value={f.base} onChangeText={set('base')} placeholder="Utrecht" />
          <Field label="Chauffeur sinds" value={f.since} onChangeText={set('since')} placeholder="2012" keyboardType="number-pad" maxLength={4} />
          <Field label="Over mij" value={f.bio} onChangeText={set('bio')} multiline maxLength={400} />
          <ErrorText text={err} />
          <Button title="Bewaar" onPress={save} busy={busy} />
        </Card>
      </>
    );

  const facts = [me?.base, me?.since && 'Chauffeur sinds ' + me.since].filter(Boolean).join(' · ');

  return (
    <>
      <View style={{ marginTop: -(insets.top + 16), marginHorizontal: -16 }}>
        <Banner id={uid} height={insets.top + 148}>
          <View style={[st.bannerTop, { paddingTop: insets.top + 8 }]}>
            <Text style={[T.title, { color: hasBanner ? C.white : C.ink, flex: 1 }]}>Profiel</Text>
            <Pressable onPress={bannerMenu} style={({ pressed }) => [st.glass, !hasBanner && { backgroundColor: 'rgba(16,24,40,0.06)' }, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Banner wijzigen" hitSlop={6}>
              {bannerBusy ? <ActivityIndicator size="small" color={hasBanner ? C.white : C.ink} /> : <Icon name="image-outline" size={20} color={hasBanner ? C.white : C.ink} />}
            </Pressable>
            <Bell onTone={hasBanner} />
          </View>
        </Banner>
      </View>

      <View style={st.idRow}>
        <Pressable onPress={photoMenu} accessibilityLabel="Profielfoto wijzigen" accessibilityRole="button">
          <View style={st.ring}>
            <Avatar id={uid} size={92} />
          </View>
          <View style={st.cam}>
            {uploading ? <ActivityIndicator size="small" color={C.white} /> : <Icon name="camera" size={14} color={C.white} />}
          </View>
        </Pressable>
        <Button small kind="soft" title="Bewerken" icon="create-outline" onPress={() => setEdit(true)} style={{ marginBottom: 4 }} />
      </View>

      <View style={{ gap: 4, marginTop: -4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[T.h2, { flexShrink: 1 }]} numberOfLines={1}>{me?.name || ' '}</Text>
          {isMod && <Tag text="Beheerder" tone="accent" />}
        </View>
        <Text style={T.small} numberOfLines={1}>{[me?.username && '@' + me.username, me?.role].filter(Boolean).join(' · ')}</Text>
        <CompanyLink name={me?.company} />
        {!!facts && <Text style={T.small}>{facts}</Text>}
        {!!me?.bio && <Text style={[T.body, { marginTop: 4 }]}>{me.bio}</Text>}
        {!me?.bio && !me?.base && (
          <Pressable onPress={() => setEdit(true)} hitSlop={6}>
            <Text style={[T.smallM, { color: C.accentText, marginTop: 4 }]}>Vertel collega’s waar je rijdt en sinds wanneer</Text>
          </Pressable>
        )}
      </View>

      <Stats id={uid!} />

      <Badges id={uid!} all />

      <ProCard />

      <Group title="Jouw profiel">
        <Row icon="create" color={C.accent} label="Profiel bewerken" sub="Naam, functie, bedrijf en standplaats" onPress={() => setEdit(true)} />
        <Row icon="person" color={C.sign} label="Bekijk je openbare profiel" sub="Zo zien collega’s je" onPress={() => router.push(`/user/${uid}`)} />
        <Row icon="camera" color={GREY} label="Profielfoto" sub={me?.photo ? 'Wijzigen of verwijderen' : 'Toevoegen'} onPress={photoMenu} />
        <Row icon="image" color={GREY} label="Banner" sub={me?.banner ? 'Wijzigen of verwijderen' : 'Toevoegen'} onPress={bannerMenu} />
        <Row icon="bus" color={C.sign} label={buses.length > 1 ? `Mijn bussen (${buses.length})` : 'Mijn bus'} sub={bus ? (buses.length > 1 ? 'Nu: ' + busName(bus) : [busName(bus), busLine(bus)].join(' · ')) : 'Kenteken en afmetingen voor route en kaart'} onPress={() => router.push('/bus')} last />
      </Group>

      <Group title="Collega’s">
        <Row icon="people" color={GREEN} label="Vrienden" onPress={() => router.push('/friends')} />
        <Row icon="chatbubbles" color={C.accent} label="Berichten" onPress={() => router.push('/messages')} />
        <Row icon="business" color={NAVY} label="Bedrijven" onPress={() => router.push('/companies')} last={!isMod && !isProId(uid!)} />
        {(isMod || isProId(uid!)) && <Row icon="star" color={GOLDI} label="BusConnect Pro" sub={isMod ? 'Inbegrepen als beheerder' : 'Je bent Pro'} onPress={() => router.push('/pro')} last />}
      </Group>

      <MySubs />

      {blocked.size > 0 && (
        <Card style={{ gap: 12 }}>
          <Text style={T.h3}>Geblokkeerd</Text>
          {[...blocked].map((id) => (
            <View key={id} style={st.blockRow}>
              <Avatar id={id} size={28} />
              <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>{nameOf(id)}</Text>
              <Button title="Deblokkeer" kind="soft" small onPress={() => unblock(id)} />
            </View>
          ))}
        </Card>
      )}

      <Group title="Account">
        <Row icon="mail" color={GREY} label={session?.user.email || 'Ingelogd'} sub="Ingelogd met dit e-mailadres" />
        <Row icon="log-out" color={GREY} label="Uitloggen" onPress={confirmSignOut} last />
      </Group>

      <Pressable onPress={confirmDelete} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 8 }} accessibilityRole="button">
        <Text style={[T.meta, { textDecorationLine: 'underline' }]}>Account verwijderen</Text>
      </Pressable>
    </>
  );
}

/** Wat je bijdroeg, in drie cijfers. */
function Stats({ id }: { id: string }) {
  const { parkings, reviewsOf } = useParkings();
  const { docs: all } = useCollection<any>('posts', { where: [['author', id]], limit: 100 });
  const posts = all.filter((x) => !x.deleted && x.type !== 'photo');
  const pics = all.filter((x) => !x.deleted && x.type === 'photo').length;
  const added = parkings.filter((x: any) => x.addedBy === id).length;
  const reviews = parkings.reduce((a, x) => a + reviewsOf(x.id).filter((r) => r.author === id).length, 0);
  const items: [number, string, () => void][] = [
    [pics, pics === 1 ? 'Foto' : "Foto's", () => router.push(`/user/${id}`)],
    [posts.length, posts.length === 1 ? 'Vraag' : 'Vragen', () => router.push(`/user/${id}`)],
    [added, added === 1 ? 'Parking' : 'Parkings', () => router.push('/parking/edit')],
    [reviews, reviews === 1 ? 'Ervaring' : 'Ervaringen', () => router.navigate('/kaart')],
  ];
  return (
    <View style={st.stats}>
      {items.map(([n, label, go], i) => (
        <Pressable key={label} onPress={go} style={({ pressed }) => [st.stat, i > 0 && st.statSep, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`${n} ${label}`}>
          <Text style={st.statN}>{n}</Text>
          <Text style={T.meta}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function MySubs() {
  const { uid } = useAuth();
  const { docs: all } = useCollection<Submission>('submissions', { where: [['by', uid!]], orderBy: 'createdAt', dir: 'desc', limit: 20 });
  // Bedrijfsaanvragen gaan automatisch mee bij je profiel; die horen hier niet als bijdrage.
  const docs = all.filter((s) => s.kind !== 'company');
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={[T.h3, { flex: 1 }]}>Mijn bijdragen</Text>
        <Pressable onPress={() => router.push('/parking/edit')} hitSlop={8} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="add" size={18} color={C.accentText} />
          <Text style={[T.smallM, { color: C.accentText }]}>Parking</Text>
        </Pressable>
      </View>
      {docs.map((s) => (
        <View key={s.id} style={st.blockRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={T.bodyM} numberOfLines={1}>{[subKind(s), s.parkingName || s.data?.title || s.data?.name].filter(Boolean).join(' · ')}</Text>
            <Text style={T.meta}>{ago(s.createdAt)}</Text>
          </View>
          <Tag text={s.status === 'approved' ? 'Goedgekeurd' : s.status === 'rejected' ? 'Afgewezen' : 'In behandeling'} tone={s.status === 'approved' ? 'accent' : s.status === 'rejected' ? 'danger' : 'neutral'} />
        </View>
      ))}
      {!docs.length && <Text style={T.small}>Nog niets ingestuurd. Ken je een busparking die ontbreekt? Geef hem door.</Text>}
    </Card>
  );
}

const GREY = '#8A847E';
const GREEN = '#2F9E5E';
const NAVY = '#13265C';
const GOLDI = '#E0A21B';

/** Groep instellingen onder een kopje, zoals in Instellingen op de iPhone. */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={st.groupT}>{title}</Text>
      <View style={st.group}>{children}</View>
    </View>
  );
}

function Row({ icon, color, label, sub, onPress, danger, last }: { icon: any; color: string; label: string; sub?: string; onPress?: () => void; danger?: boolean; last?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.raised }]} accessibilityRole={onPress ? 'button' : undefined}>
      <View style={st.rowIc}>
        <Icon name={icon} size={17} color={C.accentText} />
      </View>
      <View style={[st.rowMain, !last && st.rowSep]}>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={[T.body, { color: danger ? C.danger : C.ink }]} numberOfLines={1}>{label}</Text>
          {!!sub && <Text style={T.meta} numberOfLines={1}>{sub}</Text>}
        </View>
        {onPress && !danger && <Icon name="chevron-forward" size={16} color={C.muted} />}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bannerTop: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  glass: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  idRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -64 },
  ring: { padding: 4, borderRadius: 52, backgroundColor: C.bg },
  cam: { position: 'absolute', right: 2, bottom: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg },
  rowIc: { width: 30, height: 30, borderRadius: 8, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', backgroundColor: C.accentSoft },
  stats: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 12, borderCurve: 'continuous', paddingVertical: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statSep: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: C.line },
  statN: { ...F.b, fontSize: 22, lineHeight: 28, color: C.ink, fontVariant: ['tabular-nums'] },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', paddingRight: 14 },
  rowSep: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  group: { backgroundColor: C.card, borderRadius: 12, borderCurve: 'continuous', overflow: 'hidden' },
  groupT: { ...F.r, fontSize: 13, lineHeight: 18, color: C.muted, marginLeft: 16 },
  editHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 },
  blockRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingLeft: 14 },
});
