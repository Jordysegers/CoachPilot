// Account: inloggen / registreren / wachtwoord vergeten, of je profiel bewerken.
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Card, Chip, ErrorText, Field, Icon, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { uploadImage } from '../../lib/db';
import { ROLES } from '../../lib/domain';
import { C } from '../../lib/theme';

export default function Account() {
  const insets = useSafeAreaInsets();
  const { ready, uid } = useAuth();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {!ready ? null : uid ? <Profile /> : <AuthForm />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function AuthForm() {
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'check'>('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState(ROLES[0]);
  const [company, setCompany] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    setBusy(true);
    try {
      if (mode === 'login') setErr(await signIn(email, pw));
      else if (mode === 'forgot') {
        const e = await resetPassword(email);
        if (e) setErr(e);
        else Alert.alert('Check je mail', 'We hebben je een link gestuurd om een nieuw wachtwoord in te stellen.');
      } else {
        const r = await signUp({ email, pw, name, username, role, company });
        if (r === 'check') setMode('check');
        else setErr(r);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <View style={st.logo}>
        <View style={st.lmark}>
          <Icon name="bus" size={32} color="#fff" />
        </View>
        <Text style={{ fontSize: 24, fontWeight: '800', color: C.ink }}>Coachpilot</Text>
        <Text style={s.muted}>De app voor touringcar- en buschauffeurs</Text>
      </View>

      {mode === 'check' ? (
        <Card style={{ gap: 10 }}>
          <Text style={s.h3}>Bevestig je e-mailadres</Text>
          <Text style={s.muted}>We hebben een link gestuurd naar {email}. Klik erop en log daarna hier in.</Text>
          <Button title="Naar inloggen" onPress={() => setMode('login')} />
        </Card>
      ) : (
        <>
          {mode !== 'forgot' && (
            <View style={st.seg}>
              {(['login', 'register'] as const).map((m) => (
                <Pressable key={m} onPress={() => { setMode(m); setErr(null); }} style={[st.segB, mode === m && st.segOn]}>
                  <Text style={[st.segT, mode === m && { color: C.accent }]}>{m === 'login' ? 'Inloggen' : 'Account maken'}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Card style={{ gap: 12 }}>
            {mode === 'forgot' && <Text style={s.h3}>Wachtwoord vergeten</Text>}
            {mode === 'register' && (
              <>
                <Field label="Naam" value={name} onChangeText={setName} autoComplete="name" placeholder="Voor- en achternaam" />
                <Field label="Gebruikersnaam" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} placeholder="bv. jan_chauffeur" />
                <Text style={s.label}>Functie</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {ROLES.map((r) => (
                    <Chip key={r} label={r} on={role === r} onPress={() => setRole(r)} />
                  ))}
                </View>
                <Field label="Bedrijf (optioneel)" value={company} onChangeText={setCompany} placeholder="bv. Jansen Tours" />
              </>
            )}
            <Field
              label="E-mailadres"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="naam@bedrijf.nl"
            />
            {mode !== 'forgot' && (
              <Field
                label="Wachtwoord"
                value={pw}
                onChangeText={setPw}
                secureTextEntry
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                placeholder={mode === 'register' ? 'Minimaal 6 tekens' : ''}
              />
            )}
            <ErrorText text={err} />
            <Button
              title={mode === 'login' ? 'Inloggen' : mode === 'register' ? 'Account aanmaken' : 'Stuur herstellink'}
              onPress={submit}
              busy={busy}
            />
            {mode === 'login' && (
              <Pressable onPress={() => setMode('forgot')} style={{ alignSelf: 'center', padding: 4 }}>
                <Text style={{ color: C.accent, fontWeight: '700' }}>Wachtwoord vergeten?</Text>
              </Pressable>
            )}
            {mode === 'forgot' && <Button title="Terug" kind="soft" onPress={() => setMode('login')} />}
          </Card>
          <Text style={[s.muted, { textAlign: 'center' }]}>
            Je naam, gebruikersnaam en profiel zijn zichtbaar voor anderen in de community. Je e-mailadres niet.
          </Text>
        </>
      )}
    </>
  );
}

function Profile() {
  const { uid, me, session, isMod, saveProfile, signOut } = useAuth();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ name: '', username: '', role: ROLES[0], company: '', base: '', since: '', bio: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (me)
      setF({
        name: me.name || '',
        username: me.username || '',
        role: me.role || ROLES[0],
        company: me.company || '',
        base: me.base || '',
        since: me.since || '',
        bio: me.bio || '',
      });
  }, [me, edit]);

  async function save() {
    if (!f.name.trim()) return setErr('Vul je naam in.');
    setBusy(true);
    setErr(null);
    try {
      await saveProfile({ ...f, name: f.name.trim() });
      setEdit(false);
    } catch (e: any) {
      setErr(e?.message || 'Opslaan lukte niet.');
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
      const url = await uploadImage(a.uri, a.mimeType || 'image/jpeg');
      await saveProfile({ photo: url });
    } catch (e: any) {
      Alert.alert('Uploaden lukte niet', e?.message || '');
    } finally {
      setUploading(false);
    }
  }

  function confirmDelete() {
    Alert.alert(
      'Account verwijderen',
      'Je account en profiel worden verwijderd. Stuur ons een verzoek; we verwerken het binnen 30 dagen.',
      [
        { text: 'Annuleer', style: 'cancel' },
        {
          text: 'Verzoek sturen',
          style: 'destructive',
          onPress: () =>
            Linking.openURL(
              `mailto:info@coachpilot.app?subject=${encodeURIComponent('Account verwijderen')}&body=${encodeURIComponent('Verwijder mijn Coachpilot-account. Account-id: ' + uid)}`,
            ),
        },
      ],
    );
  }

  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  return (
    <>
      <Text style={s.h1}>Account</Text>
      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Pressable onPress={pickPhoto} accessibilityLabel="Profielfoto wijzigen">
            <Avatar id={uid} size={64} />
            <View style={st.cam}>
              <Icon name={uploading ? 'hourglass-outline' : 'camera'} size={14} />
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.h2}>{me?.name || '…'}</Text>
            {!!me?.username && <Text style={s.muted}>@{me.username}</Text>}
            <Text style={s.muted}>{[me?.role, me?.company].filter(Boolean).join(' · ')}</Text>
            {isMod && <Text style={st.mod}>MODERATOR</Text>}
          </View>
        </View>
        {!!me?.bio && !edit && <Text style={{ color: C.ink, lineHeight: 20 }}>{me.bio}</Text>}
        {!edit && <Button title="Profiel bewerken" kind="soft" icon="create-outline" onPress={() => setEdit(true)} />}
      </Card>

      {edit && (
        <Card style={{ gap: 12 }}>
          <Field label="Naam" value={f.name} onChangeText={set('name')} />
          <Field label="Gebruikersnaam" value={f.username} onChangeText={set('username')} autoCapitalize="none" autoCorrect={false} />
          <Text style={s.label}>Functie</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ROLES.map((r) => (
              <Chip key={r} label={r} on={f.role === r} onPress={() => set('role')(r)} />
            ))}
          </View>
          <Field label="Bedrijf" value={f.company} onChangeText={set('company')} />
          <Field label="Standplaats" value={f.base} onChangeText={set('base')} placeholder="bv. Utrecht" />
          <Field label="Chauffeur sinds" value={f.since} onChangeText={set('since')} placeholder="bv. 2012" keyboardType="number-pad" />
          <Field label="Over mij" value={f.bio} onChangeText={set('bio')} multiline maxLength={400} />
          <ErrorText text={err} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Annuleer" kind="soft" onPress={() => setEdit(false)} style={{ flex: 1 }} />
            <Button title="Opslaan" onPress={save} busy={busy} style={{ flex: 1 }} />
          </View>
        </Card>
      )}

      <Card style={{ gap: 10 }}>
        <Text style={s.muted}>Ingelogd als {session?.user.email}</Text>
        <Button title="Uitloggen" kind="soft" icon="log-out-outline" onPress={signOut} />
        <Button title="Account verwijderen" kind="danger" icon="trash-outline" onPress={confirmDelete} />
      </Card>
    </>
  );
}

const st = StyleSheet.create({
  logo: { alignItems: 'center', gap: 4, marginTop: 8 },
  lmark: { width: 64, height: 64, borderRadius: 20, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  seg: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 14, padding: 4 },
  segB: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  segOn: { backgroundColor: C.accentSoft },
  segT: { fontWeight: '700', color: C.muted },
  cam: { position: 'absolute', right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  mod: { alignSelf: 'flex-start', marginTop: 4, fontSize: 10, fontWeight: '800', color: '#fff', backgroundColor: C.accent, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
});
