// Openbare toiletten via wcway.com (gratis, geen sleutel). Data: © OpenStreetMap-bijdragers, ODbL.
// Limiet: 60 verzoeken per minuut per telefoon (300 voor het kaartgebied); we vragen alleen op als je stilstaat met de kaart.
export type Toilet = {
  id: string;
  name: string | null;
  lat: number;
  lon: number;
  access_rule: 'free' | 'fee' | 'customers' | 'key' | 'scheme' | 'unknown';
  scheme_name?: string | null;
  fee?: { required: boolean | null; amount: number | null; currency: string | null };
  opening_hours: string | null;
  open_now: boolean | 'unknown';
  closes_at?: string | null;
  wheelchair: 'yes' | 'limited' | 'no' | 'unknown';
  url: string;
  distance_m?: number;
};

const BASE = 'https://wcway.com/api/v1';
export const TOILET_CREDIT = '© OpenStreetMap-bijdragers (ODbL), via wcway';

async function get(path: string) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(BASE + path, { signal: c.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('wcway gaf ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

/** Toiletten in een kaartgebied (maximaal 0,2 graad per kant). */
export async function toiletsIn(s: number, w: number, n: number, e: number): Promise<Toilet[]> {
  const js = await get(`/toilets?bbox=${[w, s, e, n].map((x) => x.toFixed(4)).join(',')}&limit=100`);
  return js.results || [];
}

/** Het dichtstbijzijnde toilet dat je zonder aankoop mag gebruiken (of anders het dichtstbijzijnde). */
export async function nearestToilet(lat: number, lon: number): Promise<Toilet | null> {
  const js = await get(`/toilets/nearest?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&limit=3`);
  const list: Toilet[] = js.results || [];
  return list.find((t) => t.access_rule !== 'customers') || list[0] || null;
}

export function accessText(t: Toilet) {
  switch (t.access_rule) {
    case 'free':
      return 'Gratis';
    case 'fee':
      return t.fee?.amount ? `Betaald (${t.fee.currency === 'EUR' || !t.fee.currency ? '€' : t.fee.currency + ' '}${String(t.fee.amount).replace('.', ',')})` : 'Betaald';
    case 'customers':
      return 'Alleen voor klanten';
    case 'key':
      return 'Met sleutel';
    case 'scheme':
      return t.scheme_name ? `Via ${t.scheme_name}` : 'Openbaar via regeling';
    default:
      return t.fee?.required === false ? 'Gratis' : 'Toegang onbekend';
  }
}

export function openText(t: Toilet) {
  if (t.open_now === true) return t.closes_at ? `Open tot ${t.closes_at.slice(11, 16)}` : 'Nu open';
  if (t.open_now === false) return 'Nu gesloten';
  return '';
}

export const walkUrl = (t: Toilet) => `https://maps.apple.com/?daddr=${t.lat},${t.lon}&dirflg=w`;
