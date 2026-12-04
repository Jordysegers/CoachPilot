// Inloggen / account maken / wachtwoord vergeten. Gebruikt in de Account-tab en in het pop-upscherm /login.
import { CompanyPicker } from './Company';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useSettings } from '../lib/settings';
import { C, R, T } from '../lib/theme';
import { Button, Card, Chip, ErrorText, Field, PSign } from './ui';

export function AuthForm({ intro }: { intro?: string }) {
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'check'>('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const { roles } = useSettings();
  const [role, setRole] = useState(roles[0]);
  const [company, setCompany] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!email.includes('@')) return setErr('Vul een geldig e-mailadres in.');
    setBusy(true);
    try {
      if (mode === 'login') setErr(await signIn(email, pw));
      else if (mode === 'forgot') {
        const e = await resetPassword(email);
        if (e) setErr(e);
        else {
          Alert.alert('Check je mail', 'We hebben je een link gestuurd om een nieuw wachtwoord in te stellen.');
          setMode('login');
        }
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
    <View style={{ gap: 16 }}>
      <View style={st.brand}>
        <PSign size={48} />
        <Text style={T.title}>Coachpilot</Text>
        <Text style={[T.small, { textAlign: 'center' }]}>{intro || 'Busparkings, collega’s en nieuws voor touringcarchauffeurs'}</Text>
      </View>

      {mode === 'check' ? (
        <Card style={{ gap: 12 }}>
          <Text style={T.h3}>Bevestig je e-mailadres</Text>
          <Text style={T.small}>We hebben een link gestuurd naar {email}. Open die link en log daarna hier in.</Text>
          <Button title="Naar inloggen" onPress={() => setMode('login')} />
        </Card>
      ) : (
        <>
          {mode !== 'forgot' && (
            <View style={st.seg} accessibilityRole="tablist">
              {(['login', 'register'] as const).map((m) => (
                <Pressable
                  key={m}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === m }}
                  onPress={() => {
                    setMode(m);
                    setErr(null);
                  }}
                  style={[st.segB, mode === m && st.segOn]}
                >
                  <Text style={[T.smallM, { color: mode === m ? C.ink : C.muted }]}>{m === 'login' ? 'Inloggen' : 'Account maken'}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Card style={{ gap: 16 }}>
            {mode === 'forgot' && (
              <View style={{ gap: 4 }}>
                <Text style={T.h3}>Wachtwoord vergeten</Text>
                <Text style={T.small}>Je krijgt een link om een nieuw wachtwoord in te stellen</Text>
              </View>
            )}
            {mode === 'register' && (
              <>
                <Field label="Naam" value={name} onChangeText={setName} autoComplete="name" textContentType="name" placeholder="Voor- en achternaam" />
                <Field
                  label="Gebruikersnaam"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="jan_chauffeur"
                  hint="3–20 tekens: kleine letters, cijfers en _"
                />
                <View style={{ gap: 8 }}>
                  <Text style={T.label}>Functie</Text>
                  <View style={st.wrap}>
                    {roles.map((r) => (
                      <Chip key={r} label={r} on={role === r} onPress={() => setRole(r)} />
                    ))}
                  </View>
                </View>
                <CompanyPicker label="Bedrijf (optioneel)" value={company} onChange={setCompany} />
              </>
            )}
            <Field
              label="E-mailadres"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              keyboardType="email-address"
              placeholder="naam@bedrijf.nl"
              returnKeyType={mode === 'forgot' ? 'send' : 'next'}
              onSubmitEditing={mode === 'forgot' ? submit : undefined}
            />
            {mode !== 'forgot' && (
              <Field
                label="Wachtwoord"
                value={pw}
                onChangeText={setPw}
                secureTextEntry
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                textContentType={mode === 'register' ? 'newPassword' : 'password'}
                placeholder={mode === 'register' ? 'Minimaal 6 tekens' : undefined}
                returnKeyType="go"
                onSubmitEditing={submit}
              />
            )}
            <ErrorText text={err} />
            <Button title={mode === 'login' ? 'Inloggen' : mode === 'register' ? 'Account maken' : 'Stuur link'} onPress={submit} busy={busy} />
            {mode === 'login' && <Button title="Wachtwoord vergeten" kind="ghost" small onPress={() => setMode('forgot')} />}
            {mode === 'forgot' && <Button title="Terug naar inloggen" kind="ghost" small onPress={() => setMode('login')} />}
          </Card>
          <Text style={[T.meta, { textAlign: 'center', paddingHorizontal: 16 }]}>
            Je naam, gebruikersnaam en profiel zijn zichtbaar in de community. Je e-mailadres niet.
          </Text>
        </>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  brand: { alignItems: 'center', gap: 8, paddingTop: 8 },
  seg: { flexDirection: 'row', backgroundColor: C.raised, borderRadius: R.control, padding: 4 },
  segB: { flex: 1, height: 36, borderRadius: R.control - 4, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.card },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
