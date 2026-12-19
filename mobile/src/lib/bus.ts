// Mijn bus: afmetingen, gewicht en euroklasse. Op te halen via het kenteken (RDW open data),
// daarna zelf aan te vullen (de RDW geeft meestal geen hoogte). Alleen op dit toestel bewaard.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export type Bus = {
  plate?: string;
  /** lengte in meters */
  l: number;
  /** breedte in meters */
  w: number;
  /** hoogte in meters */
  h: number;
  /** toegestane maximum massa in ton */
  t: number;
  /** euroklasse 1–6; 0 = geen diesel (elektrisch, waterstof) */
  euro?: number;
  fuel?: string;
  make?: string;
  model?: string;
  seats?: number;
  apk?: string;
  tacho?: string;
};

/** Als je nog niets invulde: een gewone touringcar. */
export const BUS_DEFAULT: Bus = { l: 13.5, w: 2.55, h: 3.9, t: 24 };

const KEY = 'cp-bus';
let value: Bus | null = null;
let loaded = false;
const subs = new Set<(v: Bus | null) => void>();

AsyncStorage.getItem(KEY)
  .then((v) => {
    try {
      const d = v ? JSON.parse(v) : null;
      // De web-app bewaart { h, l, t }; vul aan waar nodig.
      value = d && d.l ? { ...BUS_DEFAULT, ...d } : null;
    } catch {}
    loaded = true;
    subs.forEach((f) => f(value));
  })
  .catch(() => (loaded = true));

export function saveBus(b: Bus | null) {
  value = b;
  subs.forEach((f) => f(value));
  (b ? AsyncStorage.setItem(KEY, JSON.stringify(b)) : AsyncStorage.removeItem(KEY)).catch(() => {});
}

/** Jouw bus, of null als je die nog niet invulde. */
export function useBus() {
  const [v, setV] = useState<Bus | null>(value);
  const [ready, setReady] = useState(loaded);
  useEffect(() => {
    const f = (b: Bus | null) => {
      setV(b);
      setReady(true);
    };
    subs.add(f);
    if (loaded) f(value);
    return () => void subs.delete(f);
  }, []);
  return { bus: v, ready };
}

export const n1 = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
export const busLine = (b: Bus) => `${n1(b.l)} m lang · ${n1(b.h)} m hoog · ${n1(b.t)} t`;
export const euroLabel = (e?: number) => (e === 0 ? 'Geen diesel' : e ? 'Euro ' + e : 'Onbekend');

export const plateNorm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Kenteken met streepjes, zoals op de plaat: 12-ABC-3. */
export function plateFmt(raw: string) {
  const k = plateNorm(raw);
  if (k.length !== 6) return k;
  // Groepen wisselen tussen letters en cijfers.
  const parts: string[] = [];
  let cur = '';
  for (const ch of k) {
    if (cur && /\d/.test(ch) !== /\d/.test(cur[cur.length - 1])) {
      parts.push(cur);
      cur = '';
    }
    cur += ch;
  }
  parts.push(cur);
  // Twee groepen van 3 (bijv. 12ABC3 → 12-ABC-3 al goed; ABC123 → ABC-12-3?) volgens de RDW: 3+3 wordt 2+2+2 niet altijd.
  if (parts.length === 2) {
    const [a, b] = parts;
    if (a.length === 4) return `${a.slice(0, 2)}-${a.slice(2)}-${b}`;
    if (b.length === 4) return `${a}-${b.slice(0, 2)}-${b.slice(2)}`;
    return `${a}-${b}`;
  }
  return parts.join('-');
}

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };
const ymd = (s?: string) => (s && /^\d{8}$/.test(s) ? `${s.slice(6, 8)}-${s.slice(4, 6)}-${s.slice(0, 4)}` : undefined);

/** Haal de gegevens van een Nederlands kenteken op bij de RDW (open data, geen sleutel nodig). */
export async function lookupPlate(raw: string): Promise<Partial<Bus>> {
  const k = plateNorm(raw);
  if (k.length < 4) throw new Error('Vul een kenteken in');
  const base = 'https://opendata.rdw.nl/resource/';
  const get = async (set: string) => {
    const r = await fetch(`${base}${set}.json?kenteken=${k}`);
    if (!r.ok) throw new Error('De RDW reageerde niet (' + r.status + ')');
    return (await r.json()) as any[];
  };
  const [veh, fuel] = await Promise.all([get('m9d7-ebf2'), get('8ys7-d773').catch(() => [] as any[])]);
  const v = veh[0];
  if (!v) throw new Error('Kenteken niet gevonden bij de RDW');
  const num = (x: any) => (x == null || x === '' ? undefined : Number(x));
  const out: Partial<Bus> = { plate: k };
  if (num(v.lengte)) out.l = num(v.lengte)! / 100;
  if (num(v.breedte)) out.w = num(v.breedte)! / 100;
  if (num(v.hoogte_voertuig)) out.h = num(v.hoogte_voertuig)! / 100;
  const mass = num(v.toegestane_maximum_massa_voertuig) || num(v.technische_max_massa_voertuig);
  if (mass) out.t = Math.round(mass / 100) / 10;
  if (num(v.aantal_zitplaatsen)) out.seats = num(v.aantal_zitplaatsen);
  out.make = v.merk || undefined;
  out.model = v.handelsbenaming || undefined;
  out.apk = ymd(v.vervaldatum_apk);
  out.tacho = ymd(v.vervaldatum_tachograaf);
  // Brandstof en euroklasse. Elektrisch of waterstof: geen euroklasse nodig.
  const kinds = fuel.map((f) => String(f.brandstof_omschrijving || ''));
  out.fuel = kinds.filter(Boolean).join(' + ') || undefined;
  if (kinds.length && !kinds.some((s) => /diesel|benzine|lpg|cng|lng/i.test(s))) out.euro = 0;
  else {
    for (const f of fuel) {
      const m = String(f.uitlaatemissieniveau || '').toUpperCase().match(/EURO\s*([IVX]+|\d)/);
      const e = m ? ROMAN[m[1]] || Number(m[1]) : Number(f.emissiecode_omschrijving);
      if (e >= 1 && e <= 6) out.euro = Math.max(out.euro || 0, e);
    }
  }
  return out;
}
