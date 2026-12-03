// Voorziening maken of bewerken (beheerders).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, ErrorText, Field, Icon } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { setDoc } from '../../lib/db';
import { SVC } from '../../lib/domain';
import { FAC_ICONS, SVC_BASE, useSettings } from '../../lib/settings';
import { C, R, T } from '../../lib/theme';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default function FacEditor() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const { isMod } = useAuth();
  const { facDocs } = useSettings();
  const doc = key ? facDocs[key] : undefined;
  const iconKeyOf = (ion?: string) => Object.keys(FAC_ICONS).find((k) => FAC_ICONS[k] === ion);
  const [label, setLabel] = useState(key ? doc?.label || SVC[key]?.[0] || SVC_BASE[key]?.[0] || '' : '');
  const [icon, setIcon] = useState<string>((doc?.icon && FAC_ICONS[doc.icon] ? doc.icon : iconKeyOf(key ? SVC[key]?.[1] || SVC_BASE[key]?.[1] : undefined)) || 'i-pin');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!isMod) return null;

  async function save() {
    const l = label.trim();
    if (!l) return setErr('Geef een naam');
    let k = key;
    if (!k) {
      k = norm(l).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'v' + Date.now().toString(36);
      if (SVC[k] || SVC_BASE[k] || facDocs[k]) k += '-' + Date.now().toString(36).slice(-3);
    }
    setBusy(true);
    try {
      await setDoc('facilities/' + k, { ...(facDocs[k] || {}), label: l, icon, hidden: false, ...(key ? {} : { order: Object.keys(SVC).length }) });
      router.back();
    } catch {
      setBusy(false);
      Alert.alert('Opslaan lukte niet');
    }
  }

  return (
    <ScrollView keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen
        options={{
          title: key ? 'Voorziening bewerken' : 'Nieuwe voorziening',
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8}>
              <Text style={[T.body, { color: C.accentText }]}>Annuleer</Text>
            </Pressable>
          ),
        }}
      />
      <Field label="Naam" value={label} onChangeText={setLabel} maxLength={40} placeholder="Bijv. Fietsenstalling" />
      <View style={{ gap: 8 }}>
        <Text style={T.label}>Icoon</Text>
        <View style={st.grid}>
          {Object.entries(FAC_ICONS).map(([k, ion]) => (
            <Pressable key={k} onPress={() => setIcon(k)} style={[st.ic, icon === k && st.on]} accessibilityRole="button" accessibilityState={{ selected: icon === k }}>
              <Icon name={ion} size={20} color={icon === k ? C.accentText : C.ink2} />
            </Pressable>
          ))}
        </View>
      </View>
      <ErrorText text={err} />
      <Button title="Opslaan" onPress={save} busy={busy} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ic: { width: 48, height: 48, borderRadius: R.control, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  on: { borderColor: C.accent, backgroundColor: C.accentSoft },
});
