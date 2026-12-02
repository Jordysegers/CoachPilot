// Invoerbalk onderaan voor reacties / chatberichten.
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { C } from '../lib/theme';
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
      {err && <Text style={st.err}>{err}</Text>}
      <View style={st.row}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={C.muted}
          multiline
          maxLength={maxLength}
          style={st.input}
        />
        <Pressable onPress={send} disabled={!text.trim() || busy} style={[st.send, (!text.trim() || busy) && { opacity: 0.4 }]} accessibilityLabel="Versturen">
          {busy ? <ActivityIndicator color="#fff" /> : <Icon name="arrow-up" color="#fff" size={20} />}
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { backgroundColor: C.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingHorizontal: 12, paddingTop: 8, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, backgroundColor: C.soft, borderRadius: 20, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 15, maxHeight: 140, color: C.ink },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  err: { color: C.warn, fontWeight: '600', fontSize: 13 },
});
