// Account: inloggen, of je profiel, geblokkeerde gebruikers en accountbeheer.
import * as ImagePicker from 'expo-image-picker';
import { Banner } from '../../components/Banner';
import { Bell } from '../../components/Bell';
import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthForm } from '../../components/AuthForm';
import { Badges } from '../../components/Badges';
import { useTabOverlap } from '../../lib/tabbar';
import { CompanyLink, CompanyPicker } from '../../components/Company';
import { Avatar, Button, Card, Chip, ErrorText, Field, Icon, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCompanies } from '../../lib/companies';
import { uploadImage, useCollection } from '../../lib/db';
import { ago, ROLES } from '../../lib/domain';
import { useSettings } from '../../lib/settings';
import { ProCard } from '../../components/ProCard';
import { useBlocks } from '../../lib/moderation';
import { subKind, type Submission } from '../../lib/modActions';
import { C, R, T, TINT, TONE } from '../../lib/theme';

export default function Account() {
  const insets = useSafeAreaInsets();
  const tab = useTabOverlap();
  const { ready, uid } = useAuth();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView onLayout={tab.onLayout} keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 16, paddingBottom: tab.overlap + 24 }} keyboardShouldPersistTaps="handled">
        {!ready ? <ActivityIndicator style={{ marginTop: 48 }} color={C.muted} /> : uid ? <Profile /> : <AuthForm />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Profile() {
  const { uid, me, session, isMod, saveProfile, signOut, nameOf } = useAuth();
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
  useFocusEffect(
    useCallback(() => {
      if (edit) return;
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, [edit]),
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
            `mailto:info@coachpilot.app?subject=${encodeURIComponent('Account verwijderen')}&body=${encodeURIComponent('Verwijder mijn Coachpilot-account. Account-id: ' + uid)}`,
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
        <Card style={{ gap: 4, paddingVertical: 8 }}>
          <Row icon="camera-outline" tint={TINT.sky} label="Profielfoto wijzigen" onPress={pickPhoto} />
          <Row icon="image-outline" tint={TINT.sky} label="Banner wijzigen" onPress={pickBanner} />
          {!!me?.banner && <Row icon="close-circle-outline" label="Banner weghalen" onPress={() => saveProfile({ banner: '' }).catch(() => {})} />}
        </Card>
        <Card style={{ gap: 4, paddingVertical: 8 }}>
          <Row icon="trash-outline" label="Account verwijderen" danger onPress={confirmDelete} />
        </Card>
      </>
    );

  const facts = [me?.base, me?.since && 'Chauffeur sinds ' + me.since].filter(Boolean).join(' · ');

  return (
    <>
      <View style={{ marginTop: -(insets.top + 16), marginHorizontal: -16 }}>
        <Banner id={uid} height={insets.top + 148}>
          <View style={[st.bannerTop, { paddingTop: insets.top + 8 }]}>
            <Text style={[T.title, { color: C.white, flex: 1 }]}>Profiel</Text>
            <Pressable onPress={pickBanner} style={({ pressed }) => [st.glass, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Banner wijzigen" hitSlop={6}>
              {bannerBusy ? <ActivityIndicator size="small" color={C.white} /> : <Icon name="image-outline" size={20} color={C.white} />}
            </Pressable>
            <Bell onTone />
          </View>
        </Banner>
      </View>

      <View style={st.idRow}>
        <Pressable onPress={pickPhoto} accessibilityLabel="Profielfoto wijzigen" accessibilityRole="button">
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

      <Badges id={uid!} all />

      <ProCard />

      <Card style={{ gap: 4, paddingVertical: 8 }}>
        <Row icon="person-outline" tint={TINT.blue} label="Bekijk mijn openbare profiel" onPress={() => router.push(`/user/${uid}`)} chevron />
        <Row icon="people-outline" tint={TINT.green} label="Vrienden" onPress={() => router.push('/friends')} chevron />
        <Row icon="business-outline" tint={TINT.amber} label="Bedrijven" onPress={() => router.push('/companies')} chevron />
        <Row icon="star-outline" tint={TINT.violet} label={isMod ? 'Coachpilot Pro' : 'Word Pro, zonder advertenties'} onPress={() => router.push('/pro')} chevron />
      </Card>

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

      <Card style={{ gap: 4, paddingVertical: 8 }}>
        <Text style={[T.meta, { paddingVertical: 8 }]}>Ingelogd als {session?.user.email}</Text>
        <Row icon="log-out-outline" label="Uitloggen" onPress={confirmSignOut} />
      </Card>
    </>
  );
}

function MySubs() {
  const { uid } = useAuth();
  const { docs: all } = useCollection<Submission>('submissions', { where: [['by', uid!]], orderBy: 'createdAt', dir: 'desc', limit: 20 });
  // Bedrijfsaanvragen gaan automatisch mee bij je profiel; die horen hier niet als bijdrage.
  const docs = all.filter((s) => s.kind !== 'company');
  return (
    <Card style={{ gap: 12 }}>
      <Text style={T.h3}>Mijn bijdragen</Text>
      {docs.map((s) => (
        <View key={s.id} style={st.blockRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={T.bodyM} numberOfLines={1}>{[subKind(s), s.parkingName || s.data?.title || s.data?.name].filter(Boolean).join(' · ')}</Text>
            <Text style={T.meta}>{ago(s.createdAt)}</Text>
          </View>
          <Tag text={s.status === 'approved' ? 'Goedgekeurd' : s.status === 'rejected' ? 'Afgewezen' : 'In behandeling'} tone={s.status === 'approved' ? 'accent' : s.status === 'rejected' ? 'danger' : 'neutral'} />
        </View>
      ))}
      {!docs.length && <Text style={T.small}>Nog niets ingestuurd. Ken je een busparking die ontbreekt?</Text>}
      <Button title="Parking doorgeven" kind="soft" icon="add" small onPress={() => router.push('/parking/edit')} style={{ alignSelf: 'flex-start' }} />
    </Card>
  );
}

function Row({ icon, label, onPress, danger, chevron, tint }: { icon: any; label: string; onPress: () => void; danger?: boolean; chevron?: boolean; tint?: { bg: string; fg: string } }) {
  const t = danger ? TINT.rose : tint || { bg: C.raised, fg: C.ink2 };
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { opacity: 0.6 }]} accessibilityRole="button">
      <View style={[st.rowIc, { backgroundColor: t.bg }]}>
        <Icon name={icon} size={16} color={t.fg} />
      </View>
      <Text style={[T.body, { flex: 1, color: danger ? C.danger : C.ink }]}>{label}</Text>
      {chevron && <Icon name="chevron-forward" size={16} />}
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bannerTop: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  glass: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  idRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -64 },
  ring: { padding: 4, borderRadius: 52, backgroundColor: C.bg },
  cam: { position: 'absolute', right: 2, bottom: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: TONE.acc, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg },
  rowIc: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  editHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 },
  blockRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 48, borderRadius: R.control },
});
