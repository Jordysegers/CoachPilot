// Account: inloggen, of je profiel, geblokkeerde gebruikers en accountbeheer.
import * as ImagePicker from 'expo-image-picker';
import { Bell } from '../../components/Bell';
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthForm } from '../../components/AuthForm';
import { Badges } from '../../components/Badges';
import { CompanyLink, CompanyPicker } from '../../components/Company';
import { Avatar, Button, Card, Chip, ErrorText, Field, Icon, ON, Plate, TabTitle, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCompanies } from '../../lib/companies';
import { uploadImage, useCollection } from '../../lib/db';
import { ago, ROLES } from '../../lib/domain';
import { useBlocks } from '../../lib/moderation';
import { subKind, useModQueue, type Submission } from '../../lib/modActions';
import { C, R, shadowSm, T, TONE } from '../../lib/theme';

export default function Account() {
  const insets = useSafeAreaInsets();
  const { ready, uid } = useAuth();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {!ready ? <ActivityIndicator style={{ marginTop: 48 }} color={C.muted} /> : uid ? <Profile /> : <AuthForm />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Profile() {
  const { uid, me, session, isMod, saveProfile, signOut, nameOf } = useAuth();
  const { blocked, unblock } = useBlocks();
  const { request } = useCompanies();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ name: '', username: '', role: ROLES[0], company: '', base: '', since: '', bio: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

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
              {ROLES.map((r) => (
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

  return (
    <>
      <TabTitle tone="acc" icon="person" title="Account">
        <Bell />
      </TabTitle>
      <Plate tone="acc" style={{ gap: 16, padding: 20 }}>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Pressable onPress={pickPhoto} accessibilityLabel="Profielfoto wijzigen" accessibilityRole="button">
            <Avatar id={uid} size={64} />
            <View style={st.cam}>
              {uploading ? <ActivityIndicator size="small" color={C.muted} /> : <Icon name="camera-outline" size={14} color={C.ink} />}
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[T.h2, ON.ink]} numberOfLines={1}>{me?.name || ' '}</Text>
            {!!me?.username && <Text style={[T.small, ON.ink2]}>@{me.username}</Text>}
            {!!me?.role && <Text style={[T.small, ON.ink2]} numberOfLines={1}>{me.role}</Text>}
            <CompanyLink name={me?.company} light />
            {isMod && <Tag text="Beheerder" tone="accent" />}
          </View>
        </View>
        {!!me?.bio && <Text style={[T.body, ON.ink]}>{me.bio}</Text>}
        <Pressable onPress={() => setEdit(true)} style={({ pressed }) => [st.plateBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Icon name="create-outline" size={18} color={TONE.acc} />
          <Text style={[T.bodyM, { color: TONE.acc }]}>Profiel bewerken</Text>
        </Pressable>
      </Plate>

      {isMod && <ModEntry />}

      <Card style={{ gap: 4, paddingVertical: 8 }}>
        <Row icon="person-outline" label="Mijn openbare profiel" onPress={() => router.push(`/user/${uid}`)} chevron />
        <Row icon="business-outline" label="Bedrijven" onPress={() => router.push('/companies')} chevron />
        <Row icon="star-outline" label={isMod ? 'Coachpilot Pro' : 'Word Pro, zonder advertenties'} onPress={() => router.push('/pro')} chevron />
      </Card>

      <Badges id={uid!} all />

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
        <Row icon="trash-outline" label="Account verwijderen" danger onPress={confirmDelete} />
      </Card>
    </>
  );
}

function MySubs() {
  const { uid } = useAuth();
  const { docs } = useCollection<Submission>('submissions', { where: [['by', uid!]], orderBy: 'createdAt', dir: 'desc', limit: 20 });
  return (
    <Card style={{ gap: 12 }}>
      <Text style={T.h3}>Mijn bijdragen</Text>
      {docs.map((s) => (
        <View key={s.id} style={st.blockRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={T.bodyM} numberOfLines={1}>{subKind(s)} · {s.parkingName}</Text>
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

function ModEntry() {
  const { count } = useModQueue();
  return (
    <Pressable onPress={() => router.navigate('/beheer')} style={({ pressed }) => [st.mod, pressed && { opacity: 0.8 }]} accessibilityRole="button">
      <View style={st.modIcon}>
        <Icon name="shield-checkmark-outline" size={20} color={C.accentText} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={T.bodyM}>Beheer</Text>
        <Text style={T.small}>{count ? `${count} ${count === 1 ? 'actiepunt' : 'actiepunten'} om af te handelen` : 'Gebruikers, bedrijven en meldingen'}</Text>
      </View>
      {count > 0 && (
        <View style={st.badge}>
          <Text style={[T.label, { color: C.white, fontVariant: ['tabular-nums'] }]}>{count}</Text>
        </View>
      )}
      <Icon name="chevron-forward" size={16} />
    </Pressable>
  );
}

function Row({ icon, label, onPress, danger, chevron }: { icon: any; label: string; onPress: () => void; danger?: boolean; chevron?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { opacity: 0.6 }]} accessibilityRole="button">
      <Icon name={icon} color={danger ? C.danger : C.ink2} />
      <Text style={[T.body, { flex: 1, color: danger ? C.danger : C.ink }]}>{label}</Text>
      {chevron && <Icon name="chevron-forward" size={16} />}
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  plateBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, borderRadius: R.control, backgroundColor: C.white },
  cam: { position: 'absolute', right: -4, bottom: -4, width: 28, height: 28, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  editHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 },
  blockRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mod: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.card, padding: 16, ...shadowSm },
  modIcon: { width: 40, height: 40, borderRadius: R.control, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 24, height: 24, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 48, borderRadius: R.control },
});
