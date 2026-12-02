// Invoerbalk onderaan voor reacties en chatberichten.
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { C, FONT, R, T } from '../lib/theme';
import { Icon } from './ui';

export function Composer({
  placeholder,
  onSend,
  maxLength = 4000,
  bottomInset = 0,
}: {
  placeholder: string;
  onSend: (text: string) => Promise<string | null>;
  maxLength?: number;
  bottomInset?: number;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const can = !!text.trim() && !busy;

  async function send() {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setErr(null);
    const e = await onSend(t);
    setBusy(false);
    if (e) setErr(e);
    else setText('');
  }

  return (
    <View style={[st.wrap, { paddingBottom: 8 + bottomInset }]}>
      {err && <Text style={[T.small, { color: C.danger }]} accessibilityLiveRegion="polite">{err}</Text>}
      <View style={st.row}>
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (err) setErr(null);
          }}
          placeholder={placeholder}
          placeholderTextColor={C.muted}
          multiline
          maxLength={maxLength}
          style={st.input}
          accessibilityLabel={placeholder}
        />
        <Pressable
          onPress={send}
          disabled={!can}
          style={[st.send, !can && { backgroundColor: C.raised }]}
          accessibilityRole="button"
          accessibilityLabel="Versturen"
        >
          {busy ? <ActivityIndicator color={C.white} /> : <Icon name="arrow-up" color={can ? C.white : C.muted} size={20} />}
        </Pressable>
      </View>
      {text.length > maxLength * 0.8 && <Text style={[T.meta, { alignSelf: 'flex-end' }]}>{text.length} / {maxLength}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { backgroundColor: C.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingHorizontal: 12, paddingTop: 8, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, backgroundColor: C.raised, borderRadius: R.sheet, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, minHeight: 44, fontSize: 16, fontFamily: FONT.r, maxHeight: 140, color: C.ink },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
});
