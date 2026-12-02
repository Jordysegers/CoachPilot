// Account: inloggen, of je profiel, geblokkeerde gebruikers en accountbeheer.
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthForm } from '../../components/AuthForm';
import { Avatar, Button, Card, Chip, ErrorText, Field, Icon, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { uploadImage } from '../../lib/db';
import { ROLES } from '../../lib/domain';
import { useBlocks } from '../../lib/moderation';
import { C, R, T } from '../../lib/theme';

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
      await saveProfile({ ...f, name: f.name.trim() });
      setEdit(false);
    } catch (e: any) {
      setErr(e?.message || 'Opslaan lukte niet. Controleer je verbinding.');
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (r.canceled || !r.assets[0]) return;
    setUploading(true);
    try {
      const a = r.assets[0];
      await saveProfile({ photo: await uploadImage(a.uri, a.mimeType || 'image/jpeg') });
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
          <Field label="Bedrijf" value={f.company} onChangeText={set('company')} />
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
      <Text style={T.title}>Account</Text>
      <Card style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Pressable onPress={pickPhoto} accessibilityLabel="Profielfoto wijzigen" accessibilityRole="button">
            <Avatar id={uid} size={64} />
            <View style={st.cam}>
              {uploading ? <ActivityIndicator size="small" color={C.muted} /> : <Icon name="camera-outline" size={14} color={C.ink} />}
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={T.h2} numberOfLines={1}>{me?.name || ' '}</Text>
            {!!me?.username && <Text style={T.small}>@{me.username}</Text>}
            {!!(me?.role || me?.company) && <Text style={T.small} numberOfLines={1}>{[me?.role, me?.company].filter(Boolean).join(' · ')}</Text>}
            {isMod && <Tag text="Moderator" tone="accent" />}
          </View>
        </View>
        {!!me?.bio && <Text style={T.body}>{me.bio}</Text>}
        <Button title="Profiel bewerken" kind="soft" icon="create-outline" onPress={() => setEdit(true)} />
      </Card>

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

function Row({ icon, label, onPress, danger }: { icon: any; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { opacity: 0.6 }]} accessibilityRole="button">
      <Icon name={icon} color={danger ? C.danger : C.ink2} />
      <Text style={[T.body, { flex: 1, color: danger ? C.danger : C.ink }]}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cam: { position: 'absolute', right: -4, bottom: -4, width: 28, height: 28, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  editHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 },
  blockRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 48, borderRadius: R.control },
});
