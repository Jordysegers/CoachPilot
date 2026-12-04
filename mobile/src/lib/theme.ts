// Coachpilot ontwerpsysteem.
// Richting: nuchter, behulpzaam, snel te lezen achter het stuur. Wereld: de cabine en de wegbewijzering.
// Rustige neutrale vlakken; merkblauw alleen voor de primaire actie, selectie en het P-bord.
import type { TextStyle } from 'react-native';

export const C = {
  bg: '#EFEEEA', // pagina: licht asfaltgrijs, warm (niet wit, zodat witte kaarten loskomen)
  card: '#FFFFFF', // kaart / sheet
  raised: '#E7E5E0', // invoerveld, actieve rij, zachte knop
  ink: '#14161F', // primaire tekst
  ink2: '#4B5262', // secundaire tekst
  muted: '#6B7183', // meta, iconen
  line: 'rgba(20,22,31,0.08)', // haarlijn
  accent: '#BF5521', // merkkleur: gedempt oranje, voor de primaire actie en selectie (wit erop ≥ 4.5)
  sign: '#3D5AFE', // blauw van het P-bord (verkeersbord), alleen voor parkings
  accentText: '#A84A18', // oranje als tekst op licht (contrast ≥ 4.5)
  accentSoft: '#FBEDE4',
  /** Goud: het gekozen goede antwoord. */
  gold: '#C98A0B',
  goldSoft: '#FFF6DF',
  select: '#FFC83D', // geel: alleen de geselecteerde parking op de kaart
  danger: '#DC2626',
  dangerSoft: '#FDECEC',
  ok: '#16A34A',
  star: '#E6A01E',
  white: '#FFFFFF',
};

/**
 * Sectietonen: elke tab een eigen blauw, van lichtblauw tot nachtblauw.
 * Alleen voor het bord naast de titel en de ene bord-kaart per tab; de rest blijft neutraal.
 * Alle tonen halen ≥ 4.5 contrast met witte tekst.
 */
export const TONE = {
  park: '#3D5AFE', // kaart: het P-bord
  comm: '#BF5521', // community: merkoranje
  news: '#13265C', // nieuws: nachtblauw
  hang: '#BF5521', // chat: merkoranje (eigen berichten)
  acc: '#3A3633', // account: warm antraciet (standaardbanner)
  mod: '#3A3633', // beheer: warm antraciet
};
export type Tone = keyof typeof TONE;

/**
 * Zachte pasteltinten voor kleine accenten: labels, icoonrondjes, statussen.
 * bg is het vlakje, fg de tekst of het icoon erop (contrast ≥ 4.5).
 */
export const TINT = {
  blue: { bg: '#E8EDFF', fg: '#2E47D6' },
  green: { bg: '#E2F3EA', fg: '#1D7247' },
  amber: { bg: '#FDF1D8', fg: '#8F5A06' },
  rose: { bg: '#FCE8E6', fg: '#B0352A' },
  violet: { bg: '#EFE9FB', fg: '#6141B8' },
  sky: { bg: '#E2F0FB', fg: '#1B62B8' },
};
export type TintName = keyof typeof TINT;
/** Tint op basis van een kleurtoon (categorieën hebben een hue). */
export const hueTint = (h: number) => ({ bg: `hsl(${h}, 70%, 94%)`, fg: `hsl(${h}, 55%, 32%)` });

// Ronder, zoals iOS 26: concentrische hoeken, knoppen als capsule.
export const R = { tag: 8, control: 14, card: 22, sheet: 28, pill: 999 };

/** Ruimte onder de inhoud van een tab, zodat niets achter de zwevende tabbalk verdwijnt. */
export const tabPad = (bottomInset: number) => Math.max(bottomInset, 16) + 72;

/** Zachte, zwevende schaduw voor kaarten (geen kleur, alleen diepte). */
export const shadowCard = {
  shadowColor: '#1B2340',
  shadowOpacity: 0.06,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
};

export const SP = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 24, xxxl: 32 };

export const shadowSm = {
  shadowColor: '#000',
  shadowOpacity: 0.05,
  shadowRadius: 2,
  shadowOffset: { width: 0, height: 1 },
  elevation: 1,
};
export const shadowFloat = {
  shadowColor: '#1B2340',
  shadowOpacity: 0.12,
  shadowRadius: 20,
  shadowOffset: { width: 0, height: 8 },
  elevation: 4,
};

export const FONT = {
  r: 'PlusJakartaSans_400Regular',
  m: 'PlusJakartaSans_500Medium',
  sb: 'PlusJakartaSans_600SemiBold',
  ri: 'PlusJakartaSans_400Regular_Italic',
  sbi: 'PlusJakartaSans_600SemiBold_Italic',
};

const t = (fontFamily: string, fontSize: number, lineHeight: number, color = C.ink): TextStyle => ({
  fontFamily,
  fontSize,
  lineHeight,
  color,
});

/** Typeschaal: grootte en kleur geven hiërarchie, gewicht blijft 400–600. */
export const T = {
  title: { ...t(FONT.sb, 34, 40), letterSpacing: -0.9 },
  h2: { ...t(FONT.sb, 22, 28), letterSpacing: -0.3 },
  h3: t(FONT.sb, 16, 22),
  body: t(FONT.r, 15, 22),
  bodyM: t(FONT.m, 15, 22),
  small: t(FONT.r, 13, 18, C.ink2),
  smallM: t(FONT.m, 13, 18),
  meta: { ...t(FONT.r, 12, 16, C.muted), fontVariant: ['tabular-nums'] } as TextStyle,
  label: t(FONT.m, 12, 16, C.muted),
};
