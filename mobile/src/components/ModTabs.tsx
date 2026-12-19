// Extra beheerstabbladen: parkings, categorieën, Pro, push, voorzieningen en advertenties.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useCats, type Cat } from '../lib/cats';
import { getCollection, setDoc, useCollection } from '../lib/db';
import { ago, plural, SVC } from '../lib/domain';
import { setPro } from '../lib/modActions';
import { sendPush } from '../lib/notify';
import { useParkings } from '../lib/parkings';
import { euro, FAC_ICONS, SVC_BASE, useSettings, type ProSettings } from '../lib/settings';
import { C, R, T } from '../lib/theme';
import { testKey } from '../lib/tomtom';
import { Avatar, Button, Card, Chip, Empty, ErrorText, Field, Icon, Tag } from './ui';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- parkings ---------- */
export function ModParkings() {
  const { parkings } = useParkings();
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const n = norm(q.trim());
    const l = parkings.filter((p) => !n || norm(p.name + ' ' + (p.city || '')).includes(n));
    return l.sort((a, b) => a.name.localeCompare(b.name, 'nl'));
  }, [parkings, q]);
  return (
    <View style={{ gap: 12 }}>
      <Text style={T.small}>Wijzigingen die je hier maakt, staan direct live. Een nieuwe plek prik je op de kaart.</Text>
      <Button small title="Nieuwe parking" icon="add" onPress={() => router.push('/parking/edit')} style={{ alignSelf: 'flex-start' }} />
      <Field value={q} onChangeText={setQ} placeholder={`Zoek parking of plaats (${parkings.length})`} autoCorrect={false} clearButtonMode="while-editing" />
      <Card style={{ paddingVertical: 4 }}>
        {shown.slice(0, 80).map((p, i) => (
          <Pressable
            key={p.id}
            onPress={() => router.push({ pathname: '/parking/edit', params: { id: p.id } })}
            style={({ pressed }) => [st.row, i > 0 && st.sep, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityHint="Bewerk deze parking"
          >
            <View style={{ flex: 1 }}>
              <Text style={T.bodyM} numberOfLines={1}>{p.name}</Text>
              <Text style={T.meta} numberOfLines={1}>{[p.city, p.spots ? p.spots + ' plekken' : null].filter(Boolean).join(' · ')}</Text>
            </View>
            <Icon name="create-outline" size={16} />
          </Pressable>
        ))}
        {shown.length > 80 && <Text style={[T.meta, { paddingVertical: 12 }]}>Nog {shown.length - 80} meer. Zoek om ze te vinden.</Text>}
        {!shown.length && <Text style={[T.small, { paddingVertical: 12 }]}>Geen parking gevonden</Text>}
      </Card>
    </View>
  );
}

/* ---------- categorieën ---------- */
async function saveCats(list: Cat[]) {
  for (const [i, c] of list.entries()) {
    await setDoc('categories/' + c.id, { t: c.t, d: c.d || '', emoji: c.emoji || '', ic: c.ic || '', order: i, deleted: !!c.deleted });
  }
}

export function ModCats() {
  const { cats } = useCats();
  const [edit, setEdit] = useState<string | null>(null);
  const [t, setT] = useState('');
  const [d, setD] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const open = (c?: Cat) => {
    setEdit(c ? c.id : 'new');
    setT(c?.t || '');
    setD(c?.d || '');
    setErr(null);
  };
  const wrap = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      Alert.alert('Opslaan lukte niet');
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    if (!t.trim()) return setErr('Vul een naam in');
    const list = cats.map((c) => ({ ...c }));
    if (edit === 'new') list.push({ id: 'c' + Date.now().toString(36), t: t.trim(), d: d.trim(), ic: 'chatbubble-outline', hue: 220, emoji: '' } as Cat);
    else Object.assign(list.find((c) => c.id === edit)!, { t: t.trim(), d: d.trim() });
    wrap(async () => {
      await saveCats(list);
      setEdit(null);
    });
  };
  const move = (i: number, dir: -1 | 1) => {
    const list = cats.map((c) => ({ ...c }));
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    wrap(() => saveCats(list));
  };
  const remove = (c: Cat) =>
    wrap(async () => {
      const used = await getCollection('posts', { where: [['cat', c.id]], limit: 1 });
      if (used.length) {
        Alert.alert('Deze categorie heeft nog berichten', 'Verplaats die eerst naar een andere categorie.');
        return;
      }
      Alert.alert(`“${c.t}” verwijderen?`, undefined, [
        { text: 'Annuleer', style: 'cancel' },
        { text: 'Verwijder', style: 'destructive', onPress: () => wrap(() => saveCats(cats.map((x) => (x.id === c.id ? { ...x, deleted: true } : x)))) },
      ]);
    });

  const editor = (
    <Card style={{ gap: 12 }}>
      <Text style={T.bodyM}>{edit === 'new' ? 'Nieuwe categorie' : 'Categorie bewerken'}</Text>
      <Field label="Naam" value={t} onChangeText={setT} maxLength={40} placeholder="Bijv. Veerdiensten" />
      <Field label="Omschrijving" value={d} onChangeText={setD} maxLength={80} placeholder="Korte omschrijving" />
      <ErrorText text={err} />
      <View style={st.btns}>
        <Button small title="Opslaan" busy={busy} onPress={submit} />
        <Button small kind="soft" title="Annuleer" onPress={() => setEdit(null)} />
      </View>
    </Card>
  );

  return (
    <View style={{ gap: 12 }}>
      <Text style={T.small}>De volgorde hier is de volgorde in de community.</Text>
      {edit === 'new' ? editor : <Button small title="Categorie" icon="add" onPress={() => open()} style={{ alignSelf: 'flex-start' }} />}
      {edit && edit !== 'new' && editor}
      <Card style={{ paddingVertical: 4 }}>
        {cats.map((c, i) => (
          <View key={c.id} style={[st.row, i > 0 && st.sep]}>
            <View style={{ flex: 1 }}>
              <Text style={T.bodyM} numberOfLines={1}>{c.t}</Text>
              {!!c.d && <Text style={T.meta} numberOfLines={1}>{c.d}</Text>}
            </View>
            <IconBtn name="chevron-up" label="Omhoog" disabled={i === 0 || busy} onPress={() => move(i, -1)} />
            <IconBtn name="chevron-down" label="Omlaag" disabled={i === cats.length - 1 || busy} onPress={() => move(i, 1)} />
            <IconBtn name="create-outline" label="Bewerk" onPress={() => open(c)} />
            <IconBtn name="trash-outline" label="Verwijder" disabled={busy} onPress={() => remove(c)} />
          </View>
        ))}
      </Card>
    </View>
  );
}

function IconBtn({ name, label, onPress, disabled }: { name: any; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={4} style={[st.ib, disabled && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={name} size={18} color={C.ink2} />
    </Pressable>
  );
}

/* ---------- pro ---------- */
function Money({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [s, setS] = useState(String(value).replace('.', ','));
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={T.label}>{label}</Text>
      <TextInput
        value={s}
        onChangeText={(v) => {
          setS(v);
          onChange(parseFloat(v.replace(',', '.')) || 0);
        }}
        keyboardType="decimal-pad"
        style={st.input}
      />
    </View>
  );
}

export function ModPro() {
  const { uid, nameOf } = useAuth();
  const { pro } = useSettings();
  const { docs: proDocs } = useCollection<{ until?: number; plan?: string; at?: number }>('pro');
  const [d, setD] = useState<ProSettings>(() => JSON.parse(JSON.stringify(pro)));
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const sale = (p: Partial<ProSettings['sale']>) => setD({ ...d, sale: { ...d.sale, ...p } });

  async function save() {
    if (d.monthly <= 0 || d.yearly <= 0) return setErr('Vul geldige prijzen in');
    if (d.sale.until && !/^\d{4}-\d{2}-\d{2}$/.test(d.sale.until)) return setErr('Schrijf de datum als jjjj-mm-dd');
    setErr(null);
    setBusy('save');
    try {
      await setDoc('settings/pro', d);
      Alert.alert('Pro-instellingen opgeslagen');
    } catch {
      setErr('Opslaan lukte niet');
    } finally {
      setBusy(null);
    }
  }

  const users = proDocs.filter((p) => !p.until || p.until > Date.now());
  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 12 }}>
        <Text style={T.bodyM}>Prijzen</Text>
        <View style={st.two}>
          <Money label="Per maand (€)" value={d.monthly} onChange={(n) => setD({ ...d, monthly: n })} />
          <Money label="Per jaar (€)" value={d.yearly} onChange={(n) => setD({ ...d, yearly: n })} />
        </View>
        <View style={st.row2}>
          <Text style={[T.body, { flex: 1 }]}>Korting actief</Text>
          <Switch value={d.sale.active} onValueChange={(v) => sale({ active: v })} trackColor={{ true: C.accent }} />
        </View>
        <View style={st.two}>
          <Money label="Actieprijs per maand (€)" value={d.sale.monthly} onChange={(n) => sale({ monthly: n })} />
          <Money label="Actieprijs per jaar (€)" value={d.sale.yearly} onChange={(n) => sale({ yearly: n })} />
        </View>
        <View style={st.two}>
          <View style={{ flex: 1 }}>
            <Field label="Naam van de actie" value={d.sale.label} onChangeText={(v) => sale({ label: v })} maxLength={30} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Geldig t/m" value={d.sale.until} onChangeText={(v) => sale({ until: v })} placeholder="2026-12-31" keyboardType="numbers-and-punctuation" />
          </View>
        </View>
        <ErrorText text={err} />
        <Button title="Opslaan" busy={busy === 'save'} onPress={save} />
      </Card>

      <Text style={T.h3}>{plural(users.length, 'Pro-gebruiker', 'Pro-gebruikers')}</Text>
      {!users.length && <Empty icon="star-outline" text="Nog niemand heeft Pro" />}
      {!!users.length && (
        <Card style={{ paddingVertical: 4 }}>
          {users.map((p, i) => (
            <View key={p.id} style={[st.row, i > 0 && st.sep]}>
              <Avatar id={p.id} size={36} />
              <Pressable style={{ flex: 1 }} onPress={() => router.push(`/user/${p.id}`)}>
                <Text style={T.bodyM} numberOfLines={1}>{nameOf(p.id)}</Text>
                <Text style={T.meta} numberOfLines={1}>
                  {[p.plan === 'manual' ? 'Handmatig' : p.plan, p.until ? 't/m ' + new Date(p.until).toLocaleDateString('nl-NL') : 'Geen einddatum'].filter(Boolean).join(' · ')}
                </Text>
              </Pressable>
              <Button
                small
                kind="soft"
                title="Intrekken"
                busy={busy === p.id}
                onPress={async () => {
                  setBusy(p.id);
                  await setPro(uid!, p.id, false).catch(() => Alert.alert('Intrekken lukte niet'));
                  setBusy(null);
                }}
              />
            </View>
          ))}
        </Card>
      )}
      <Text style={T.meta}>Pro geven doe je op iemands profiel. Prijzen nu: {euro(pro.monthly)} per maand, {euro(pro.yearly)} per jaar.</Text>
    </View>
  );
}

/* ---------- push ---------- */
const PUSH_TO: [string, string][] = [
  ['/', 'De app'],
  ['/?open=tab:commView', 'Community'],
  ['/?open=tab:newsTab', 'Nieuws'],
  ['/?open=tab:mapView', 'Kaart'],
];

export function ModPush() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('/');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { docs: log } = useCollection<{ title: string; body: string; at: number; sent?: number }>('pushlog', { orderBy: 'at', dir: 'desc', limit: 10 });

  function send() {
    if (!title.trim() || !body.trim()) return setErr('Vul een titel en een bericht in');
    setErr(null);
    Alert.alert('Naar iedereen versturen?', 'Iedereen die meldingen van BusConnect heeft aangezet krijgt dit bericht.', [
      { text: 'Annuleer', style: 'cancel' },
      {
        text: 'Versturen',
        onPress: async () => {
          setBusy(true);
          const r: any = await sendPush({ broadcast: { title: title.trim(), body: body.trim(), url } }).catch(() => null);
          setBusy(false);
          if (!r || r.error) return setErr('Versturen lukte niet: ' + ((r && r.error) || 'geen verbinding'));
          setTitle('');
          setBody('');
          Alert.alert('Verstuurd', `Naar ${plural(r.sent || 0, 'apparaat', 'apparaten')}`);
        },
      },
    ]);
  }

  return (
    <View style={{ gap: 12 }}>
      <Text style={T.small}>Stuur een melding naar iedereen die meldingen van BusConnect heeft aangezet.</Text>
      <Card style={{ gap: 12 }}>
        <Field label="Titel" value={title} onChangeText={setTitle} maxLength={60} placeholder="Bijv. Nieuwe busparkings in Utrecht" />
        <Field label="Bericht" value={body} onChangeText={setBody} maxLength={180} multiline placeholder="Korte tekst, maximaal 180 tekens" style={{ minHeight: 80 }} />
        <Text style={T.label}>Bij tikken openen</Text>
        <View style={st.btns}>
          {PUSH_TO.map(([u, t]) => (
            <Chip key={u} label={t} on={url === u} onPress={() => setUrl(u)} />
          ))}
        </View>
        <ErrorText text={err} />
        <Button title="Versturen naar iedereen" icon="notifications-outline" busy={busy} onPress={send} />
      </Card>
      {!!log.length && (
        <>
          <Text style={T.h3}>Laatst verstuurd</Text>
          <Card style={{ paddingVertical: 4 }}>
            {log.map((l, i) => (
              <View key={l.id} style={[st.row, i > 0 && st.sep]}>
                <View style={{ flex: 1 }}>
                  <Text style={T.bodyM} numberOfLines={1}>{l.title}</Text>
                  <Text style={T.meta} numberOfLines={2}>{[l.body, ago(l.at), plural(l.sent || 0, 'apparaat', 'apparaten')].join(' · ')}</Text>
                </View>
              </View>
            ))}
          </Card>
        </>
      )}
    </View>
  );
}

/* ---------- voorzieningen ---------- */
export function ModFac() {
  const { facDocs } = useSettings();
  const { parkings } = useParkings();
  const [busy, setBusy] = useState<string | null>(null);
  const keys = [...new Set([...Object.keys(SVC), ...Object.keys(SVC_BASE), ...Object.keys(facDocs)])];
  const toggle = async (k: string, hide: boolean) => {
    setBusy(k);
    await setDoc('facilities/' + k, { ...(facDocs[k] || {}), hidden: hide }).catch(() => Alert.alert('Opslaan lukte niet'));
    setBusy(null);
  };
  return (
    <View style={{ gap: 12 }}>
      <Text style={T.small}>Alle voorzieningen die bij een parkeerplek kunnen horen. Gebruikers kiezen hieruit bij een wijziging of nieuwe plek.</Text>
      <Button small title="Nieuwe voorziening" icon="add" onPress={() => router.push('/mod/fac')} style={{ alignSelf: 'flex-start' }} />
      <Card style={{ paddingVertical: 4 }}>
        {keys.map((k, i) => {
          const on = !!SVC[k];
          const d = facDocs[k];
          const label = on ? SVC[k][0] : d?.label || SVC_BASE[k]?.[0] || k;
          const ic = on ? SVC[k][1] : (d?.icon && FAC_ICONS[d.icon]) || SVC_BASE[k]?.[1] || 'location-outline';
          const n = parkings.filter((p) => (p.svc || []).includes(k)).length;
          return (
            <View key={k} style={[st.row, i > 0 && st.sep, !on && { opacity: 0.55 }]}>
              <Icon name={ic} size={18} color={C.ink2} />
              <View style={{ flex: 1 }}>
                <Text style={T.bodyM} numberOfLines={1}>{label}</Text>
                <Text style={T.meta}>{plural(n, 'plek', 'plekken') + (on ? '' : ' · verborgen')}</Text>
              </View>
              <IconBtn name="create-outline" label="Bewerk" onPress={() => router.push({ pathname: '/mod/fac', params: { key: k } })} />
              <Button small kind="soft" title={on ? 'Verbergen' : 'Tonen'} busy={busy === k} onPress={() => toggle(k, on)} />
            </View>
          );
        })}
      </Card>
    </View>
  );
}

/* ---------- advertenties ---------- */
export function ModAdsLink() {
  const { ads } = useSettings();
  const active = ads.filter((a) => a.active !== false).length;
  return (
    <View style={{ gap: 12 }}>
      <Text style={T.small}>{plural(ads.length, 'advertentie', 'advertenties')}, waarvan {active} actief.</Text>
      <Button title="Advertenties beheren" icon="megaphone-outline" onPress={() => router.push('/mod/ads')} />
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  two: { flexDirection: 'row', gap: 12 },
  ib: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  input: { ...T.body, height: 44, borderRadius: R.control, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 12, color: C.ink },
});

/* ---------- welkomstwizard ---------- */
export function ModWelcome() {
  const { welcome } = useSettings();
  const [slides, setSlides] = useState(welcome);
  const [busy, setBusy] = useState(false);
  const set = (i: number, k: 'title' | 'text', v: string) => setSlides(slides.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  async function save() {
    setBusy(true);
    try {
      await setDoc('settings/welcome', { slides: slides.map((s) => ({ title: s.title.trim(), text: s.text.trim() })) });
      Alert.alert('Opgeslagen', 'Nieuwe gebruikers zien deze tekst bij hun eerste keer inloggen.');
    } catch {
      Alert.alert('Opslaan lukte niet');
    }
    setBusy(false);
  }
  return (
    <View style={{ gap: 16 }}>
      <Text style={T.small}>Wie voor het eerst inlogt, ziet drie schermen met uitleg. Laat een veld leeg om de standaardtekst te gebruiken.</Text>
      {slides.map((s, i) => (
        <Card key={i} style={{ gap: 12 }}>
          <Text style={T.h3}>{`Scherm ${i + 1}`}</Text>
          <Field label="Titel" value={s.title} onChangeText={(v) => set(i, 'title', v)} maxLength={60} />
          <Field label="Tekst" value={s.text} onChangeText={(v) => set(i, 'text', v)} multiline maxLength={400} />
        </Card>
      ))}
      <Button title="Opslaan" icon="checkmark" busy={busy} onPress={save} />
      <Button title="Bekijk de wizard" kind="soft" icon="eye-outline" onPress={() => router.push('/welcome')} />
    </View>
  );
}

/* ---------- functies op het profiel ---------- */
export function ModRoles() {
  const { roles } = useSettings();
  const [list, setList] = useState(roles);
  const [nu, setNu] = useState('');
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(list) !== JSON.stringify(roles);
  function add() {
    const t = nu.trim();
    if (!t || list.some((r) => r.toLowerCase() === t.toLowerCase())) return setNu('');
    setList([...list, t]);
    setNu('');
  }
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const l = [...list];
    [l[i], l[j]] = [l[j], l[i]];
    setList(l);
  };
  async function save() {
    if (!list.length) return Alert.alert('Minstens één functie nodig');
    setBusy(true);
    try {
      await setDoc('settings/roles', { list });
    } catch {
      Alert.alert('Opslaan lukte niet');
    }
    setBusy(false);
  }
  return (
    <View style={{ gap: 16 }}>
      <Text style={T.small}>Deze functies kiezen gebruikers bij registratie en op hun profiel. Wie een weggehaalde functie al had, houdt die.</Text>
      <Card style={{ paddingVertical: 4 }}>
        {list.map((r, i) => (
          <View key={r} style={[st.row, i > 0 && st.sep]}>
            <Text style={[T.body, { flex: 1 }]}>{r}</Text>
            <Pressable onPress={() => move(i, -1)} hitSlop={6} accessibilityLabel={'Omhoog: ' + r} style={{ padding: 4 }}>
              <Icon name="chevron-up" color={i ? C.ink2 : C.line} />
            </Pressable>
            <Pressable onPress={() => move(i, 1)} hitSlop={6} accessibilityLabel={'Omlaag: ' + r} style={{ padding: 4 }}>
              <Icon name="chevron-down" color={i < list.length - 1 ? C.ink2 : C.line} />
            </Pressable>
            <Pressable onPress={() => setList(list.filter((x) => x !== r))} hitSlop={6} accessibilityLabel={'Verwijder ' + r} style={{ padding: 4 }}>
              <Icon name="trash-outline" color={C.danger} />
            </Pressable>
          </View>
        ))}
      </Card>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field label="Nieuwe functie" value={nu} onChangeText={setNu} placeholder="Bijvoorbeeld Kantoor" onSubmitEditing={add} returnKeyType="done" />
        </View>
        <Button title="Voeg toe" kind="soft" icon="add" onPress={add} disabled={!nu.trim()} />
      </View>
      <Button title="Opslaan" icon="checkmark" busy={busy} disabled={!dirty} onPress={save} />
    </View>
  );
}

/* ---------- koppelingen: TomTom, NDW, RDW ---------- */
export function ModLinks() {
  const { tomtomKey } = useSettings();
  const [key, setKey] = useState(tomtomKey);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  async function save() {
    const k = key.trim();
    setBusy(true);
    setMsg(null);
    try {
      if (k) await testKey(k);
      await setDoc('settings/tomtom', { key: k });
      setMsg({ ok: true, t: k ? 'Opgeslagen en getest: de sleutel werkt' : 'Sleutel verwijderd' });
    } catch (e: any) {
      setMsg({ ok: false, t: e?.message || 'Opslaan lukte niet' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 12 }}>
        <View style={st.row2}>
          <Text style={[T.bodyM, { flex: 1 }]}>TomTom</Text>
          <Tag text={tomtomKey ? 'Gekoppeld' : 'Niet gekoppeld'} tone={tomtomKey ? 'accent' : 'neutral'} />
        </View>
        <Text style={T.small}>Voor de busroute, ‘Waar kom ik nog?’ en verkeersmeldingen op de kaart. Maak gratis een sleutel aan op developer.tomtom.com en plak die hier.</Text>
        <Field value={key} onChangeText={setKey} placeholder="TomTom API-sleutel" autoCapitalize="none" autoCorrect={false} />
        {msg && <Text style={[T.small, { color: msg.ok ? C.ok : C.danger }]}>{msg.t}</Text>}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Testen en opslaan" busy={busy} onPress={save} style={{ flex: 1 }} />
          <Button kind="soft" title="Sleutel aanmaken" onPress={() => Linking.openURL('https://developer.tomtom.com/user/register')} />
        </View>
        <Text style={T.meta}>Iedereen die de app gebruikt kan de sleutel uitlezen. Gebruik daarom het gratis abonnement zonder betaalkaart: dan stopt TomTom bij de daglimiet in plaats van te factureren.</Text>
      </Card>
      <Card style={{ gap: 6 }}>
        <View style={st.row2}>
          <Text style={[T.bodyM, { flex: 1 }]}>NDW</Text>
          <Tag text="Altijd aan" tone="accent" />
        </View>
        <Text style={T.small}>Milieuzones en verkeersborden voor doorrijhoogte, gewicht en lengte. Open data via de website, geen sleutel nodig.</Text>
      </Card>
      <Card style={{ gap: 6 }}>
        <View style={st.row2}>
          <Text style={[T.bodyM, { flex: 1 }]}>RDW</Text>
          <Tag text="Altijd aan" tone="accent" />
        </View>
        <Text style={T.small}>Kentekengegevens voor Mijn bus: lengte, breedte, gewicht en euroklasse. Open data, geen sleutel nodig.</Text>
      </Card>
    </View>
  );
}
