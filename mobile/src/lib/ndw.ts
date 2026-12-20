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

// ---- controle of een bord echt op je route staat ----

/** Geslotenverklaring uit het NDW: C1 (alle verkeer), C7a (bussen), C12 (motorvoertuigen). */
export type Closure = { lat: number; lon: number; code: 'C1' | 'C7a' | 'C12'; road: string; town: string; texts: string[]; wvk: number };
export const CLOSURE_NL: Record<Closure['code'], string> = {
  C1: 'Gesloten voor alle verkeer',
  C7a: 'Gesloten voor bussen',
  C12: 'Gesloten voor motorvoertuigen',
};

/** Geslotenverklaringen in een gebied, rechtstreeks bij het NDW (open data, geen sleutel). */
export async function loadClosures(box: [number, number, number, number]): Promise<Closure[]> {
  const [s, w, n, e] = box;
  const url =
    'https://data.ndw.nu/api/rest/static-road-data/traffic-signs/v4/current-state?rvvCode=C1&rvvCode=C7a&rvvCode=C12&bbox=' +
    [w, s, e, n].map((x) => x.toFixed(4)).join(',');
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 30000);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('NDW gaf ' + r.status);
    const js: any = await r.json();
    const list: any[] = Array.isArray(js) ? js : js.features || js.items || [];
    return list
      .filter((f) => f?.geometry?.coordinates && (f.properties?.status || 'PLACED') !== 'REMOVED')
      .map((f) => {
        const p = f.properties || {};
        return {
          lat: f.geometry.coordinates[1],
          lon: f.geometry.coordinates[0],
          code: (/^C7a$/i.test(p.rvvCode) ? 'C7a' : String(p.rvvCode).toUpperCase()) as Closure['code'],
          road: p.roadName || '',
          town: p.townName || '',
          texts: (p.textSigns || []).map((x: any) => String(x?.text || '').replace(/\s+/g, ' ').trim()).filter(Boolean),
          wvk: Number(p.roadSectionId) || 0,
        };
      })
      .filter((x) => x.code === 'C1' || x.code === 'C7a' || x.code === 'C12');
  } finally {
    clearTimeout(t);
  }
}

// Wegvakken (NWB) via de Vercel-functie van de website; blijven bewaard zolang de app open is.
type Road = { c: [number, number][]; t: string };
const roadCache = new Map<number, Road | null>();
// Fietspad, voetpad, voetgangerszone, ruiterpad e.d.: daar rijdt een bus toch niet.
const ROAD_SKIP = /^(FP|VP|VZ|RP|FPR|VPR|BVP|ST)$/i;
// Parallelwegen, ventwegen en dergelijke liggen vaak maar 5–10 m naast de hoofdweg (die vaak dezelfde naam heeft):
// daar moet de route er echt óp liggen, niet ernaast.
const ROAD_SIDE = /^(PAR|VWG|PKP|PKB|PST|BST|TN|CADO|VDF|VDV)$/i;

export async function loadRoads(items: { wvk: number; lat: number; lon: number }[]) {
  const need = items.filter((x) => x.wvk && !roadCache.has(x.wvk));
  for (let i = 0; i < need.length; i += 100) {
    const part = need.slice(i, i + 100);
    try {
      const js = await getJson('/api/roads?v=3&ids=' + part.map((x) => `${x.wvk}:${x.lat.toFixed(5)}:${x.lon.toFixed(5)}`).join(','));
      part.forEach((x) => roadCache.set(x.wvk, js.roads?.[x.wvk] || null));
    } catch {
      // later opnieuw proberen
    }
  }
  return roadCache;
}

/**
 * Rijdt de route over dit wegvak? We leggen elke 10 meter een punt op het wegvak en kijken
 * hoeveel daarvan vlak bij de route liggen (hoofdweg 9 m, parallel- of ventweg 4 m). Kruisen of ernaast rijden telt niet.
 */
export function routeUsesRoad(route: LatLng[], road: Road, at?: LatLng) {
  if (ROAD_SKIP.test(road.t || '')) return false;
  const line = road.c.map(([lon, lat]) => ({ latitude: lat, longitude: lon }));
  if (line.length < 2) return false;
  const tol = ROAD_SIDE.test(road.t || '') ? 4 : 9;
  let minLat = 90, minLon = 180, maxLat = -90, maxLon = -180;
  line.forEach((p) => {
    minLat = Math.min(minLat, p.latitude); maxLat = Math.max(maxLat, p.latitude);
    minLon = Math.min(minLon, p.longitude); maxLon = Math.max(maxLon, p.longitude);
  });
  const pad = 0.0004;
  const segs: [LatLng, LatLng][] = [];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i];
    if (Math.max(a.latitude, b.latitude) < minLat - pad || Math.min(a.latitude, b.latitude) > maxLat + pad) continue;
    if (Math.max(a.longitude, b.longitude) < minLon - pad || Math.min(a.longitude, b.longitude) > maxLon + pad) continue;
    segs.push([a, b]);
  }
  if (!segs.length) return false;
  // Alleen het stuk weg rond het bord telt (60 m), als we weten waar het bord staat.
  const near = (p: LatLng) => !at || Math.hypot((p.latitude - at.latitude) * 110570, (p.longitude - at.longitude) * 111320 * Math.cos((at.latitude * Math.PI) / 180)) <= 60;
  let total = 0, hit = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const len = Math.hypot((b.latitude - a.latitude) * 110570, (b.longitude - a.longitude) * 111320 * Math.cos((a.latitude * Math.PI) / 180));
    const n = Math.max(1, Math.round(len / 10));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const p = { latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t };
      if (!near(p)) continue;
      total += len / n;
      if (segs.some(([x, y]) => distToSeg(p, x, y) < tol)) hit += len / n;
    }
  }
  if (at && total < 20) return routeUsesRoad(route, road); // bord ver van zijn wegvak: dan het hele wegvak
  return total > 0 && (hit / total >= 0.6 || hit >= 150);
}

// ---------- Amsterdam: binnen de S100 geen touringcars zwaarder dan 7,5 ton ----------
export type S100 = { ring: LatLng[][]; corridor: LatLng[][]; hull: LatLng[] };
/** Boete voor inrijden zonder ontheffing (gemeente Amsterdam, 2025). */
export const S100_FINE = '€ 1.160';

function hullOf(pts: LatLng[]) {
  const p = [...pts].sort((a, b) => a.longitude - b.longitude || a.latitude - b.latitude);
  const cross = (o: LatLng, a: LatLng, b: LatLng) =>
    (a.longitude - o.longitude) * (b.latitude - o.latitude) - (a.latitude - o.latitude) * (b.longitude - o.longitude);
  const lo: LatLng[] = [], up: LatLng[] = [];
  for (const x of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], x) <= 0) lo.pop();
    lo.push(x);
  }
  for (const x of p.reverse()) {
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], x) <= 0) up.pop();
    up.push(x);
  }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

export const loadS100 = () =>
  cached('cp-ams-s100-v1', 7 * 864e5, async () => {
    const js = await getJson('/api/amsterdam');
    const ring: LatLng[][] = [], corridor: LatLng[][] = [];
    for (const f of js.features || []) {
      const c = f?.geometry?.coordinates;
      if (!Array.isArray(c) || c.length < 2) continue;
      const line = c.map(([lon, lat]: number[]) => ({ latitude: lat, longitude: lon }));
      (f.properties?.kind === 'corridor' ? corridor : ring).push(line);
    }
    if (!ring.length) throw new Error('S100 niet gevonden');
    return { ring, corridor, hull: hullOf(ring.flat()) } as S100;
  });

const nearLines = (p: LatLng, lines: LatLng[][], m: number) =>
  lines.some((l) => l.some((a, i) => i > 0 && distToSeg(p, l[i - 1], a) < m));

/** Ligt dit punt binnen de S100 (en niet op de ring zelf of op de vrije corridor)? */
export function insideS100(p: LatLng, s: S100) {
  return inPolygon(p, s.hull) && !nearLines(p, s.ring, 35) && !nearLines(p, s.corridor, 35);
}
