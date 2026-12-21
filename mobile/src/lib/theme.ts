// BusConnect ontwerpsysteem.
// Richting: nuchter, behulpzaam, snel te lezen achter het stuur. Wereld: de cabine en de wegbewijzering.
// Licht en luchtig: koele, bijna witte vlakken, witte kaarten met zachte schaduw; oranje alleen voor de primaire actie en selectie.
import type { TextStyle } from 'react-native';

export const C = {
  bg: '#F2F2F7', // iOS gegroepeerde achtergrond
  card: '#FFFFFF',
  raised: 'rgba(118,118,128,0.12)', // iOS zoekveld / zachte knop
  ink: '#000000',
  ink2: '#3C3C43',
  muted: 'rgba(60,60,67,0.6)',
  line: 'rgba(60,60,67,0.18)', // iOS scheidingslijn
  accent: '#C2410C', // merkoranje: knoppen, links, selectie (wit erop ≥ 4.5)
  sign: '#3D5AFE', // blauw van het P-bord, alleen voor parkings
  stop: '#0F8A5F', // groen voor stopplaatsen (in- en uitstappen), zodat je ze los van parkings ziet
  accentText: '#B23A0A', // oranje als tekst op licht
  accentSoft: '#FFF1E8',
  gold: '#C98A0B',
  goldSoft: '#FFF6DF',
  select: '#FFC83D',
  danger: '#E5484D',
  dangerSoft: '#FDECEC',
  ok: '#34A853',
  star: '#FF9500',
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
  hang: '#C2410C', // chat: eigen berichten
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
export const R = { tag: 8, control: 14, card: 18, sheet: 24, pill: 999 };

/** Ruimte onder de inhoud van een tab, zodat niets achter de zwevende tabbalk verdwijnt. */
export const tabPad = (bottomInset: number) => Math.max(bottomInset, 16) + 72;

/** Zachte, zwevende schaduw voor kaarten (geen kleur, alleen diepte). */
export const shadowCard = {
  shadowColor: '#000',
  shadowOpacity: 0,
  shadowRadius: 0,
  shadowOffset: { width: 0, height: 0 },
  elevation: 0,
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

/** Systeemlettertype (SF Pro op iOS); gewicht via fontWeight. */
export const FONT = { r: undefined, m: undefined, sb: undefined, ri: undefined, sbi: undefined } as Record<string, string | undefined>;
export const F = {
  r: { fontWeight: '400' },
  m: { fontWeight: '500' },
  sb: { fontWeight: '600' },
  b: { fontWeight: '700' },
  ri: { fontStyle: 'italic' },
  sbi: { fontWeight: '600', fontStyle: 'italic' },
} satisfies Record<string, TextStyle>;

const t = (w: TextStyle, fontSize: number, lineHeight: number, color = C.ink): TextStyle => ({
  ...w,
  fontSize,
  lineHeight,
  color,
});

/** Typeschaal: grootte en kleur geven hiërarchie, gewicht blijft 400–600. */
export const T = {
  title: { ...t(F.b, 34, 41), letterSpacing: 0.4 },
  h2: { ...t(F.b, 22, 28), letterSpacing: -0.3 },
  h3: t(F.sb, 17, 22),
  body: t(F.r, 17, 22),
  bodyM: t(F.m, 17, 22),
  small: t(F.r, 15, 20, C.ink2),
  smallM: t(F.m, 15, 20),
  meta: { ...t(F.r, 13, 18, C.muted), fontVariant: ['tabular-nums'] } as TextStyle,
  label: t(F.r, 13, 18, C.muted),
};
