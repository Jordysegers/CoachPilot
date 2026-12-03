// Hangout: open chat voor iedereen (zelfde collectie "hangout" als de web-app).
import { Bell } from '../../components/Bell';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { markHangoutSeen } from '../../lib/seen';
import { ChatList } from '../messages';
import { FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Composer } from '../../components/Composer';
import { Avatar, Button, Empty, Glass, Icon, ON } from '../../components/ui';
import { useSocial } from '../../lib/social';
import { useAuth } from '../../lib/auth';
import { addDoc, deleteDoc, useCollection } from '../../lib/db';
import { ago, type HangoutMsg } from '../../lib/domain';
import { useBlocks, useContentMenu } from '../../lib/moderation';
import { C, R, T, tabPad, TONE } from '../../lib/theme';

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
  const below = kb ? 0 : tabPad(insets.bottom) - 16;
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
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
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[st.head, { paddingTop: insets.top + 16 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[T.title, ON.ink, { flex: 1 }]}>Chat</Text>
          {!!uid && <HeadBtn icon="people-outline" label="Vrienden" n={requests.length} onPress={() => router.push('/friends')} />}
          <Bell onTone />
        </View>
        <View style={st.seg}>
          {(
            [
              ['groep', 'Hangout'],
              ['prive', 'Privé' + (unreadChats ? ` (${unreadChats})` : '')],
            ] as const
          ).map(([k, t]) => (
            <Pressable key={k} onPress={() => setSeg(k)} style={[st.segItem, seg === k && st.segOn]} accessibilityRole="tab" accessibilityState={{ selected: seg === k }}>
              <Text style={[T.smallM, { color: seg === k ? TONE.hang : C.white }]}>{t}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[T.small, ON.ink2]}>{seg === 'groep' ? 'Eén gesprek met alle chauffeurs, even bijpraten onderweg' : 'Je gesprekken met vrienden'}</Text>
      </View>
      {seg === 'prive' ? (
        uid ? (
          <ChatList bottom={tabPad(insets.bottom)} />
        ) : (
          <View style={{ padding: 16 }}>
            <Button title="Log in voor privéberichten" onPress={() => router.push('/login')} style={{ backgroundColor: TONE.hang }} />
          </View>
        )
      ) : (
      <>
      <FlatList
        inverted
        data={msgs}
        keyExtractor={(m) => m.id}
        keyboardDismissMode="interactive"
        contentContainerStyle={{ padding: 16, gap: 8, flexGrow: 1 }}
        renderItem={({ item: m, index }) => {
          const mine = m.author === uid;
          const next = msgs[index - 1]; // inverted: vorige index is het volgende bericht
          const grouped = next && next.author === m.author && next.createdAt - m.createdAt < 5 * 60000;
          return (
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
                {!mine && !grouped && <Text style={[T.label, { color: C.ink2 }]}>{nameOf(m.author)}</Text>}
                {!!m.text && <Text style={[T.body, mine && { color: C.white }]}>{m.text}</Text>}
                {(m.photos || []).filter((u) => /^https?:/.test(u)).map((u) => (
                  <Image key={u} source={{ uri: u }} style={st.photo} contentFit="cover" />
                ))}
                {!grouped && <Text style={[T.meta, { alignSelf: 'flex-end' }, mine && { color: 'rgba(255,255,255,0.8)' }]}>{ago(m.createdAt)}</Text>}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View style={{ flex: 1, justifyContent: 'center', transform: [{ scaleY: -1 }] }}>
            <Empty loading={loading} icon="cafe-outline" text="Nog niemand gesproken. Zeg gedag." />
          </View>
        }
      />
      {uid ? (
        <Composer placeholder="Bericht" onSend={send} maxLength={500} photos bottomInset={below} />
      ) : (
        <View style={{ padding: 12, paddingBottom: 12 + below }}>
          <Button title="Log in om mee te praten" onPress={() => router.push('/login')} style={{ backgroundColor: TONE.hang }} />
        </View>
      )}
      </>
      )}
    </KeyboardAvoidingView>
  );
}

function HeadBtn({ icon, label, n, onPress }: { icon: any; label: string; n: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel={n ? `${label}, ${n} nieuw` : label} hitSlop={4}>
      <Glass style={st.hb} interactive dark>
        <Icon name={icon} size={20} color={C.white} />
      </Glass>
      {n > 0 && (
        <View style={st.badge}>
          <Text style={[T.label, { color: C.white, fontSize: 11 }]}>{n > 9 ? '9+' : n}</Text>
        </View>
      )}
    </Pressable>
  );
}

const st = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 22, padding: 4, gap: 4, marginTop: 12, marginBottom: 4 },
  segItem: { flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.white },
  hb: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  head: { paddingHorizontal: 16, paddingBottom: 20, gap: 4, backgroundColor: TONE.hang, borderBottomLeftRadius: R.sheet, borderBottomRightRadius: R.sheet, borderCurve: 'continuous', experimental_backgroundImage: 'linear-gradient(160deg, #2A7BE0 0%, #1C68C8 55%, #1A57B0 100%)' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubble: { maxWidth: '78%', backgroundColor: C.card, borderRadius: 20, borderBottomLeftRadius: 6, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.06)', paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  mine: { backgroundColor: TONE.hang, borderColor: TONE.hang, borderBottomLeftRadius: 20, borderBottomRightRadius: 6 },
  photo: { width: 200, height: 152, borderRadius: R.control },
});
