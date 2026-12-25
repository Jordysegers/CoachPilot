// Vaste lijsten uit de web-app (index.html): voorzieningen, categorieën, rollen, reviewtags.
import { bbToHtml } from './bbcode';
import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';
import BASE from '../data/parkings.json';

type Icon = ComponentProps<typeof Ionicons>['name'];

export const SVC: Record<string, [string, Icon]> = {
  wc: ['Toilet', 'male-female-outline'],
  douche: ['Douche', 'rainy-outline'],
  stroom: ['230V stroom', 'flash-outline'],
  water: ['Drinkwater', 'water'],
  wifi: ['Wifi', 'wifi'],
  bewaakt: ['Bewaakt / camera', 'shield-checkmark-outline'],
  nacht: ['Overnachten', 'moon-outline'],
  afval: ['Toiletlozing / afval', 'trash-outline'],
  lounge: ['Rustruimte / lounge', 'cafe-outline'],
  was: ['Buswasstraat', 'sparkles-outline'],
  adblue: ['Tankstation', 'speedometer-outline'],
  parkeren: ['Parkeren', 'car-outline'],
  betaald: ['Betaald parkeren', 'cash-outline'],
  checkpoint: ['Betaalpunt (check-point)', 'location-outline'],
  ov: ['Stadsbus / OV', 'bus'],
  restaurant: ['Restaurant', 'restaurant-outline'],
  winkel: ['Winkel', 'basket-outline'],
  apotheek: ['Apotheek', 'medkit-outline'],
  invalide: ['Mindervalidenvoorziening', 'accessibility-outline'],
  politie: ['Politie', 'shield-outline'],
  tankkaart: ['Tankpas (UTA / DKV / Routex)', 'card-outline'],
};
export const FILTER_SVC = ['wc', 'nacht', 'afval', 'was'];
/** Aanwezige voorzieningen eerst, daarna de belangrijkste ontbrekende. */
export const SVC_KEYS_ORDER = (have: string[] = []) => {
  const core = ['parkeren', 'wc', 'douche', 'stroom', 'water', 'nacht', 'bewaakt', 'afval'];
  return [...have.filter((k) => SVC[k]), ...core.filter((k) => SVC[k] && !have.includes(k))];
};

export const COUNTRIES_NL: Record<string, string> = {
  NL: 'Nederland', BE: 'België', DE: 'Duitsland', FR: 'Frankrijk', LU: 'Luxemburg',
  AT: 'Oostenrijk', CZ: 'Tsjechië', XX: 'Ander land',
};

export type Parking = {
  id: string;
  name: string;
  city?: string;
  country?: string;
  lat: number;
  lon: number;
  address?: string;
  postcode?: string;
  kind?: string;
  svc?: string[];
  price?: string;
  note?: string;
  hours?: string;
  phone?: string;
  spots?: number;
  maxh?: string;
  photos?: string[];
  deleted?: boolean;
  isNew?: boolean;
};

export const BASE_PARKINGS = BASE as Parking[];

/** Zelfde samenvoeging als applyParkings() in de web-app. */
export function mergeParkings(docs: Record<string, Partial<Parking>>): Parking[] {
  const list: Parking[] = BASE_PARKINGS.map((p) => ({ ...p, ...(docs[p.id] || {}), id: p.id }));
  for (const [id, d] of Object.entries(docs)) {
    if (d.isNew && !BASE_PARKINGS.some((b) => b.id === id) && typeof d.lat === 'number') {
      list.push({ ...(d as Parking), id });
    }
  }
  return list.filter((p) => !p.deleted);
}

export function kindOf(p: Parking) {
  const sv = p.svc || [];
  if (sv.includes('parkeren')) return sv.includes('betaald') || p.kind === 'paid' ? 'Betaalde parkeerplaats' : 'Parkeerplaats';
  if (sv.includes('instap')) return 'Stopplaats';
  return ({ park: 'Parkeerplaats', stop: 'Stopplaats', paid: 'Betaalde parkeerplaats' } as Record<string, string>)[p.kind || ''] || 'Parkeerplaats';
}

export const isStop = (p: Parking) => kindOf(p) === 'Stopplaats';

export type Closure = {
  type?: 'perm' | 'temp';
  state?: string;
  until?: string;
  at?: number;
  reason?: string;
  note?: string;
  by?: string;
  approved?: boolean;
  parking?: string;
  parkingName?: string;
};
export const CLOSE_REASONS = ['Onderhoud', 'Werkzaamheden', 'Evenement', 'Afgesloten door gemeente', 'Vol / niet bereikbaar', 'Anders'];
/** Zelfde regels als activeClosure() in de web-app. */
export function activeClosure(p: Parking & { closed?: boolean; closedReason?: string }, c?: Closure | null): Closure | null {
  if (p.closed) return { type: 'perm', reason: p.closedReason || '' };
  if (!c || c.state === 'open') return null;
  if (c.type === 'temp') {
    if (c.until) {
      if (new Date(c.until + 'T23:59:59') < new Date()) return null;
    } else if (Date.now() - (c.at || 0) > 30 * 86400000) return null;
  }
  return c;
}

export type Category = { id: string; t: string; d: string; ic: Icon; hue: number };
export const DEFAULT_CATS: Category[] = [
  { id: 'parkeren', t: 'Parkeren & overnachten', d: 'Busparkings, vrije plekken, nachtparkeren', ic: 'car-outline', hue: 228 },
  { id: 'rijtijden', t: 'Rij- en rusttijden', d: 'Tachograaf, 12-dagenregeling, controles', ic: 'time-outline', hue: 275 },
  { id: 'routes', t: 'Routes, tol & milieuzones', d: 'Vignetten, LEZ/ZTL, wegwerkzaamheden', ic: 'map-outline', hue: 160 },
  { id: 'hotels', t: 'Hotels & chauffeurskamers', d: 'Waar ben je welkom met de bus', ic: 'bed-outline', hue: 28 },
  { id: 'techniek', t: 'Bus & techniek', d: 'Pech, AdBlue, onderhoud onderweg', ic: 'construct-outline', hue: 2 },
  { id: 'werk', t: 'Werk & vacatures', d: 'Ritten, inval, vaste banen', ic: 'bus-outline', hue: 196 },
  { id: 'algemeen', t: 'Koffiehoek', d: 'Alles wat nergens anders past', ic: 'cafe-outline', hue: 45 },
];
export const catOf = (id?: string) =>
  DEFAULT_CATS.find((c) => c.id === id) || { id: id || 'x', t: 'Overig', d: '', ic: 'chatbubble-outline' as Icon, hue: 220 };

export const ROLES = ['Touringcarchauffeur', 'Planner', 'Ondernemer / eigenaar', 'Reisleider', 'Reiziger / groepsorganisator', 'Anders'];

export const REVIEW_TAGS = ['Veilig', 'Schoon', 'Ruim', "Rustig 's nachts", 'Makkelijk in te rijden', 'Vaak vol', 'Duur'];

export const UNAME_RE = /^[a-z0-9_]{3,20}$/;
export const cleanU = (u?: string) => String(u || '').trim().toLowerCase().replace(/^@/, '');

/* ---- datatypes van de community ---- */
export type Profile = {
  name: string;
  username?: string;
  role?: string;
  company?: string;
  base?: string;
  since?: string;
  bio?: string;
  photo?: string;
  /** Achtergrondfoto boven het profiel (alleen in de app). */
  banner?: string;
  joinedAt?: number;
  accountId?: string;
};

export type Post = {
  title: string;
  body: string;
  bodyHtml?: string;
  cat?: string;
  author: string;
  createdAt: number;
  lastAt: number;
  replyCount?: number;
  likes?: string[];
  photos?: string[];
  pinned?: boolean;
  deleted?: boolean;
  closed?: boolean;
  place?: { id: string; name: string } | null;
  /** Plaatsnaam bij een foto (vrij tekstveld, bijv. 'Goes'). */
  where?: string;
  mentions?: unknown[];
  /** Door de vraagsteller gekozen goed antwoord (id van de reactie). */
  bestReply?: string | null;
  /** 'tip' = een melding voor collega's (geen vraag). 'photo' = een foto voor vrienden en collega's. Leeg = vraag. */
  type?: 'tip' | 'photo';
};

export type Reply = {
  text: string;
  textHtml?: string;
  author: string;
  createdAt: number;
  likes?: string[];
  parent?: string | null;
  replyTo?: string | null;
  photos?: string[];
  deleted?: boolean;
  mentions?: unknown[];
};

export type News = {
  title: string;
  body?: string;
  bodyHtml?: string;
  photo?: string;
  source?: string;
  sourceName?: string;
  pinned?: boolean;
  deleted?: boolean;
  commentCount?: number;
  author?: string;
  createdAt: number;
};

export type Review = { parking: string; author: string; stars: number; tags?: string[]; text?: string; createdAt: number };

export type HangoutMsg = { text: string; author: string; createdAt: number; photos?: string[]; deleted?: boolean };

/* ---- tekst ---- */
export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** HTML voor de website; BBCode wordt opmaak. */
export const textToHtml = (s: string) => bbToHtml(s);

/** Plattere tekst uit HTML van de web-editor (voor als `body` leeg is). */
export function htmlToText(html?: string) {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|blockquote)>/gi, '\n')
    .replace(/<li>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function ago(ts?: number) {
  if (!ts) return '';
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'zojuist';
  if (s < 3600) return Math.floor(s / 60) + ' min geleden';
  if (s < 86400) return Math.floor(s / 3600) + ' uur geleden';
  const d = Math.floor(s / 86400);
  if (d < 7) return d === 1 ? 'gisteren' : d + ' dagen geleden';
  return new Date(ts).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: d > 300 ? 'numeric' : undefined });
}

/** Afstand in km (haversine). */
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const fmtKm = (d: number) => (d < 1 ? Math.round(d * 1000) + ' m' : d < 10 ? d.toFixed(1).replace('.', ',') + ' km' : Math.round(d) + ' km');

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export const hostOf = (u?: string) => {
  try {
    return u ? new URL(u).hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
};

/** Een foto-bericht (social), geen vraag: hoort niet bij Vragen. */
export const isPhotoPost = (p: { type?: string }) => p.type === 'photo';
