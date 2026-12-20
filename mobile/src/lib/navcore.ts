// Rekenwerk voor de navigatie: je positie op de route leggen, de volgende aanwijzing vinden en uitspreken.
import { distToSeg, type LatLng } from './ndw';
import type { Route, Step } from './tomtom';
import type { IconName } from '../components/ui';

/**
 * Leg een GPS-positie op de route. Zoekt vanaf het vorige stuk vooruit (en een klein beetje terug),
 * zodat een weg die vlak naast de route ligt je niet terugzet.
 */
export function snap(r: Route, p: LatLng, from = 0) {
  const pts = r.points;
  let best = Infinity, bi = Math.max(1, from), bt = 0;
  const start = Math.max(1, from - 5), end = Math.min(pts.length - 1, from + 400);
  for (let i = start; i <= end; i++) {
    const d = distToSeg(p, pts[i - 1], pts[i]);
    if (d < best) {
      best = d;
      bi = i;
    }
  }
  // Te ver weg vanaf het vorige stuk: dan de hele route doorzoeken (bijv. na een tunnel).
  if (best > 80 && (start > 1 || end < pts.length - 1)) {
    for (let i = 1; i < pts.length; i++) {
      const d = distToSeg(p, pts[i - 1], pts[i]);
      if (d < best) {
        best = d;
        bi = i;
      }
    }
  }
  const a = pts[bi - 1], b = pts[bi];
  const seg = r.cum[bi] - r.cum[bi - 1];
  if (seg > 0) {
    const k = Math.cos((p.latitude * Math.PI) / 180);
    const ax = (b.longitude - a.longitude) * k, ay = b.latitude - a.latitude;
    const px = (p.longitude - a.longitude) * k, py = p.latitude - a.latitude;
    bt = Math.max(0, Math.min(1, (px * ax + py * ay) / (ax * ax + ay * ay || 1e-12)));
  }
  return { idx: bi, along: r.cum[bi - 1] + bt * seg, off: best };
}

/** De eerstvolgende aanwijzing na `along` meter. */
export function nextStep(r: Route, along: number): { step: Step; i: number; dist: number } | null {
  const i = r.steps.findIndex((s) => s.at > along + 8 && s.maneuver !== 'DEPART');
  if (i < 0) return null;
  return { step: r.steps[i], i, dist: r.steps[i].at - along };
}

/** Afstand zoals je die hardop zegt: 400 meter, 1,5 kilometer. */
export function sayDist(m: number) {
  if (m >= 950) return `${(Math.round(m / 500) / 2).toString().replace('.', ',')} kilometer`;
  if (m >= 100) return `${Math.round(m / 50) * 50} meter`;
  return `${Math.max(10, Math.round(m / 10) * 10)} meter`;
}
/** Afstand op het scherm: 400 m, 1,5 km. */
export function showDist(m: number) {
  if (m >= 1000) return `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`;
  return `${m >= 100 ? Math.round(m / 50) * 50 : Math.max(10, Math.round(m / 10) * 10)} m`;
}

/**
 * Momenten om een aanwijzing uit te spreken: ver van tevoren (op snelheid), vlak ervoor en bij de afslag.
 * Geeft de drempel terug die je nu passeert, of null.
 */
export function cue(dist: number, speedKmh: number, said: Set<number>): number | null {
  const far = speedKmh > 70 ? 1500 : speedKmh > 40 ? 600 : 300;
  const marks = [far, far > 300 ? 300 : 150, 40];
  for (const m of marks) if (dist <= m && !said.has(m)) {
    // Ben je in één keer voorbij meerdere drempels, dan alleen de kleinste.
    marks.filter((x) => x >= m).forEach((x) => said.add(x));
    return m;
  }
  return null;
}

export function maneuverIcon(m: string): IconName {
  if (/ARRIVE/.test(m)) return 'flag';
  if (/ROUNDABOUT/.test(m)) return 'sync';
  if (/MAKE_UTURN|U_TURN/.test(m)) return 'arrow-undo';
  if (/LEFT/.test(m)) return 'return-up-back';
  if (/RIGHT/.test(m)) return 'return-up-forward';
  return 'arrow-up';
}

/** Richting van a naar b in graden (0 = noord). */
export function bearing(a: LatLng, b: LatLng) {
  const r = Math.PI / 180;
  const y = Math.sin((b.longitude - a.longitude) * r) * Math.cos(b.latitude * r);
  const x = Math.cos(a.latitude * r) * Math.sin(b.latitude * r) - Math.sin(a.latitude * r) * Math.cos(b.latitude * r) * Math.cos((b.longitude - a.longitude) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

/** Punt `m` meter vanaf p in richting `deg`. */
export function offset(p: LatLng, deg: number, m: number): LatLng {
  const r = (deg * Math.PI) / 180;
  return {
    latitude: p.latitude + (Math.cos(r) * m) / 110570,
    longitude: p.longitude + (Math.sin(r) * m) / (111320 * Math.cos((p.latitude * Math.PI) / 180)),
  };
}

/** Het stuk route tussen `from` en `to` meter (voor het oplichten van de volgende afslag). */
export function between(r: Route, from: number, to: number): LatLng[] {
  const out: LatLng[] = [];
  const at = (d: number) => {
    let i = r.cum.findIndex((c) => c >= d);
    if (i <= 0) return r.points[Math.max(0, i)];
    const a = r.points[i - 1], b = r.points[i];
    const t = (d - r.cum[i - 1]) / (r.cum[i] - r.cum[i - 1] || 1);
    return { latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t };
  };
  const total = r.cum[r.cum.length - 1] || 0;
  from = Math.max(0, from);
  to = Math.min(total, to);
  if (to <= from) return out;
  out.push(at(from));
  r.cum.forEach((c, i) => c > from && c < to && out.push(r.points[i]));
  out.push(at(to));
  return out;
}

/** Richting van de route op `along` meter: van daar naar een punt een stukje verder (stabieler dan GPS bij stilstand). */
export function routeHeading(r: Route, along: number, ahead = 40) {
  const total = r.cum[r.cum.length - 1] || 0;
  const pts = between(r, Math.min(along, total - 1), Math.min(total, along + ahead));
  return pts.length > 1 ? bearing(pts[0], pts[pts.length - 1]) : null;
}

/** Punt op de route op `along` meter. */
export function pointAt(r: Route, along: number): LatLng {
  const i = r.cum.findIndex((c) => c >= along);
  if (i <= 0) return r.points[Math.max(0, i < 0 ? r.points.length - 1 : 0)];
  const a = r.points[i - 1], b = r.points[i];
  const t = (along - r.cum[i - 1]) / (r.cum[i] - r.cum[i - 1] || 1);
  return { latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t };
}

/** Maximumsnelheid op dit punt van de route (bussen hooguit 100). */
export function limitAt(r: Route, idx: number) {
  const l = r.limits?.find((x) => idx - 1 >= x.from && idx - 1 < x.to + 1);
  return l ? Math.min(l.kmh, 100) : null;
}

/** De straat waar je nu op rijdt: de weg van de laatste aanwijzing die je voorbij bent. */
export function currentRoad(r: Route, along: number) {
  let road = '';
  for (const s of r.steps) {
    if (s.at > along) break;
    if (s.road) road = s.road;
  }
  return road;
}

/** Korte kop voor de aanwijzing: de straat of richting, anders de hele tekst. */
export function stepTitle(s: Step) {
  const m = s.text.match(/richting (.+)$/i);
  return s.road || (m ? m[1] : '') || s.text;
}

/**
 * Camera zoals bij Google Maps: schuin, in je rijrichting, met jou in het onderste deel van het scherm.
 * Apple Kaarten gebruikt `altitude` (meters boven de grond) in plaats van zoom.
 */
export function navCamera(p: LatLng, heading: number, speedKmh: number) {
  // Vloeiend meeschalen met je snelheid: stad dichtbij, snelweg verder vooruit.
  const v = Math.max(0, Math.min(110, speedKmh));
  const altitude = 280 + v * 3.8;
  const ahead = 70 + v * 0.8;
  return { center: offset(p, heading, ahead), heading, pitch: 50, altitude, zoom: 17.2 - v / 80 };
}

/** Kortste weg tussen twee hoeken, een fractie `k` opschuiven. */
export function turnToward(from: number, to: number, k: number) {
  const d = ((to - from + 540) % 360) - 180;
  return (from + d * k + 360) % 360;
}
