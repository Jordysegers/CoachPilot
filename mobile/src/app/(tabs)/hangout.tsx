// Hangout: open chat voor iedereen (zelfde collectie "hangout" als de web-app).
import { Appear } from '../../components/Appear';
import { Bell } from '../../components/Bell';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { markHangoutSeen } from '../../lib/seen';
import { useTabOverlap } from '../../lib/tabbar';
import { ChatList } from '../messages';
import { FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../../components/Composer';
import { Avatar, Button, Empty, Icon, type IconName } from '../../components/ui';
import { useSocial } from '../../lib/social';
import { useAuth } from '../../lib/auth';
import { addDoc, deleteDoc, useCollection } from '../../lib/db';
import type { HangoutMsg } from '../../lib/domain';
import { useBlocks, useContentMenu } from '../../lib/moderation';
import { C, F, R, T } from '../../lib/theme';

export default function Hangout() {
  const insets = useSafeAreaInsets();
  // Zonder toetsenbord staat de invoer boven de zwevende tabbalk; met toetsenbord direct erboven.
  const [kb, setKb] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKb(true));
    const b = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  const tab = useTabOverlap();
  const below = kb ? 0 : tab.overlap;
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('dark');
      return () => setStatusBarStyle('dark');
    }, []),
  );
  const { uid, nameOf, isBanned, isMod } = useAuth();
  const [seg, setSeg] = useState<'groep' | 'prive'>('groep');
  const { blocked } = useBlocks();
  const menu = useContentMenu();
  const { unreadChats, requests } = useSocial();
  const { docs, loading } = useCollection<HangoutMsg>('hangout', { orderBy: 'createdAt', dir: 'desc', limit: 200 });
  const msgs = docs.filter((m) => !m.deleted && !blocked.has(m.author));
  const newest = msgs[0]?.createdAt || 0;
  // Wie vandaag in de Hangout praatte; met oranje ring als dat in het afgelopen uur was.
  const active = useMemo(() => {
    const since = Date.now() - 24 * 3600000;
    const seen = new Map<string, boolean>();
    for (const m of msgs) {
      if (m.createdAt < since) break;
      if (!seen.has(m.author)) seen.set(m.author, Date.now() - m.createdAt < 3600000);
    }
    return [...seen].slice(0, 20).map(([id, fresh]) => ({ id, fresh }));
  }, [msgs]);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    if (focused && seg === 'groep' && newest) markHangoutSeen(newest);
  }, [focused, seg, newest]);

  async function send(text: string, { photos }: { photos: string[] }) {
    if (!uid) return 'Log in om mee te praten';
    if (isBanned) return 'Je account is geblokkeerd';
    try {
      await addDoc('hangout', { text, photos, author: uid, createdAt: Date.now() });
      return null;
    } catch (e: any) {
      // De database geeft zelf Nederlandse meldingen (te snel achter elkaar, te lang).
      return e?.message || 'Versturen lukte niet. Controleer je verbinding.';
    }
  }

  return (
    <Appear style={{ backgroundColor: C.bg }}>
    <KeyboardAvoidingView onLayout={tab.onLayout} style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[st.top, { paddingTop: insets.top + 10 }]}>
        <View style={st.titleRow}>
          <Text style={st.h1} accessibilityRole="header">Chat</Text>
          {!!uid && <RoundIcon icon="people-outline" label="Vrienden" n={requests.length} onPress={() => router.push('/friends')} />}
          <Bell />
        </View>
        <View style={st.segs}>
          <Seg label="Hangout" on={seg === 'groep'} onPress={() => setSeg('groep')} />
          <Seg label="Privé" n={unreadChats} on={seg === 'prive'} onPress={() => setSeg('prive')} />
        </View>
        {seg === 'groep' && active.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 16 }}>
            {active.map((a) => (
              <Pressable key={a.id} onPress={() => router.push(`/user/${a.id}`)} style={st.story} accessibilityRole="button" accessibilityLabel={`${nameOf(a.id)}, ${a.fresh ? 'net actief' : 'vandaag actief'}`}>
                <View style={[st.ring, a.fresh && { borderColor: C.accent }]}>
                  <Avatar id={a.id} size={48} />
                </View>
                <Text style={st.storyT} numberOfLines={1}>{a.id === uid ? 'Jij' : nameOf(a.id).split(' ')[0]}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
      {seg === 'prive' ? (
        uid ? (
          <ChatList bottom={tab.overlap + 24} flat />
        ) : (
          <View style={{ padding: 16 }}>
            <Button title="Log in voor privéberichten" onPress={() => router.push('/login')}  />
          </View>
        )
      ) : (
      <>
      <FlatList
        inverted
        data={msgs}
        keyExtractor={(m) => m.id}
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12, gap: 6, flexGrow: 1 }}
        renderItem={({ item: m, index }) => {
          const mine = m.author === uid;
          const next = msgs[index - 1]; // inverted: vorige index is het volgende bericht
          const grouped = next && next.author === m.author && next.createdAt - m.createdAt < 5 * 60000;
          const older = msgs[index + 1];
          const newDay = !older || dayKey(older.createdAt) !== dayKey(m.createdAt);
          return (
            <View>
            {newDay && <Text style={st.day}>{dayLabel(m.createdAt)}</Text>}
            <Pressable
              onLongPress={() =>
                menu(
                  { author: m.author, excerpt: m.text || '', hangout: true, replyId: m.id },
                  mine || isMod ? () => deleteDoc('hangout/' + m.id).catch(() => {}) : undefined,
                )
              }
              delayLongPress={300}
              style={[st.row, mine && { flexDirection: 'row-reverse' }, grouped && { marginBottom: -4 }]}
              accessibilityHint="Houd vast voor opties"
            >
              {!mine &&
                (grouped ? (
                  <View style={{ width: 28 }} />
                ) : (
                  <Pressable onPress={() => router.push(`/user/${m.author}`)} hitSlop={6} accessibilityLabel={'Profiel van ' + nameOf(m.author)}>
                    <Avatar id={m.author} size={28} />
                  </Pressable>
                ))}
              <View style={[st.bubble, mine && st.mine]}>
                {!mine && !grouped && <Text style={st.name}>{nameOf(m.author)}</Text>}
                {!!m.text && <Text style={[st.text, mine && { color: C.white }]}>{m.text}</Text>}
                {(m.photos || []).filter((u) => /^https?:/.test(u)).map((u) => (
                  <Image key={u} source={{ uri: u }} style={st.photo} contentFit="cover" />
                ))}
                {!grouped && <Text style={[st.time, mine && { color: 'rgba(255,255,255,0.8)' }]}>{clock(m.createdAt)}</Text>}
              </View>
            </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={{ flex: 1, justifyContent: 'center', transform: [{ scaleY: -1 }] }}>
            <Empty loading={loading} icon="cafe-outline" text="Nog niemand gesproken. Zeg gedag." />
          </View>
        }
      />
      {uid ? (
        <Composer placeholder="Bericht" onSend={send} maxLength={500} photos bottomInset={below} keepKeyboard />
      ) : (
        <View style={{ padding: 12, paddingBottom: 12 + below }}>
          <Button title="Log in om mee te praten" onPress={() => router.push('/login')}  />
        </View>
      )}
      </>
      )}
    </KeyboardAvoidingView>
    </Appear>
  );
}

const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const dayKey = (t: number) => new Date(t).toDateString();
function dayLabel(t: number) {
  const d = new Date(t);
  const now = new Date();
  const diff = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (diff === 0) return 'Vandaag';
  if (diff === 1) return 'Gisteren';
  if (diff < 7) return DAYS[d.getDay()][0].toUpperCase() + DAYS[d.getDay()].slice(1);
  return `${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()}`;
}
const clock = (t: number) => {
  const d = new Date(t);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function RoundIcon({ icon, label, n, onPress }: { icon: IconName; label: string; n?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={({ pressed }) => [st.round, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={n ? `${label}, ${n} nieuw` : label}>
      <Icon name={icon} size={20} color={C.ink} />
      {!!n && (
        <View style={st.badge}>
          <Text style={st.badgeT}>{n > 9 ? '9+' : n}</Text>
        </View>
      )}
    </Pressable>
  );
}

function Seg({ label, n, on, onPress }: { label: string; n?: number; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.seg, on && st.segOn, pressed && { opacity: 0.7 }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
      <Text style={[st.segT, on && { color: C.white }]}>{label}</Text>
      {!!n && (
        <View style={[st.segN, on && { backgroundColor: C.white }]}>
          <Text style={[st.segNT, on && { color: C.accent }]}>{n > 9 ? '9+' : n}</Text>
        </View>
      )}
    </Pressable>
  );
}

const st = StyleSheet.create({
  top: { backgroundColor: C.card, paddingBottom: 14, gap: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  h1: { ...F.b, fontSize: 28, lineHeight: 34, color: C.ink, flex: 1 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.card },
  badgeT: { ...F.sb, fontSize: 10, lineHeight: 12, color: C.white },
  segs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  seg: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  segOn: { backgroundColor: C.accent, borderColor: C.accent },
  segT: { ...F.m, fontSize: 15, color: C.ink2 },
  segN: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  segNT: { ...F.sb, fontSize: 11, lineHeight: 14, color: C.white },
  story: { width: 60, alignItems: 'center', gap: 4 },
  ring: { padding: 2, borderRadius: 28, borderWidth: 2, borderColor: C.line },
  storyT: { ...F.r, fontSize: 12, color: C.ink2, maxWidth: 60 },
  day: { alignSelf: 'center', ...F.m, fontSize: 12, color: C.muted, backgroundColor: C.card, overflow: 'hidden', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, marginVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubble: { maxWidth: '78%', backgroundColor: C.card, borderRadius: 18, borderBottomLeftRadius: 6, borderCurve: 'continuous', paddingHorizontal: 12, paddingTop: 7, paddingBottom: 6, gap: 2 },
  mine: { backgroundColor: C.accent, borderBottomLeftRadius: 18, borderBottomRightRadius: 6 },
  name: { ...F.sb, fontSize: 13, color: C.accentText },
  text: { ...F.r, fontSize: 16, lineHeight: 21, color: C.ink },
  time: { ...F.r, fontSize: 11, color: C.muted, alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
  photo: { width: 200, height: 152, borderRadius: R.control, marginTop: 4 },
});
