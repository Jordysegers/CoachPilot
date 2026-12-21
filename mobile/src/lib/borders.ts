// Landsgrenzen van Europa (Natural Earth, publiek domein), om ze duidelijker op de kaart te tekenen
// dan Apple Kaarten zelf doet. Alleen de lijnen die in beeld zijn worden getekend.
import type { Region } from 'react-native-maps';
import raw from './eu_borders.json';

type Line = { c: { latitude: number; longitude: number }[]; b: [number, number, number, number] };

const LINES: Line[] = (raw as number[][][]).map((l) => {
  let a = 90, z = -90, w = 180, e = -180;
  const c = l.map(([lat, lon]) => {
    if (lat < a) a = lat;
    if (lat > z) z = lat;
    if (lon < w) w = lon;
    if (lon > e) e = lon;
    return { latitude: lat, longitude: lon };
  });
  return { c, b: [a, z, w, e] };
});

/** Grenslijnen binnen (een ruime marge rond) het kaartbeeld. */
export function bordersIn(r: Region) {
  const mLat = r.latitudeDelta, mLon = r.longitudeDelta;
  const s = r.latitude - mLat, n = r.latitude + mLat, w = r.longitude - mLon, e = r.longitude + mLon;
  // Ver uitgezoomd hoeft niet elk punt: dat scheelt veel tekenwerk.
  const step = mLat > 12 ? 8 : mLat > 5 ? 3 : 1;
  return LINES.filter((l) => l.b[1] >= s && l.b[0] <= n && l.b[3] >= w && l.b[2] <= e).map((l) =>
    step === 1 ? l.c : l.c.filter((_, i) => i % step === 0 || i === l.c.length - 1),
  );
}
