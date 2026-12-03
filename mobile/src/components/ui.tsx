import { Ionicons } from '@expo/vector-icons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useAuth } from '../lib/auth';
import { hash } from '../lib/domain';
import { C, FONT, R, shadowCard, shadowFloat, T, TINT, TONE, type Tone } from '../lib/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Eén iconenset (Ionicons outline), standaard 18 pt in de kleur van de tekstrol. */
export function Icon({ name, size = 18, color = C.muted }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

let glassOk = false;
try {
  glassOk = isLiquidGlassAvailable();
} catch {}
export const GLASS = glassOk;

/**
 * Liquid glass van iOS 26 voor zwevende knoppen en balken.
 * Op oudere systemen een bijna wit vlak met haarlijn, zodat het overal leesbaar blijft.
 */
export function Glass({
  children,
  style,
  interactive,
  tint,
  dark,
  float,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
  tint?: string;
  dark?: boolean;
  float?: boolean;
}) {
  if (GLASS)
    return (
      <GlassView glassEffectStyle="regular" isInteractive={interactive} tintColor={tint} colorScheme={dark ? 'dark' : 'light'} style={style}>
        {children}
      </GlassView>
    );
  return (
    <View
      style={[
        dark ? { backgroundColor: 'rgba(255,255,255,0.16)' } : { backgroundColor: 'rgba(255,255,255,0.96)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.10)' },
        float && !dark && shadowFloat,
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Zachte blauwe gloed achter de bovenkant van een tab. Leg hem als eerste in de lijstkop. */
export function Wash({ top, height = 320, color = '#DCE4FF' }: { top: number; height?: number; color?: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top,
        left: -16,
        right: -16,
        height,
        experimental_backgroundImage: `linear-gradient(180deg, ${color} 0%, rgba(233,237,253,0.7) 45%, rgba(247,246,243,0) 100%)`,
      }}
    />
  );
}

/** Bordje naast de tabtitel: een vlak in de sectietoon met witte binnenrand, zoals een verkeersbord. */
export function SectionSign({ tone, icon, size = 32 }: { tone: Tone; icon: IconName; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: R.control - 2, backgroundColor: TONE[tone], alignItems: 'center', justifyContent: 'center' }}>
      <View style={[StyleSheet.absoluteFill, { margin: 2.5, borderRadius: R.control - 4.5, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.85)' }]} />
      <Ionicons name={icon} size={size * 0.5} color={C.white} />
    </View>
  );
}

/** Titelregel van een tab: bordje, titel en rechts eventuele knoppen. */
export function TabTitle({ title, children }: { tone?: Tone; icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }} accessibilityRole="header">
      <Text style={[T.title, { flex: 1 }]} numberOfLines={1}>{title}</Text>
      {children ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{children}</View> : null}
    </View>
  );
}

/** Ronde knop rechts in de titelregel. */
export function RoundBtn({ icon, label, onPress, n }: { icon: IconName; label: string; onPress: () => void; n?: number }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={n ? `${label}, ${n} nieuw` : label} style={({ pressed }) => [pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }]}>
      <Glass style={s.round} interactive>
        <Icon name={icon} size={20} color={C.ink} />
      </Glass>
      {!!n && n > 0 && (
        <View style={s.roundBadge}>
          <Text style={{ fontFamily: FONT.sb, fontSize: 10, lineHeight: 12, color: C.white }}>{n > 9 ? '9+' : n}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Zacht gekleurd labeltje, bijvoorbeeld een categorie of status. */
export function SoftTag({ text, tint, icon }: { text: string; tint: { bg: string; fg: string }; icon?: IconName }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: tint.bg, borderRadius: 12, height: 24, paddingHorizontal: 8 }}>
      {icon ? <Ionicons name={icon} size={13} color={tint.fg} /> : null}
      <Text style={[T.label, { color: tint.fg }]} numberOfLines={1}>{text}</Text>
    </View>
  );
}

/** Icoon in een zacht gekleurd, afgerond vierkant (zoals een app-icoon). round = cirkel. */
export function TintIcon({ icon, tint, size = 40, round }: { icon: IconName; tint: { bg: string; fg: string }; size?: number; round?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: round ? size / 2 : Math.round(size * 0.32), borderCurve: 'continuous', backgroundColor: tint.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.48} color={tint.fg} />
    </View>
  );
}

/** Kleine categorie-aanduiding: stip in de sectietoon plus label. */
export function Eyebrow({ text, color = C.muted, dot }: { text: string; color?: string; dot?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      <Text style={[T.label, { color }]} numberOfLines={1}>{text}</Text>
    </View>
  );
}

/** De ene rijke kaart per tab: sectietoon met een witte binnenrand, als een bord langs de weg. */
export function Plate({ tone, children, style }: { tone: Tone; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ backgroundColor: TONE[tone], borderRadius: R.card, padding: 16, overflow: 'hidden' }, style]}>
      {children}
    </View>
  );
}

/** Tekststijlen op een Plate. */
export const ON = {
  ink: { color: C.white },
  ink2: { color: 'rgba(255,255,255,0.78)' },
};

/**
 * Het kenmerk van Coachpilot: het blauwe P-bord (RVV E4) uit de wegbewijzering.
 * Stopplaatsen krijgen het bus-pictogram in plaats van de P.
 */
export function PSign({ size = 28, stop, closed, ring }: { size?: number; stop?: boolean; closed?: boolean; ring?: boolean }) {
  const r = Math.max(4, Math.round(size * 0.22));
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: r,
        backgroundColor: closed ? C.muted : C.accent,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: ring ? 3 : Math.max(1.5, size * 0.07),
        borderColor: ring ? C.select : C.white,
      }}
    >
      {stop ? (
        <Ionicons name="bus" size={size * 0.5} color={C.white} />
      ) : (
        <Text style={{ fontFamily: FONT.sb, fontSize: size * 0.58, lineHeight: size * 0.7, color: C.white, includeFontPadding: false }}>P</Text>
      )}
      {closed && (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <View style={{ width: size * 0.9, height: 2.5, backgroundColor: C.danger, transform: [{ rotate: '-45deg' }] }} />
        </View>
      )}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  busy,
  disabled,
  small,
  style,
}: {
  title: string;
  onPress?: () => void;
  kind?: 'primary' | 'soft' | 'danger' | 'ghost';
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const fg = kind === 'primary' ? C.white : kind === 'danger' ? C.danger : kind === 'ghost' ? C.accentText : C.ink;
  const bg = kind === 'primary' ? C.accent : kind === 'danger' ? C.dangerSoft : kind === 'ghost' ? 'transparent' : C.raised;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(busy || disabled), busy: !!busy }}
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, minHeight: small ? 36 : 50, paddingHorizontal: small ? 14 : 22 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} color={fg} size={small ? 16 : 18} /> : null}
      <Text style={[small ? T.smallM : T.bodyM, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  on,
  onPress,
  icon,
  floating,
  tone,
  soft,
}: {
  label: string;
  on?: boolean;
  onPress?: () => void;
  icon?: IconName;
  floating?: boolean;
  tone?: Tone;
  /** Zachte aan-stand: lichtblauw vlak met blauwe tekst, voor meerkeuze. */
  soft?: boolean;
}) {
  const onBg = soft ? C.accentSoft : tone ? TONE[tone] : C.accentText;
  const onFg = soft ? C.accentText : C.white;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      hitSlop={4}
      style={({ pressed }) => [
        s.chip,
        floating ? [{ backgroundColor: 'rgba(255,255,255,0.96)' }, shadowCard] : { backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.12)' },
        on && { backgroundColor: onBg, borderColor: onBg },
        pressed && { opacity: 0.8 },
      ]}
    >
      {icon && <Icon name={icon} size={16} color={on ? onFg : C.ink2} />}
      <Text style={[T.smallM, { color: on ? onFg : C.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label?: string; hint?: string }) {
  return (
    <View style={{ gap: 8 }}>
      {label ? <Text style={T.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={C.muted}
        {...props}
        style={[s.input, props.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }, props.style]}
      />
      {hint ? <Text style={T.meta}>{hint}</Text> : null}
    </View>
  );
}

export function Avatar({ id, size = 32 }: { id?: string | null; size?: number }) {
  const { profiles, nameOf } = useAuth();
  const p = id ? profiles[id] : null;
  if (p?.photo && /^https?:/.test(p.photo)) {
    return <Image source={{ uri: p.photo }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.raised }} />;
  }
  const h = hash(id || 'x') % 360;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `hsl(${h}, 40%, 92%)`, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: FONT.sb, color: `hsl(${h}, 35%, 32%)`, fontSize: size * 0.42 }}>{nameOf(id).slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }} accessibilityLabel={`${value.toFixed(1)} van 5 sterren`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={value >= i - 0.25 ? 'star' : value >= i - 0.75 ? 'star-half' : 'star-outline'} size={size} color={C.star} />
      ))}
    </View>
  );
}

/** Lege staat of laadstaat voor lijsten. */
export function Empty({ text, loading, icon = 'file-tray-outline' }: { text: string; loading?: boolean; icon?: IconName }) {
  return (
    <View style={s.empty}>
      {loading ? <ActivityIndicator color={C.muted} /> : <TintIcon icon={icon} tint={TINT.blue} size={56} />}
      <Text style={[T.small, { textAlign: 'center' }]}>{loading ? 'Laden…' : text}</Text>
    </View>
  );
}

export function ErrorText({ text }: { text?: string | null }) {
  if (!text) return null;
  return (
    <View style={[s.row, { alignItems: 'flex-start' }]} accessibilityLiveRegion="polite">
      <Icon name="alert-circle-outline" size={16} color={C.danger} />
      <Text style={[T.small, { color: C.danger, flex: 1 }]}>{text}</Text>
    </View>
  );
}

/** Kleine knop met icoon en getal (nuttig, reacties). 44 pt raakvlak via hitSlop. */
export function Pill({ icon, label, on, onPress, a11y }: { icon: IconName; label: string; on?: boolean; onPress?: () => void; a11y?: string }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: !!on }}
      style={({ pressed }) => [s.pill, on && { backgroundColor: C.accentSoft }, pressed && { opacity: 0.7 }]}
    >
      <Icon name={icon} size={16} color={on ? C.accentText : C.muted} />
      <Text style={[T.smallM, { color: on ? C.accentText : C.ink2, fontVariant: ['tabular-nums'] }]}>{label}</Text>
    </Pressable>
  );
}

export function Tag({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'accent' | 'danger' }) {
  const bg = tone === 'accent' ? C.accentSoft : tone === 'danger' ? C.dangerSoft : C.raised;
  const fg = tone === 'accent' ? C.accentText : tone === 'danger' ? C.danger : C.ink2;
  return (
    <View style={{ backgroundColor: bg, borderRadius: R.tag, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start' }}>
      <Text style={[T.label, { color: fg }]} numberOfLines={1}>{text}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.card, borderCurve: 'continuous', padding: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.06)', ...shadowCard },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: R.pill },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  roundBadge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 18, height: 36, paddingHorizontal: 16 },
  input: { backgroundColor: C.raised, borderRadius: R.control, borderCurve: 'continuous', paddingHorizontal: 12, minHeight: 48, fontSize: 16, fontFamily: FONT.r, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 32, paddingHorizontal: 24 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: R.pill, height: 32, paddingHorizontal: 12, backgroundColor: C.raised },
});
