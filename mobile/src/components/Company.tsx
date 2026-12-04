// Bedrijfslogo, bedrijfslink en de bedrijfskiezer voor profiel en registratie.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useCompanies, ckey, matches } from '../lib/companies';
import { hash } from '../lib/domain';
import { C, FONT, R, T } from '../lib/theme';
import { Icon, s as ui } from './ui';

function initials(name: string) {
  return name
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** Vierkant logo; zonder (werkend) plaatje de initialen op een eigen tint. */
export function CompanyLogo({ name, size = 32, wide }: { name: string; size?: number; wide?: boolean }) {
  const { get } = useCompanies();
  const [failed, setFailed] = useState(false);
  const src = get(name)?.logo;
  const w = wide ? size * 2.5 : size;
  const radius = Math.max(4, Math.round(size / 5));
  if (src && /^https?:/.test(src) && !failed)
    return (
      <View style={[st.logoBox, { width: w, height: size, borderRadius: radius }]}>
        <Image source={{ uri: src }} style={{ width: w - 4, height: size - 4 }} contentFit="contain" onError={() => setFailed(true)} accessibilityLabel={'Logo ' + name} />
      </View>
    );
  const h = hash(ckey(name)) % 360;
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: `hsl(${h}, 40%, 92%)`, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: FONT.sb, color: `hsl(${h}, 35%, 32%)`, fontSize: size * 0.38 }}>{initials(name)}</Text>
    </View>
  );
}

/** Bedrijfsnaam op een profiel: een link als het bedrijf een pagina heeft. */
export function CompanyLink({ name, light, size = 20 }: { name?: string; light?: boolean; size?: number }) {
  const { approved } = useCompanies();
  if (!name?.trim()) return null;
  if (!approved(name))
    return (
      <View style={[ui.row, { alignSelf: 'flex-start', minHeight: 32 }]}>
        <CompanyLogo name={name} size={size} />
        <Text style={[T.smallM, light ? { color: C.white } : { color: C.ink2 }]} numberOfLines={1}>{name}</Text>
      </View>
    );
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/company/[name]', params: { name } })}
      style={({ pressed }) => [ui.row, { alignSelf: 'flex-start', minHeight: 32 }, pressed && { opacity: 0.6 }]}
      accessibilityRole="link"
      hitSlop={6}
    >
      <CompanyLogo name={name} size={size} />
      <Text style={[T.smallM, { color: light ? C.white : C.accentText }]} numberOfLines={1}>{name}</Text>
    </Pressable>
  );
}

/** Zoek je bedrijf; een nieuwe naam mag ook (die gaat ter beoordeling naar een moderator). */
export function CompanyPicker({ value, onChange, label = 'Bedrijf' }: { value: string; onChange: (v: string) => void; label?: string }) {
  const { names } = useCompanies();
  const [open, setOpen] = useState(false);
  const q = value.trim();
  const hit = names.find((n) => ckey(n) === ckey(q));
  const list = names
    .filter((n) => !q || matches(n, q))
    .sort((a, b) => (ckey(a).startsWith(ckey(q)) ? 0 : 1) - (ckey(b).startsWith(ckey(q)) ? 0 : 1) || a.localeCompare(b, 'nl'))
    .slice(0, 6);

  function pick(v: string) {
    onChange(v);
    setOpen(false);
  }

  return (
    <View style={{ gap: 8 }}>
      <Text style={T.label}>{label}</Text>
      <View style={[ui.input, st.search]}>
        <Icon name="search" size={16} />
        <TextInput
          value={value}
          onChangeText={(t) => {
            onChange(t);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Zoek je bedrijf, leeg is zelfstandig"
          placeholderTextColor={C.muted}
          autoCorrect={false}
          style={st.input}
          accessibilityLabel={label}
        />
        {!!value && (
          <Pressable onPress={() => onChange('')} hitSlop={10} accessibilityLabel="Bedrijf wissen">
            <Icon name="close-circle" size={18} />
          </Pressable>
        )}
      </View>
      {open && (
        <View style={st.menu}>
          {list.map((n) => (
            <Pressable key={n} onPress={() => pick(n)} style={({ pressed }) => [st.opt, pressed && { backgroundColor: C.raised }]} accessibilityRole="button">
              <CompanyLogo name={n} size={28} />
              <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>{n}</Text>
              {hit === n && <Icon name="checkmark" color={C.accentText} />}
            </Pressable>
          ))}
          {!!q && !hit && (
            <Pressable onPress={() => pick(q)} style={({ pressed }) => [st.opt, pressed && { backgroundColor: C.raised }]} accessibilityRole="button">
              <View style={st.plus}>
                <Icon name="add" size={16} color={C.ink2} />
              </View>
              <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>“{q}” toevoegen</Text>
            </Pressable>
          )}
          {!list.length && !q && <Text style={[T.small, { padding: 12 }]}>Begin met typen</Text>}
        </View>
      )}
      {!!q && !hit && !open && <Text style={T.meta}>Nieuw bedrijf. Een moderator bekijkt het; tot die tijd staat de naam gewoon op je profiel.</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  logoBox: { backgroundColor: C.white, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, fontSize: 16, fontFamily: FONT.r, color: C.ink, minHeight: 48 },
  menu: { backgroundColor: C.card, borderRadius: R.control, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, paddingVertical: 4 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 12 },
  plus: { width: 28, height: 28, borderRadius: 6, backgroundColor: C.raised, alignItems: 'center', justifyContent: 'center' },
});
