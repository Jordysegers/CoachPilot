// NDW open data via de Vercel-functies van de website:
// - /api/zones: milieuzones die voor bussen gelden (paarse zones)
// - /api/limits: verkeersborden met doorrijhoogte (C19), maximaal gewicht (C21) en maximale lengte (C17)
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { Bus } from './bus';
import { API_BASE } from './config';

export type LatLng = { latitude: number; longitude: number };
export type Zone = {
  id: string;
  town: string;
  /** minimale euroklasse voor dieselbussen */
  min: number;
  from?: string;
  until?: string;
  url?: string;
  /** polygonen: buitenrand + gaten */
  polys: { outer: LatLng[]; holes: LatLng[][] }[];
  center: LatLng;
  box: [number, number, number, number]; // minLat, minLon, maxLat, maxLon
};
/** [lat, lon, soort (h hoogte, t gewicht, l lengte), waarde, straat] */
export type Limit = [number, number, 'h' | 't' | 'l', number, string, number?];

// Plaatsnaam bij een zone: de NDW-data heeft vaak geen gemeente, dus de dichtstbijzijnde stad.
const TOWNS: [string, number, number][] = [
  ['Amsterdam', 52.372, 4.893], ['Utrecht', 52.091, 5.122], ['Den Haag', 52.078, 4.299], ['Rijswijk', 52.036, 4.325],
  ['Rotterdam', 51.922, 4.479], ['Arnhem', 51.985, 5.899], ['Eindhoven', 51.441, 5.47], ['Delft', 52.011, 4.357],
  ['Maastricht', 50.851, 5.69], ['Tilburg', 51.56, 5.091], ['Breda', 51.589, 4.776], ['Leiden', 52.16, 4.497],
  ['Haarlem', 52.381, 4.636], ['Maasvlakte', 51.955, 4.03], ['Nijmegen', 51.842, 5.853], ['Groningen', 53.219, 6.567], ['Den Bosch', 51.69, 5.304],
];

const KM = (a: LatLng, b: LatLng) => {
  const dx = (a.longitude - b.longitude) * 111.32 * Math.cos(((a.latitude + b.latitude) / 2) * (Math.PI / 180));
  const dy = (a.latitude - b.latitude) * 110.57;
  return Math.sqrt(dx * dx + dy * dy);
};

function ringCenter(ring: LatLng[]) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j].longitude * ring[i].latitude - ring[i].longitude * ring[j].latitude;
    a += f;
    cx += (ring[j].longitude + ring[i].longitude) * f;
    cy += (ring[j].latitude + ring[i].latitude) * f;
  }
  return a ? { latitude: cy / (3 * a), longitude: cx / (3 * a), area: Math.abs(a) } : { ...ring[0], area: 0 };
}

function toZone(f: any): Zone | null {
  const g = f.geometry;
  const list: number[][][][] = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
  const polys = list
    .map((poly) => poly.map((ring) => ring.map(([lon, lat]) => ({ latitude: lat, longitude: lon }))))
    .filter((p) => p[0]?.length > 2)
    .map(([outer, ...holes]) => ({ outer, holes }));
  if (!polys.length) return null;
  let best = { latitude: 0, longitude: 0, area: -1 };
  const box: Zone['box'] = [90, 180, -90, -180];
  polys.forEach(({ outer }) => {
    const c = ringCenter(outer);
    if (c.area > best.area) best = c;
    outer.forEach((p) => {
      box[0] = Math.min(box[0], p.latitude);
      box[1] = Math.min(box[1], p.longitude);
      box[2] = Math.max(box[2], p.latitude);
      box[3] = Math.max(box[3], p.longitude);
    });
  });
  const center = { latitude: best.latitude, longitude: best.longitude };
  const p = f.properties || {};
  const near = TOWNS.map(([n, la, lo]) => ({ n, d: KM(center, { latitude: la, longitude: lo }) })).sort((a, b) => a.d - b.d)[0];
  // Euroklasse uit de NDW-regels; waarden onder Euro 3 zijn geen echte buszone-eis, dan geldt Euro 6.
  const cls = (p.bus || []).map((c: string) => Number(String(c).replace(/\D/g, ''))).filter((n: number) => n >= 3 && n <= 6);
  return {
    id: String(p.id || p.name) + ':' + center.latitude.toFixed(3),
    town: p.town || (near && near.d < 15 ? near.n : 'Milieuzone'),
    min: cls.length ? Math.min(...cls) : 6,
    from: p.from || undefined,
    until: p.until || undefined,
    url: p.url || undefined,
    polys,
    center,
    box,
  };
}

// ---- ophalen met een kopie op het toestel (zones 1 dag, borden 7 dagen) ----
type Cache<T> = { at: number; data: T };
const mem: Record<string, any> = {};
const inflight: Record<string, Promise<any> | undefined> = {};

async function cached<T>(key: string, maxAge: number, load: () => Promise<T>): Promise<T> {
  if (mem[key]) return mem[key];
  if (inflight[key]) return inflight[key]!;
  inflight[key] = (async () => {
    let old: Cache<T> | null = null;
    try {
      const s = await AsyncStorage.getItem(key);
      old = s ? JSON.parse(s) : null;
    } catch {}
    if (old && Date.now() - old.at < maxAge) return (mem[key] = old.data);
    try {
      const data = await load();
      AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), data })).catch(() => {});
      return (mem[key] = data);
    } catch (e) {
      if (old) return (mem[key] = old.data); // liever oude gegevens dan niets
      throw e;
    }
  })().finally(() => (inflight[key] = undefined));
  return inflight[key]!;
}

async function getJson(path: string) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 45000);
  try {
    const r = await fetch(API_BASE + path, { signal: c.signal });
    const js = await r.json();
    if (!r.ok || js.error) throw new Error(js.error || 'fout ' + r.status);
    return js;
  } catch (e: any) {
    throw new Error(e?.name === 'AbortError' ? 'Het NDW reageerde niet op tijd' : e?.message || String(e));
  } finally {
    clearTimeout(t);
  }
}

export const loadZones = () =>
  cached('cp-ndw-zones-v1', 864e5, async () => {
    const js = await getJson('/api/zones');
    return (js.features || []).map(toZone).filter(Boolean) as Zone[];
  });

export const loadLimits = () =>
  cached('cp-ndw-limits-v1', 7 * 864e5, async () => {
    const js = await getJson('/api/limits?v=3');
    return (js.items || []).filter((x: any) => Array.isArray(x) && x.length >= 4) as Limit[];
  });

/** Laadt iets pas als `on` waar is; geeft data, of een foutmelding. */
export function useNdw<T>(on: boolean, load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!on || data) return;
    let live = true;
    setBusy(true);
    setErr(null);
    load()
      .then((d) => live && setData(d))
      .catch((e) => live && setErr(e.message || String(e)))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, err, busy };
}

// ---- regels ----
/** Geldt dit bord voor jouw bus? (bord 3,5 m en bus 3,8 m hoog → ja) */
export const limitHits = (it: Limit, b: Bus) => (it[2] === 'h' ? b.h > it[3] : it[2] === 't' ? b.t > it[3] : b.l > it[3]);
export const LIMIT_NL = { h: 'Doorrijhoogte', t: 'Maximaal gewicht', l: 'Maximale lengte' } as const;
export const fmtLimit = (it: Limit) => String(it[3]).replace('.', ',') + (it[2] === 't' ? ' t' : ' m');

/** Mag jouw bus deze zone in? null = onbekend (euroklasse niet ingevuld). */
export const zoneOk = (z: Zone, b: Bus | null) => (b?.euro == null ? null : b.euro === 0 || b.euro >= z.min);
export const zoneFuture = (z: Zone) => !!(z.from && new Date(z.from) > new Date());
export const zoneEnds = (z: Zone) => (z.until && new Date(z.until).getFullYear() < 2100 ? z.until : undefined);

function inRing(p: LatLng, ring: LatLng[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (a.latitude > p.latitude !== b.latitude > p.latitude && p.longitude < ((b.longitude - a.longitude) * (p.latitude - a.latitude)) / (b.latitude - a.latitude) + a.longitude)
      inside = !inside;
  }
  return inside;
}
export function inPolygon(p: LatLng, outer: LatLng[], holes: LatLng[][] = []) {
  return inRing(p, outer) && !holes.some((h) => inRing(p, h));
}
export function inZone(p: LatLng, z: Zone) {
  if (p.latitude < z.box[0] || p.latitude > z.box[2] || p.longitude < z.box[1] || p.longitude > z.box[3]) return false;
  return z.polys.some((q) => inPolygon(p, q.outer, q.holes));
}

/** Afstand in meters van punt p tot het lijnstuk a–b. */
export function distToSeg(p: LatLng, a: LatLng, b: LatLng) {
  const k = Math.cos((p.latitude * Math.PI) / 180) * 111320;
  const ax = (a.longitude - p.longitude) * k, ay = (a.latitude - p.latitude) * 110570;
  const bx = (b.longitude - p.longitude) * k, by = (b.latitude - p.latitude) * 110570;
  const dx = bx - ax, dy = by - ay;
  const L = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L));
  const x = ax + t * dx, y = ay + t * dy;
  return Math.sqrt(x * x + y * y);
}
