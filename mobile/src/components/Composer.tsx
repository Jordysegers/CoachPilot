// Invoerbalk onderaan voor reacties en chatberichten: foto's, @vermeldingen en "antwoord aan".
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { uploadImage } from '../lib/db';
import { keptMentions, type Mention } from '../lib/notify';
import { applyEdit, segments, toBB, toggleRange, type Mark, type Tag } from '../lib/richinput';
import { C, FONT, R, T } from '../lib/theme';
import { Avatar, Icon } from './ui';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Composer({
  placeholder,
  onSend,
  maxLength = 4000,
  bottomInset = 0,
  photos: allowPhotos,
  mentions: allowMentions,
  replyTo,
  onCancelReply,
  bbcode,
  keepKeyboard,
}: {
  placeholder: string;
  onSend: (text: string, extra: { photos: string[]; mentions: Mention[] }) => Promise<string | null>;
  maxLength?: number;
  bottomInset?: number;
  photos?: boolean;
  mentions?: boolean;
  replyTo?: string | null;
  onCancelReply?: () => void;
  /** Opmaakbalk tonen (vet, schuin, onderstreept, doorgehaald), zonder codes in beeld. */
  bbcode?: boolean;
  /** Toetsenbord open laten na versturen, zoals in een chat. */
  keepKeyboard?: boolean;
}) {
  const [marks, setMarks] = useState<Mark[]>([]);
  const [active, setActive] = useState<Tag[]>([]);
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [focus, setFocus] = useState(false);
  const { profiles, uid } = useAuth();
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [ms, setMs] = useState<Mention[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const can = (!!text.trim() || photos.length > 0) && !uploading;

  const q = allowMentions ? text.match(/(?:^|\s)@([^\s@]{0,20})$/)?.[1] : undefined;
  const sugg =
    q === undefined
      ? []
      : Object.entries(profiles)
          .filter(([id, p]) => id !== uid && p?.name && (!q || norm(p.name).includes(norm(q)) || norm(p.username || '').startsWith(norm(q))))
          .slice(0, 5);

  function change(v: string) {
    if (bbcode) setMarks((m) => applyEdit(text, v, m, active));
    setText(v);
  }

  function pickMention(id: string, name: string) {
    change(text.replace(/@([^\s@]{0,20})$/, '@' + name + ' '));
    setMs((m) => [...m, { id, name }]);
  }

  async function addPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (r.canceled || !r.assets[0]) return;
    setUploading(true);
    try {
      const a = r.assets[0];
      const url = await uploadImage(a.uri, a.mimeType || 'image/jpeg');
      setPhotos((x) => [...x, url]);
    } catch {
      Alert.alert('Uploaden lukte niet', 'Probeer een kleinere foto of controleer je verbinding.');
    } finally {
      setUploading(false);
    }
  }

  // Met een selectie: die tekst opmaken. Zonder: de stijl aanzetten voor wat je hierna typt.
  function style(t: Tag) {
    const a = Math.min(sel.start, sel.end, text.length), b = Math.min(Math.max(sel.start, sel.end), text.length);
    if (b > a) setMarks((m) => toggleRange(m, t, a, b));
    else setActive((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  }

  async function send() {
    if (!can) return;
    const t = (bbcode ? toBB(text, marks) : text).trim();
    if (!keepKeyboard) Keyboard.dismiss();
    // Direct leegmaken zodat het snel voelt; lukt het niet, dan komt je tekst terug.
    const keep = { text, photos, ms, marks };
    setBusy(true);
    setErr(null);
    setText('');
    setPhotos([]);
    setMs([]);
    setMarks([]);
    setActive([]);
    const e = await onSend(t, { photos: keep.photos, mentions: keptMentions(t, keep.ms) });
    setBusy(false);
    if (e) {
      setErr(e);
      setText(keep.text);
      setPhotos(keep.photos);
      setMs(keep.ms);
      setMarks(keep.marks);
    }
  }

  return (
    <View style={[st.wrap, { paddingBottom: 8 + bottomInset }]}>
      {sugg.length > 0 && (
        <View style={st.sugg}>
          {sugg.map(([id, p]) => (
            <Pressable key={id} onPress={() => pickMention(id, p.name)} style={({ pressed }) => [st.suggRow, pressed && { backgroundColor: C.raised }]} accessibilityRole="button">
              <Avatar id={id} size={28} />
              <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>{p.name}</Text>
              {!!p.username && <Text style={T.meta}>@{p.username}</Text>}
            </Pressable>
          ))}
        </View>
      )}
      {!!replyTo && (
        <View style={st.replyBar}>
          <Icon name="return-down-forward" size={16} />
          <Text style={[T.small, { flex: 1 }]} numberOfLines={1}>Antwoord aan {replyTo}</Text>
          <Pressable onPress={onCancelReply} hitSlop={10} accessibilityLabel="Antwoord annuleren">
            <Icon name="close" size={18} />
          </Pressable>
        </View>
      )}
      {photos.length > 0 && (
        <ScrollView horizontal contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
          {photos.map((u, i) => (
            <View key={u}>
              <Image source={{ uri: u }} style={st.ph} contentFit="cover" />
              <Pressable style={st.phX} onPress={() => setPhotos(photos.filter((_, j) => j !== i))} hitSlop={8} accessibilityLabel="Foto weghalen">
                <Icon name="close" size={12} color={C.white} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
      {bbcode && (focus || !!text) && (
        <View style={st.bb}>
          {(
            [
              ['b', 'B', { fontFamily: FONT.sb }, 'Vet'],
              ['i', 'I', { fontStyle: 'italic' }, 'Schuin'],
              ['u', 'U', { textDecorationLine: 'underline' }, 'Onderstreept'],
              ['s', 'S', { textDecorationLine: 'line-through' }, 'Doorgehaald'],
            ] as const
          ).map(([t, l, style2, a11y]) => {
            const on = active.includes(t) || (sel.end > sel.start && marks.some((m) => m.t === t && m.s <= sel.start && m.e >= sel.end));
            return (
              <Pressable key={t} onPress={() => style(t)} style={({ pressed }) => [st.bbBtn, on && st.bbOn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ selected: on }}>
                <Text style={[T.bodyM, style2, { color: on ? C.white : C.ink }]}>{l}</Text>
              </Pressable>
            );
          })}
          <Text style={[T.meta, { flex: 1, marginLeft: 4 }]} numberOfLines={1}>
            {sel.end > sel.start ? 'Tik om je selectie op te maken' : active.length ? 'Typ verder in deze stijl' : 'Selecteer tekst om op te maken'}
          </Text>
        </View>
      )}
      {err && <Text style={[T.small, { color: C.danger }]} accessibilityLiveRegion="polite">{err}</Text>}
      <View style={st.row}>
        {allowPhotos && photos.length < 4 && (
          <Pressable onPress={addPhoto} style={st.side} accessibilityRole="button" accessibilityLabel="Foto toevoegen" disabled={uploading}>
            {uploading ? <ActivityIndicator color={C.muted} /> : <Icon name="camera-outline" size={22} color={C.ink2} />}
          </Pressable>
        )}
        <TextInput
          {...(bbcode ? {} : { value: text })}
          onChangeText={(v) => {
            change(v);
            if (err) setErr(null);
          }}
          placeholder={placeholder}
          placeholderTextColor={C.muted}
          multiline
          maxLength={maxLength}
          style={st.input}
          accessibilityLabel={placeholder}
          onSelectionChange={(e) => setSel(e.nativeEvent.selection)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
        >
          {bbcode
            ? segments(text, marks).map((g, i) => (
                <Text
                  key={i}
                  style={[
                    g.tags.includes('b') && { fontFamily: FONT.sb },
                    g.tags.includes('i') && { fontStyle: 'italic' },
                    (g.tags.includes('u') || g.tags.includes('s')) && {
                      textDecorationLine: g.tags.includes('u') && g.tags.includes('s') ? 'underline line-through' : g.tags.includes('u') ? 'underline' : 'line-through',
                    },
                  ]}
                >
                  {g.text}
                </Text>
              ))
            : null}
        </TextInput>
        <Pressable onPress={send} disabled={!can} style={[st.send, !can && { backgroundColor: C.raised }]} accessibilityRole="button" accessibilityLabel="Versturen">
          <Icon name="arrow-up" color={can ? C.white : C.muted} size={20} />
        </Pressable>
      </View>
      {text.length > maxLength * 0.8 && <Text style={[T.meta, { alignSelf: 'flex-end' }]}>{text.length} / {maxLength}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  bb: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bbBtn: { width: 36, height: 32, borderRadius: 8, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
  bbOn: { backgroundColor: C.ink },
  wrap: { backgroundColor: C.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingHorizontal: 12, paddingTop: 8, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, backgroundColor: C.raised, borderRadius: R.sheet, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, minHeight: 44, fontSize: 16, fontFamily: FONT.r, maxHeight: 140, color: C.ink },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  side: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sugg: { borderRadius: R.control, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, paddingVertical: 4 },
  suggRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 12 },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.raised, borderRadius: R.control, paddingHorizontal: 12, height: 36 },
  ph: { width: 64, height: 64, borderRadius: R.control, backgroundColor: C.raised },
  phX: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(20,22,31,0.7)', alignItems: 'center', justifyContent: 'center' },
});
