// BusConnect ontwerpsysteem.
// Richting: nuchter, behulpzaam, snel te lezen achter het stuur. Wereld: de cabine en de wegbewijzering.
// Licht en luchtig: koele, bijna witte vlakken, witte kaarten met zachte schaduw; oranje alleen voor de primaire actie en selectie.
import type { TextStyle } from 'react-native';

export const C = {
  bg: '#F6F7F9', // pagina: koel, bijna wit (witte kaarten komen los door schaduw)
  card: '#FFFFFF', // kaart / sheet
  raised: '#EFF1F5', // invoerveld, actieve rij, zachte knop
  ink: '#101828', // primaire tekst
  ink2: '#475467', // secundaire tekst
  muted: '#667085', // meta, iconen
  line: 'rgba(16,24,40,0.07)', // haarlijn
  accent: '#C2410C', // merkkleur: gedempt oranje, voor de primaire actie en selectie (wit erop ≥ 4.5)
  sign: '#3D5AFE', // blauw van het P-bord (verkeersbord), alleen voor parkings
  accentText: '#B23A0A', // oranje als tekst op licht (contrast ≥ 4.5)
  accentSoft: '#FFF1E8',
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
  comm: '#C2410C', // community: merkoranje
  news: '#13265C', // nieuws: nachtblauw
  hang: '#C2410C', // chat: merkoranje (eigen berichten)
  acc: '#1D2939', // account: koel antraciet (standaardbanner)
  mod: '#1D2939', // beheer: koel antraciet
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
export const R = { tag: 8, control: 16, card: 24, sheet: 30, pill: 999 };

/** Ruimte onder de inhoud van een tab, zodat niets achter de zwevende tabbalk verdwijnt. */
export const tabPad = (bottomInset: number) => Math.max(bottomInset, 16) + 72;

/** Zachte, zwevende schaduw voor kaarten (geen kleur, alleen diepte). */
export const shadowCard = {
  shadowColor: '#101828',
  shadowOpacity: 0.07,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 8 },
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
