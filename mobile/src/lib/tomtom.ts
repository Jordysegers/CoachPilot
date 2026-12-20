// TomTom: route en bereik voor jouw bus (met hoogte, lengte, breedte en gewicht) en verkeersmeldingen.
// De sleutel staat in settings/tomtom en voegt een beheerder toe in Beheer › Koppelingen.
// We rekenen met travelMode=truck: dan houdt TomTom zeker rekening met afmetingen en gewicht
// (de busmodus is bij TomTom nog in bèta). Liever een stukje om dan vast onder een viaduct.
import { BUS_DEFAULT, type Bus } from './bus';
import type { LatLng } from './ndw';

const BASE = 'https://api.tomtom.com';

function vehicle(b: Bus | null, mode: 'truck' | 'bus' = 'truck') {
  const v = b || BUS_DEFAULT;
  return new URLSearchParams({
    travelMode: mode,
    vehicleCommercial: 'true',
    vehicleLength: String(v.l),
    vehicleWidth: String(v.w || BUS_DEFAULT.w),
    vehicleHeight: String(v.h),
    vehicleWeight: String(Math.round(v.t * 1000)),
  }).toString();
}

async function call(url: string) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 25000);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (r.status === 403 || r.status === 401) throw new Error('De TomTom-sleutel klopt niet of is verlopen');
    if (r.status === 429) throw new Error('TomTom: even te veel verzoeken, probeer het zo opnieuw');
    const js: any = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = js?.detailedError?.message || js?.error?.description || js?.errorText || '';
      if (/no route|NO_ROUTE_FOUND|unreachable/i.test(msg + JSON.stringify(js))) throw new Error('Geen route gevonden die geschikt is voor jouw bus');
      throw new Error('TomTom gaf een fout (' + r.status + ')' + (msg ? ': ' + msg : ''));
    }
    return js;
  } catch (e: any) {
    throw new Error(e?.name === 'AbortError' ? 'TomTom reageerde niet op tijd' : e?.message || String(e));
  } finally {
    clearTimeout(t);
  }
}

/** Afstand in meters tussen twee punten. */
export function meters(a: LatLng, b: LatLng) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * r, dLon = (b.longitude - a.longitude) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const ll = (p: LatLng) => `${p.latitude.toFixed(6)},${p.longitude.toFixed(6)}`;

export type TrafficPart = { from: number; to: number; kind: 'JAM' | 'ROAD_WORK' | 'ROAD_CLOSURE' | 'OTHER'; delay: number; speed?: number };
/** Een aanwijzing onderweg (afslag, rotonde, aankomst). */
export type Step = { at: number; point: LatLng; text: string; maneuver: string; road: string; exit?: string };
export type Route = {
  points: LatLng[];
  /** Afstand langs de route tot elk punt, in meters. */
  cum: number[];
  steps: Step[];
  meters: number;
  seconds: number;
  delay: number;
  arrival: Date;
  traffic: TrafficPart[];
  /** Maximumsnelheid per stuk route (puntindexen). */
  limits?: { from: number; to: number; kmh: number }[];
};

export async function busRoute(key: string, from: LatLng, to: LatLng, bus: Bus | null): Promise<Route> {
  // Busstand (bij TomTom nog in bèta): busregels en de juiste maximumsnelheid voor bussen (100 op autowegen).
  // Lukt die niet, dan rekenen we als vrachtwagen met dezelfde afmetingen.
  const q = (mode: 'truck' | 'bus') =>
    `${vehicle(bus, mode)}&traffic=true&routeType=fastest&sectionType=traffic&sectionType=speedLimit&departAt=now&instructionsType=text&language=nl-NL&key=${encodeURIComponent(key)}`;
  const url = (mode: 'truck' | 'bus') => `${BASE}/routing/1/calculateRoute/${ll(from)}:${ll(to)}/json?${q(mode)}`;
  let js: any;
  try {
    js = await call(url('bus'));
    if (!js.routes?.[0]) throw new Error('geen busroute');
  } catch (e: any) {
    if (/sleutel/.test(e?.message || '')) throw e;
    js = await call(url('truck'));
  }
  const r = js.routes?.[0];
  if (!r) throw new Error('Geen route gevonden die geschikt is voor jouw bus');
  const points: LatLng[] = (r.legs || []).flatMap((l: any) => (l.points || []).map((p: any) => ({ latitude: p.latitude, longitude: p.longitude })));
  const s = r.summary || {};
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + meters(points[i - 1], points[i]));
  const steps: Step[] = (r.guidance?.instructions || [])
    .filter((x: any) => x.message || x.maneuver)
    .map((x: any) => ({
      at: Number(x.routeOffsetInMeters) || 0,
      point: { latitude: x.point?.latitude, longitude: x.point?.longitude },
      text: String(x.message || x.combinedMessage || '').replace(/<[^>]+>/g, ''),
      maneuver: String(x.maneuver || ''),
      road: [...(x.roadNumbers || []), x.street].filter(Boolean).join(' · ') || x.signpostText || '',
      exit: x.exitNumber || undefined,
    }));
  return {
    points,
    cum,
    steps,
    meters: s.lengthInMeters || 0,
    seconds: s.travelTimeInSeconds || 0,
    delay: s.trafficDelayInSeconds || 0,
    arrival: s.arrivalTime ? new Date(s.arrivalTime) : new Date(Date.now() + (s.travelTimeInSeconds || 0) * 1000),
    traffic: (r.sections || [])
      .filter((x: any) => x.sectionType === 'TRAFFIC')
      .map((x: any) => ({ from: x.startPointIndex, to: x.endPointIndex, kind: x.simpleCategory || 'OTHER', delay: x.delayInSeconds || 0, speed: x.effectiveSpeedInKmh })),
    limits: (r.sections || [])
      .filter((x: any) => x.sectionType === 'SPEED_LIMIT' && x.maxSpeedLimitInKmh > 0)
      .map((x: any) => ({ from: x.startPointIndex, to: x.endPointIndex, kmh: x.maxSpeedLimitInKmh })),
  };
}

/** Het gebied dat je binnen `minutes` rijden haalt, als rand van punten. */
export async function reach(key: string, from: LatLng, minutes: number, bus: Bus | null): Promise<LatLng[]> {
  const q = `${vehicle(bus)}&timeBudgetInSec=${Math.round(minutes * 60)}&traffic=true&departAt=now&key=${encodeURIComponent(key)}`;
  const js = await call(`${BASE}/routing/1/calculateReachableRange/${ll(from)}/json?${q}`);
  const b = js.reachableRange?.boundary || [];
  if (b.length < 3) throw new Error('TomTom gaf geen bereik terug');
  return b.map((p: any) => ({ latitude: p.latitude, longitude: p.longitude }));
}

export type Incident = {
  id: string;
  cat: number;
  title: string;
  road: string;
  where: string;
  delay: number;
  until?: string;
  at: LatLng;
  line: LatLng[];
};
/** iconCategory van TomTom → Nederlandse naam en icoon. */
export const INCIDENT: Record<number, [string, string]> = {
  1: ['Ongeval', 'warning'],
  2: ['Mist', 'cloud'],
  3: ['Gevaar', 'warning'],
  4: ['Regen', 'rainy'],
  5: ['Gladheid', 'snow'],
  6: ['File', 'car'],
  7: ['Rijstrook dicht', 'remove-circle'],
  8: ['Weg afgesloten', 'close-circle'],
  9: ['Wegwerkzaamheden', 'construct'],
  10: ['Harde wind', 'flag'],
  11: ['Wateroverlast', 'water'],
  14: ['Pechgeval', 'build'],
};

const FIELDS = '{incidents{type,geometry{type,coordinates},properties{id,iconCategory,magnitudeOfDelay,events{description,code},endTime,from,to,delay,roadNumbers}}}';

/** Verkeersmeldingen in een gebied (TomTom staat maximaal 10.000 km² per keer toe). */
export async function incidents(key: string, box: { minLat: number; minLon: number; maxLat: number; maxLon: number }): Promise<Incident[]> {
  const bbox = [box.minLon, box.minLat, box.maxLon, box.maxLat].map((n) => n.toFixed(5)).join(',');
  const js = await call(
    `${BASE}/traffic/services/5/incidentDetails?bbox=${bbox}&fields=${encodeURIComponent(FIELDS)}&language=nl-NL&timeValidityFilter=present&key=${encodeURIComponent(key)}`,
  );
  return (js.incidents || [])
    .map((f: any): Incident | null => {
      const g = f.geometry || {};
      const coords: number[][] = g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : [];
      if (!coords.length) return null;
      const line = coords.map(([lon, lat]) => ({ latitude: lat, longitude: lon }));
      const p = f.properties || {};
      const cat = Number(p.iconCategory) || 0;
      const desc = (p.events || []).map((e: any) => e.description).filter(Boolean)[0];
      return {
        id: String(p.id || coords[0].join()),
        cat,
        title: desc || INCIDENT[cat]?.[0] || 'Verkeersmelding',
        road: (p.roadNumbers || []).join(', '),
        where: [p.from, p.to].filter(Boolean).join(' → '),
        delay: Number(p.delay) || 0,
        until: p.endTime || undefined,
        at: line[Math.floor(line.length / 2)],
        line,
      };
    })
    .filter(Boolean) as Incident[];
}

/** Controleer een nieuwe sleutel met een kleine route (Amsterdam → Utrecht). */
export async function testKey(key: string) {
  await busRoute(key.trim(), { latitude: 52.3676, longitude: 4.9041 }, { latitude: 52.0907, longitude: 5.1214 }, null);
}

export const fmtDur = (sec: number) => {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} u ${String(m % 60).padStart(2, '0')}`;
};
export const fmtDist = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`);
export const fmtClock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Route die het routescherm doorgeeft aan het navigatiescherm (zo hoeft er geen nieuw verzoek naar TomTom). */
export const navHandoff: { route: Route | null; to: LatLng | null; name: string; place?: boolean } = { route: null, to: null, name: '' };

export type Place = { id: string; name: string; sub: string; lat: number; lon: number; kind?: 'poi' | 'address' | 'area' };

/** Adressen, plaatsen en bezienswaardigheden zoeken (TomTom Search). Dichtbij `near` eerst. */
export async function searchPlaces(key: string, q: string, near?: LatLng | null): Promise<Place[]> {
  const p = new URLSearchParams({ key, typeahead: 'true', limit: '6', language: 'nl-NL' });
  if (near) {
    p.set('lat', near.latitude.toFixed(4));
    p.set('lon', near.longitude.toFixed(4));
  }
  const js = await call(`${BASE}/search/2/search/${encodeURIComponent(q.trim())}.json?${p}`);
  return (js.results || [])
    .filter((r: any) => r.position)
    .map((r: any): Place => {
      const a = r.address || {};
      const poi = r.poi?.name;
      const street = [a.streetName, a.streetNumber].filter(Boolean).join(' ');
      const name = poi || (r.type === 'Geography' ? a.municipality || a.countrySubdivision || a.country : street || a.freeformAddress) || q;
      const sub = poi ? a.freeformAddress : r.type === 'Geography' ? a.country : [a.municipality, a.country].filter(Boolean).join(', ');
      return { id: String(r.id || name), name, sub: sub || '', lat: r.position.lat, lon: r.position.lon, kind: poi ? 'poi' : r.type === 'Geography' ? 'area' : 'address' };
    });
}
