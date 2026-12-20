// Mijn bus: kenteken opzoeken bij de RDW, daarna afmetingen, gewicht en euroklasse aanvullen.
// Wordt gebruikt voor de busroute (TomTom), de verkeersborden en de milieuzones op de kaart.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, Chip, ErrorText, Field, Icon, type IconName } from '../components/ui';
import { BUS_DEFAULT, euroLabel, lookupPlate, n1, plateFmt, plateNorm, removeBus, saveBus, useBuses, type Bus } from '../lib/bus';
import { F, C, FONT, R, T } from '../lib/theme';

const num = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return isFinite(n) ? n : NaN;
};

export default function BusEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { list, ready } = useBuses();
  const bus = id ? list.find((b) => b.id === id) || null : null;
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [info, setInfo] = useState<Partial<Bus>>({});
  const [l, setL] = useState('');
  const [w, setW] = useState('');
  const [h, setH] = useState('');
  const [t, setT] = useState('');
  const [euro, setEuro] = useState<number | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [found, setFound] = useState<string | null>(null);

  // Vul het formulier met wat je eerder opsloeg (of een gewone touringcar).
  useEffect(() => {
    if (!ready) return;
    const b = bus || BUS_DEFAULT;
    setName(bus?.name || '');
    setPlate(b.plate ? plateFmt(b.plate) : '');
    setInfo(bus || {});
    setL(n1(b.l));
    setW(n1(b.w || BUS_DEFAULT.w));
    setH(n1(b.h));
    setT(n1(b.t));
    setEuro(b.euro);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  async function look() {
    Keyboard.dismiss();
    setErr(null);
    setFound(null);
    setBusy(true);
    try {
      const d = await lookupPlate(plate);
      setInfo(d);
      setPlate(plateFmt(d.plate || plate));
      if (d.l) setL(n1(d.l));
      if (d.w) setW(n1(d.w));
      if (d.h) setH(n1(d.h));
      if (d.t) setT(n1(d.t));
      if (d.euro != null) setEuro(d.euro);
      setFound(d.h ? 'Gegevens ingevuld. Controleer ze even.' : 'Gegevens ingevuld. De RDW kent de hoogte niet: vul die zelf in.');
    } catch (e: any) {
      setErr(e?.message || 'Opzoeken lukte niet');
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const b: Bus = { ...info, id: bus?.id, name: name.trim() || undefined, plate: plateNorm(plate) || undefined, l: num(l), w: num(w), h: num(h), t: num(t), euro };
    if (!(b.l >= 6 && b.l <= 25)) return setErr('Vul een lengte in tussen 6 en 25 meter');
    if (!(b.w >= 2 && b.w <= 3)) return setErr('Vul een breedte in tussen 2 en 3 meter');
    if (!(b.h >= 2 && b.h <= 4.6)) return setErr('Vul een hoogte in tussen 2 en 4,6 meter');
    if (!(b.t >= 3 && b.t <= 40)) return setErr('Vul een gewicht in tussen 3 en 40 ton');
    saveBus(b);
    router.back();
  }

  function remove() {
    if (!bus?.id) return;
    const busId = bus.id;
    Alert.alert('Deze bus verwijderen?', list.length > 1 ? 'Je andere bussen blijven bewaard.' : 'De kaart en de route rekenen dan weer met een gewone touringcar.', [
      { text: 'Annuleer', style: 'cancel' },
      {
        text: 'Verwijderen',
        style: 'destructive',
        onPress: () => {
          removeBus(busId);
          router.back();
        },
      },
    ]);
  }

  const facts = ([
    ['bus-outline', [info.make, info.model].filter(Boolean).join(' ')],
    ['people-outline', info.seats ? `${info.seats} zitplaatsen` : ''],
    ['flame-outline', info.fuel || ''],
    ['shield-checkmark-outline', info.apk ? 'APK t/m ' + info.apk : ''],
    ['speedometer-outline', info.tacho ? 'Tachograaf t/m ' + info.tacho : ''],
  ] as [IconName, string][]).filter(([, v]) => !!v);

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <Stack.Screen options={{ title: bus ? 'Bus wijzigen' : 'Bus toevoegen' }} />
      <Text style={T.small}>Met je bus rekent de app de route uit, en zie je op de kaart alleen de borden en milieuzones die voor jou gelden.</Text>

      <Card style={{ gap: 12 }}>
        <Text style={T.label}>Kenteken</Text>
        <View style={st.plate}>
          <View style={st.eu}>
            <Text style={st.euTxt}>NL</Text>
          </View>
          <TextInput
            value={plate}
            onChangeText={(v) => setPlate(v.toUpperCase())}
            onSubmitEditing={look}
            placeholder="BX-123-Z"
            placeholderTextColor="rgba(16,24,40,0.35)"
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="search"
            maxLength={10}
            style={st.plateInput}
            accessibilityLabel="Kenteken"
          />
        </View>
        <Button title="Opzoeken bij de RDW" icon="search" busy={busy} disabled={plateNorm(plate).length < 4} onPress={look} />
        {found && (
          <View style={st.note}>
            <Icon name="checkmark-circle" size={16} color={C.ok} />
            <Text style={[T.small, { flex: 1, color: C.ink }]}>{found}</Text>
          </View>
        )}
        {facts.length > 0 && (
          <View style={{ gap: 6 }}>
            {facts.map(([ic, v]) => (
              <View key={ic} style={st.fact}>
                <Icon name={ic} size={15} color={C.ink2} />
                <Text style={[T.small, { flex: 1 }]} numberOfLines={1}>{v}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <Card style={{ gap: 12 }}>
        <Field label="Naam (mag leeg)" value={name} onChangeText={setName} placeholder="Bijv. Bus 12 of De dubbeldekker" maxLength={30} />
      </Card>

      <Card style={{ gap: 12 }}>
        <Text style={T.h3}>Afmetingen en gewicht</Text>
        <View style={st.two}>
          <View style={{ flex: 1 }}>
            <Field label="Lengte (m)" value={l} onChangeText={setL} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Breedte (m)" value={w} onChangeText={setW} keyboardType="decimal-pad" />
          </View>
        </View>
        <View style={st.two}>
          <View style={{ flex: 1 }}>
            <Field label="Hoogte (m)" value={h} onChangeText={setH} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Max. gewicht (t)" value={t} onChangeText={setT} keyboardType="decimal-pad" />
          </View>
        </View>
        <Text style={T.meta}>Touringcars zijn meestal 3,6 tot 3,9 meter hoog, dubbeldekkers rond de 4 meter. Neem bij twijfel de hoogste waarde.</Text>
      </Card>

      <Card style={{ gap: 12 }}>
        <Text style={T.h3}>Euroklasse</Text>
        <View style={st.chips}>
          {[3, 4, 5, 6, 0].map((e) => (
            <Chip key={e} label={euroLabel(e)} on={euro === e} onPress={() => setEuro(e)} soft />
          ))}
        </View>
        <Text style={T.meta}>Voor de milieuzones. In de paarse milieuzones mogen dieselbussen vanaf Euro 6 meestal zonder ontheffing in.</Text>
      </Card>

      <ErrorText text={err} />
      <Button title="Opslaan" onPress={save} />
      {bus && <Button kind="ghost" title="Bus verwijderen" onPress={remove} />}
      <Text style={[T.meta, { textAlign: 'center' }]}>Kentekengegevens: RDW open data. Alleen op dit toestel bewaard.</Text>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  plate: { flexDirection: 'row', height: 60, borderRadius: 10, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: '#F5C400', borderWidth: 2, borderColor: '#101828' },
  eu: { width: 36, backgroundColor: '#1F3E9E', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 8 },
  euTxt: { ...F.sb, fontSize: 13, color: C.white },
  plateInput: { flex: 1, ...F.sb, fontSize: 24, letterSpacing: 1, color: '#101828', textAlign: 'center', paddingHorizontal: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E8F6EC', borderRadius: R.tag, paddingHorizontal: 10, paddingVertical: 8 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  two: { flexDirection: 'row', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
