// Moderatie (alleen voor beheerders): actiepunten, gebruikers, bedrijven en blokkades.
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell } from '../../components/Bell';
import { useTabOverlap } from '../../lib/tabbar';
import { CompanyLogo } from '../../components/Company';
import { Hero } from '../../components/Hero';
import { ModAdsLink, ModCats, ModFac, ModParkings, ModPro, ModPush, ModRoles, ModWelcome } from '../../components/ModTabs';
import { Avatar, Button, Card, Chip, Empty, Field, Icon, ON, Plate, TabTitle, Tag } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { ckey, matches, useCompanies } from '../../lib/companies';
import { ago, COUNTRIES_NL, plural, SVC } from '../../lib/domain';
import {
  approveClosure,
  approveParkingSub,
  banUser,
  dismissReport,
  FIELD_NL,
  publishNewsSub,
  rejectClosure,
  reviewSub,
  setEditor,
  setPro,
  subKind,
  useModQueue,
} from '../../lib/modActions';
import { useParkings } from '../../lib/parkings';
import { C, FONT, R, T } from '../../lib/theme';

type Tab = 'acts' | 'users' | 'cos' | 'bans' | 'parks' | 'cats' | 'pro' | 'push' | 'fac' | 'ads' | 'welkom' | 'roles';

export default function ModerationRoute() {
  return <Moderation />;
}

export function Moderation({ inTab }: { inTab?: boolean }) {
  const insets = useSafeAreaInsets();
  const bar = useTabOverlap();
  const { isMod, ready } = useAuth();
  const [tab, setTab] = useState<Tab>('acts');
  const q = useModQueue();

  if (!ready) return null;
  if (!isMod) return <Empty icon="lock-closed-outline" text="Alleen beheerders kunnen dit zien" />;

  return (
    <ScrollView onLayout={bar.onLayout} style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingTop: inTab ? 0 : 16, gap: 16, paddingBottom: inTab ? bar.overlap + 24 : 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      {inTab ? (
        <Hero title="Beheer" sub="Meldingen, inzendingen en instellingen" right={<Bell />} />
      ) : (
        <Stack.Screen options={{ title: 'Beheer' }} />
      )}
      <Pressable onPress={() => setTab('acts')} accessibilityRole="button" style={({ pressed }) => pressed && { opacity: 0.92 }}>
        <Plate tone="mod" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 20 }}>
          <Text style={[st.big, ON.ink]}>{q.count}</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[T.bodyM, ON.ink]}>{q.count === 1 ? 'actiepunt open' : 'actiepunten open'}</Text>
            <Text style={[T.small, ON.ink2]} numberOfLines={2}>
              {q.count
                ? [q.reports.length && plural(q.reports.length, 'melding', 'meldingen'), q.pending.length && plural(q.pending.length, 'inzending', 'inzendingen'), q.perm.length && plural(q.perm.length, 'sluiting', 'sluitingen')].filter(Boolean).join(' · ')
                : 'Alles is afgehandeld'}
            </Text>
          </View>
        </Plate>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ marginHorizontal: -16, flexGrow: 0 }}>
        {(
          [
            ['acts', 'Actiepunten' + (q.count ? ` (${q.count})` : '')],
            ['users', 'Gebruikers'],
            ['cos', 'Bedrijven'],
            ['parks', 'Parkings'],
            ['cats', 'Categorieën'],
            ['fac', 'Voorzieningen'],
            ['pro', 'Pro'],
            ['push', 'Push'],
            ['ads', 'Advertenties'],
            ['welkom', 'Welkom'],
            ['roles', 'Functies'],
            ['bans', 'Geblokkeerd'],
          ] as [Tab, string][]
        ).map(([k, t]) => (
          <Chip key={k} label={t} on={tab === k} onPress={() => setTab(k)} />
        ))}
      </ScrollView>
      {tab === 'acts' && <Actions q={q} />}
      {tab === 'users' && <Users />}
      {tab === 'cos' && <Cos />}
      {tab === 'bans' && <Bans />}
      {tab === 'parks' && <ModParkings />}
      {tab === 'cats' && <ModCats />}
      {tab === 'fac' && <ModFac />}
      {tab === 'pro' && <ModPro />}
      {tab === 'push' && <ModPush />}
      {tab === 'ads' && <ModAdsLink />}
      {tab === 'welkom' && <ModWelcome />}
      {tab === 'roles' && <ModRoles />}
    </ScrollView>
  );
}

function useRun() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } catch {
      Alert.alert('Opslaan lukte niet', 'Controleer je verbinding en probeer het opnieuw.');
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

function confirmReject(what: string, onYes: () => void) {
  Alert.alert(`${what} afwijzen?`, undefined, [
    { text: 'Annuleer', style: 'cancel' },
    { text: 'Afwijzen', style: 'destructive', onPress: onYes },
  ]);
}

/* ---------- actiepunten ---------- */
function Actions({ q }: { q: ReturnType<typeof useModQueue> }) {
  const { uid, nameOf, profiles } = useAuth();
  const { byId } = useParkings();
  const { save } = useCompanies();
  const { busy, run } = useRun();

  if (!q.count) return <Empty loading={q.loading} icon="checkmark-done-outline" text="Alles is afgehandeld" />;

  return (
    <View style={{ gap: 12 }}>
      <Text style={T.small}>{plural(q.count, 'actiepunt', 'actiepunten')} om af te handelen</Text>

      {q.reports.map((r) => (
        <Card key={'r' + r.id} style={{ gap: 8 }}>
          <View style={st.head}>
            <Tag text={'Melding: ' + r.reason} tone="danger" />
            <Text style={T.meta}>{ago(r.createdAt)}</Text>
          </View>
          <Text style={T.small}>
            {(r.hangout ? 'In de Hangout' : `In “${r.postTitle || '?'}”`) + ` · bericht van ${nameOf(r.author)} · gemeld door ${nameOf(r.by)}`}
          </Text>
          {!!r.excerpt && <Text style={st.quote}>“{r.excerpt}”</Text>}
          <View style={st.btns}>
            {!!r.postId && <Button small kind="soft" title="Bekijk" onPress={() => router.push(`/post/${r.postId}`)} />}
            {!!r.newsId && <Button small kind="soft" title="Bekijk" onPress={() => router.push(`/news/${r.newsId}`)} />}
            <Button small kind="soft" title="Profiel" onPress={() => router.push(`/user/${r.author}`)} />
            <Button small title="Afhandelen" icon="checkmark" busy={busy === 'r' + r.id} onPress={() => run('r' + r.id, () => dismissReport(r.id))} />
          </View>
        </Card>
      ))}

      {q.perm.map((c) => {
        const p = byId(c.id);
        return (
          <Card key={'c' + c.id} style={{ gap: 8 }}>
            <View style={st.head}>
              <Tag text="Permanent gesloten" tone="danger" />
              <Text style={T.meta}>{ago(c.at)}</Text>
            </View>
            <Text style={T.h3}>{p?.name || 'Parking'}</Text>
            <Text style={T.small}>{[[c.reason, c.note].filter(Boolean).join(' – '), c.by && 'gemeld door ' + nameOf(c.by)].filter(Boolean).join(' · ')}</Text>
            <View style={st.btns}>
              {p && <Button small kind="soft" title="Bekijk" onPress={() => router.push(`/parking/${p.id}`)} />}
              <Button small title="Bevestigen" icon="checkmark" busy={busy === 'c' + c.id} onPress={() => run('c' + c.id, () => approveClosure(c.id, c))} />
              <Button small kind="danger" title="Afwijzen" onPress={() => confirmReject('Melding', () => run('c' + c.id, () => rejectClosure(c.id)))} />
            </View>
          </Card>
        );
      })}

      {q.pending.map((s) => {
        const key = 's' + s.id;
        const reject = () => confirmReject(subKind(s), () => run(key, () => reviewSub(uid!, s, 'rejected')));
        if (s.kind === 'company') {
          const name = s.data?.name || '';
          const n = Object.values(profiles).filter((p) => ckey(p.company) === ckey(name)).length;
          const approve = () => run(key, async () => {
            await save(name, { name, deleted: false });
            await reviewSub(uid!, s, 'approved');
          });
          return (
            <Card key={key} style={{ gap: 8 }}>
              <View style={st.head}>
                <Tag text="Nieuw bedrijf" />
                <Text style={T.meta}>{ago(s.createdAt)}</Text>
              </View>
              <View style={st.row}>
                <CompanyLogo name={name} size={32} />
                <Text style={[T.h3, { flex: 1 }]}>{name}</Text>
              </View>
              <Text style={T.small}>Aangevraagd door {nameOf(s.by)}{n > 1 ? ` · ${n} collega’s vullen dit in` : ''}</Text>
              <View style={st.btns}>
                <Button small title="Goedkeuren" icon="checkmark" busy={busy === key} onPress={approve} />
                <Button
                  small
                  kind="soft"
                  title="Goedkeuren en aanvullen"
                  onPress={() => run(key, async () => {
                    await save(name, { name, deleted: false });
                    await reviewSub(uid!, s, 'approved');
                    router.push({ pathname: '/mod/company', params: { name } });
                  })}
                />
                <Button small kind="danger" title="Afwijzen" onPress={reject} />
              </View>
            </Card>
          );
        }
        const d = s.data || {};
        if (s.kind === 'wiki') {
          return (
            <Card key={key} style={{ gap: 8 }}>
              <View style={st.head}>
                <Tag text={subKind(s)} />
                <Text style={T.meta}>{ago(s.createdAt)}</Text>
              </View>
              <Text style={T.h3}>{d.title || s.parkingName}</Text>
              <Text style={T.small}>Van {nameOf(s.by)}</Text>
              {!!s.note && <Text style={st.quote}>{s.note}</Text>}
              <View style={st.btns}>
                <Button small kind="soft" title="Open artikel" onPress={() => router.push(`/wiki/${d.article}`)} />
                <Button small title="Verwerkt" icon="checkmark" busy={busy === key} onPress={() => run(key, () => reviewSub(uid!, s, 'approved'))} />
                <Button small kind="danger" title="Afwijzen" onPress={reject} />
              </View>
            </Card>
          );
        }
        if (s.kind === 'news' || s.kind === 'newspost') {
          return (
            <Card key={key} style={{ gap: 8 }}>
              <View style={st.head}>
                <Tag text={subKind(s)} />
                <Text style={T.meta}>{ago(s.createdAt)}</Text>
              </View>
              <Text style={T.h3}>{d.title || s.parkingName}</Text>
              <Text style={T.small}>Van {nameOf(s.by)}</Text>
              {!!(d.body || s.note) && <Text style={T.body} numberOfLines={6}>{d.body || s.note}</Text>}
              {!!(d.link || d.source) && <Text style={[T.small, { color: C.accentText }]} numberOfLines={1}>{d.link || d.source}</Text>}
              <View style={st.btns}>
                {s.kind === 'newspost' ? (
                  <Button small title="Publiceren" icon="checkmark" busy={busy === key} onPress={() => run(key, () => publishNewsSub(uid!, s))} />
                ) : (
                  <Button small title="Maak nieuwsbericht" icon="newspaper-outline" onPress={() => router.push({ pathname: '/news/edit', params: { tip: s.id } })} />
                )}
                <Button small kind="danger" title="Afwijzen" onPress={reject} />
              </View>
            </Card>
          );
        }
        const p = s.parking ? byId(s.parking) : undefined;
        const rows: [string, string][] =
          s.kind === 'new'
            ? [
                ['Plaats', [d.city, COUNTRIES_NL[d.country] || d.country].filter(Boolean).join(', ')],
                ['Plekken', String(d.spots ?? '–')],
                ['Tarief', String(d.price ?? '–')],
                ['Voorzieningen', (d.svc || []).map((k: string) => SVC[k]?.[0] || k).join(', ') || '–'],
              ]
            : Object.entries(d).map(([k, v]) => [
                FIELD_NL[k] || k,
                k === 'svc' ? (v as string[]).map((x) => SVC[x]?.[0] || x).join(', ') : `${p ? ((p as any)[k] ?? '–') : '–'} → ${v}`,
              ]);
        return (
          <Card key={key} style={{ gap: 8 }}>
            <View style={st.head}>
              <Tag text={subKind(s)} />
              <Text style={T.meta}>{ago(s.createdAt)}</Text>
            </View>
            <Text style={T.h3}>{s.parkingName || p?.name || 'Parking'}</Text>
            <Text style={T.small}>Van {nameOf(s.by)}</Text>
            {rows.map(([k, v]) => (
              <View key={k} style={st.diff}>
                <Text style={[T.meta, { width: 104 }]}>{k}</Text>
                <Text style={[T.small, { flex: 1, color: C.ink }]}>{v}</Text>
              </View>
            ))}
            {(s.photos || []).filter((u) => /^https?:/.test(u)).length > 0 && (
              <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                {(s.photos || []).filter((u) => /^https?:/.test(u)).map((u) => (
                  <Image key={u} source={{ uri: u }} style={st.photo} contentFit="cover" />
                ))}
              </ScrollView>
            )}
            {!!s.note && <Text style={st.quote}>“{s.note}”</Text>}
            <View style={st.btns}>
              {p && <Button small kind="soft" title="Bekijk" onPress={() => router.push(`/parking/${p.id}`)} />}
              <Button small title="Goedkeuren" icon="checkmark" busy={busy === key} onPress={() => run(key, () => approveParkingSub(uid!, s, (p as any)?.photos || []))} />
              <Button small kind="danger" title="Afwijzen" onPress={reject} />
            </View>
          </Card>
        );
      })}
    </View>
  );
}

/* ---------- gebruikers ---------- */
type UF = 'all' | 'pro' | 'editor' | 'mod' | 'banned';
function Users() {
  const { uid, profiles, isModId, isBannedId, isEditorId, isProId } = useAuth();
  const [q, setQ] = useState('');
  const [f, setF] = useState<UF>('all');
  const [open, setOpen] = useState<string | null>(null);
  const { busy, run } = useRun();
  const all = Object.entries(profiles).filter(([, p]) => p?.name);
  const test: Record<UF, (id: string) => boolean> = {
    all: () => true,
    pro: (id) => !isModId(id) && isProId(id),
    editor: (id) => !isModId(id) && isEditorId(id),
    mod: isModId,
    banned: isBannedId,
  };
  const list = all
    .filter(([id]) => test[f](id))
    .filter(([, p]) => !q.trim() || matches([p.name, p.username, p.company].filter(Boolean).join(' '), q.trim()))
    .sort((a, b) => a[1].name.localeCompare(b[1].name, 'nl'));

  return (
    <View style={{ gap: 12 }}>
      <Field value={q} onChangeText={setQ} placeholder="Zoek op naam, gebruikersnaam of bedrijf" autoCorrect={false} autoCapitalize="none" clearButtonMode="while-editing" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(
          [
            ['all', 'Alle'],
            ['pro', 'Pro'],
            ['editor', 'Redacteur'],
            ['mod', 'Beheerder'],
            ['banned', 'Geblokkeerd'],
          ] as [UF, string][]
        ).map(([k, t]) => (
          <Chip key={k} label={`${t} ${all.filter(([id]) => test[k](id)).length}`} on={f === k} onPress={() => setF(k)} />
        ))}
      </ScrollView>
      <Card style={{ paddingVertical: 4 }}>
        {list.map(([id, p], i) => {
          const mod = isModId(id);
          const self = id === uid;
          const isOpen = open === id;
          return (
            <View key={id} style={[i > 0 && st.sep]}>
              <Pressable onPress={() => setOpen(isOpen ? null : id)} style={st.urow} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}>
                <Avatar id={id} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={T.bodyM} numberOfLines={1}>{p.name}</Text>
                  <Text style={T.meta} numberOfLines={1}>{[p.username && '@' + p.username, p.role, p.company].filter(Boolean).join(' · ')}</Text>
                </View>
                {mod ? <Tag text="Beheerder" tone="accent" /> : isBannedId(id) ? <Tag text="Geblokkeerd" tone="danger" /> : isEditorId(id) ? <Tag text="Redacteur" /> : null}
                <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} />
              </Pressable>
              {isOpen && (
                <View style={st.uacts}>
                  <Text style={T.meta}>
                    Lid sinds {p.joinedAt ? new Date(p.joinedAt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : 'onbekend'}
                  </Text>
                  <View style={st.btns}>
                    <Button small kind="soft" title="Profiel" onPress={() => router.push(`/user/${id}`)} />
                    {!mod && (
                      <Button small kind="soft" title={isProId(id) ? 'Pro intrekken' : 'Pro geven'} busy={busy === 'p' + id} onPress={() => run('p' + id, () => setPro(uid!, id, !isProId(id)))} />
                    )}
                    {!mod && (
                      <Button
                        small
                        kind="soft"
                        title={isEditorId(id) ? 'Redacteur intrekken' : 'Maak redacteur'}
                        busy={busy === 'e' + id}
                        onPress={() => run('e' + id, () => setEditor(uid!, id, !isEditorId(id)))}
                      />
                    )}
                    {!mod && !self &&
                      (isBannedId(id) ? (
                        <Button small kind="soft" title="Deblokkeren" busy={busy === 'b' + id} onPress={() => run('b' + id, () => banUser(uid!, id, false))} />
                      ) : (
                        <Button
                          small
                          kind="danger"
                          title="Blokkeren"
                          onPress={() =>
                            Alert.alert(`${p.name} blokkeren?`, 'Diegene kan dan niets meer plaatsen.', [
                              { text: 'Annuleer', style: 'cancel' },
                              { text: 'Blokkeer', style: 'destructive', onPress: () => run('b' + id, () => banUser(uid!, id, true, p)) },
                            ])
                          }
                        />
                      ))}
                  </View>
                </View>
              )}
            </View>
          );
        })}
        {!list.length && <Text style={[T.small, { paddingVertical: 12 }]}>Geen gebruikers gevonden</Text>}
      </Card>
    </View>
  );
}

/* ---------- bedrijven ---------- */
function Cos() {
  const { docs, names, get, membersOf, save } = useCompanies();
  const { profiles } = useAuth();
  const [q, setQ] = useState('');
  const { busy, run } = useRun();
  const managed = useMemo(() => new Set(docs.map((d) => ckey(d.name))), [docs]);
  const shown = names.filter((n) => !q.trim() || matches(n + ' ' + (get(n)?.city || ''), q.trim()));
  const loose = [...new Set(Object.values(profiles).map((p) => (p.company || '').trim()).filter(Boolean))].filter((n) => !get(n) || get(n)!.deleted);

  return (
    <View style={{ gap: 12 }}>
      <Text style={T.small}>Collega’s kiezen hun bedrijf uit deze lijst bij registreren en in hun profiel.</Text>
      <Button small title="Nieuw bedrijf" icon="add" onPress={() => router.push('/mod/company')} style={{ alignSelf: 'flex-start' }} />

      {loose.length > 0 && (
        <>
          <Text style={[T.h3, { marginTop: 8 }]}>Ingevuld door collega’s, nog niet in de lijst</Text>
          <Card style={{ paddingVertical: 4 }}>
            {loose.map((n, i) => (
              <View key={n} style={[st.urow, i > 0 && st.sep]}>
                <CompanyLogo name={n} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={T.bodyM} numberOfLines={1}>{n}</Text>
                  <Text style={T.meta}>{plural(membersOf(n).length, 'collega', 'collega’s')}</Text>
                </View>
                <Button small kind="soft" title="Toevoegen" busy={busy === n} onPress={() => run(n, () => save(n, { name: n, deleted: false }))} />
              </View>
            ))}
          </Card>
        </>
      )}

      <Field value={q} onChangeText={setQ} placeholder={`Zoek bedrijf of plaats (${names.length})`} autoCorrect={false} clearButtonMode="while-editing" />
      <Card style={{ paddingVertical: 4 }}>
        {shown.slice(0, 80).map((n, i) => {
          const co = get(n);
          const m = membersOf(n).length;
          return (
            <Pressable
              key={n}
              onPress={() => router.push({ pathname: '/mod/company', params: { name: n } })}
              style={({ pressed }) => [st.urow, i > 0 && st.sep, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityHint="Bewerk dit bedrijf"
            >
              <CompanyLogo name={n} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={T.bodyM} numberOfLines={1}>{n}</Text>
                <Text style={T.meta} numberOfLines={1}>
                  {[co?.city, m ? plural(m, 'collega', 'collega’s') : null, managed.has(ckey(n)) ? 'aangepast' : co?.source].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Icon name="create-outline" size={16} />
            </Pressable>
          );
        })}
        {shown.length > 80 && <Text style={[T.meta, { paddingVertical: 12 }]}>Nog {shown.length - 80} meer. Zoek om ze te vinden.</Text>}
        {!shown.length && <Text style={[T.small, { paddingVertical: 12 }]}>Geen bedrijf gevonden</Text>}
      </Card>
    </View>
  );
}

/* ---------- geblokkeerd ---------- */
function Bans() {
  const { uid, bans, nameOf, profiles } = useAuth();
  const { busy, run } = useRun();
  const ids = Object.keys(bans);
  if (!ids.length) return <Empty icon="shield-checkmark-outline" text="Niemand geblokkeerd" />;
  return (
    <View style={{ gap: 12 }}>
      <Text style={T.small}>Geblokkeerde gebruikers kunnen niets meer plaatsen, in de app en op de website.</Text>
      <Card style={{ paddingVertical: 4 }}>
        {ids.map((id, i) => {
          const b = bans[id];
          return (
            <View key={id} style={[st.urow, i > 0 && st.sep]}>
              <Avatar id={id} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={T.bodyM} numberOfLines={1}>{profiles[id]?.name || b.name || 'Chauffeur'}</Text>
                <Text style={T.meta} numberOfLines={1}>
                  {[
                    '@' + (profiles[id]?.username || b.username || '?'),
                    b.at && 'sinds ' + new Date(b.at).toLocaleDateString('nl-NL'),
                    b.by && 'door ' + nameOf(b.by),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Button small kind="soft" title="Deblokkeren" busy={busy === id} onPress={() => run(id, () => banUser(uid!, id, false))} />
            </View>
          );
        })}
      </Card>
    </View>
  );
}

const st = StyleSheet.create({
  big: { fontFamily: FONT.sb, fontSize: 40, lineHeight: 44, fontVariant: ['tabular-nums'] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  quote: { ...T.small, color: C.ink2, backgroundColor: C.raised, borderRadius: R.control, padding: 12 },
  diff: { flexDirection: 'row', gap: 8 },
  photo: { width: 120, height: 88, borderRadius: R.control, backgroundColor: C.raised },
  urow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
  uacts: { gap: 8, paddingBottom: 12, paddingLeft: 48 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
});
