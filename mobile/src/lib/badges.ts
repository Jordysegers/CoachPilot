// Badges, berekend zoals badgesOf() in de web-app (inchecken staat daar uit).
import type { IconName } from '../components/ui';

export const BADGES: [string, IconName, string, string, keyof Stats, number][] = [
  ['add1', 'compass-outline', 'Verkenner', 'Een nieuwe parking toegevoegd', 'added', 1],
  ['add10', 'map-outline', 'Kaartenmaker', '10 parkings toegevoegd', 'added', 10],
  ['rv5', 'star-outline', 'Recensent', '5 parkings beoordeeld', 'reviews', 5],
  ['rv25', 'ribbon-outline', 'Topreviewer', '25 parkings beoordeeld', 'reviews', 25],
  ['tp5', 'chatbubbles-outline', 'Gespreksstarter', '5 onderwerpen geplaatst in de community', 'topics', 5],
  ['yr10', 'bus-outline', 'Ervaren rot', 'Rijdt al 10 jaar of langer', 'years', 10],
  ['yr25', 'medal-outline', 'Veteraan', 'Rijdt al 25 jaar of langer', 'years', 25],
];

export type Stats = { added: number; reviews: number; topics: number; years: number };

export function badgesOf(st: Stats) {
  return BADGES.map(([id, ic, name, desc, f, need]) => {
    const have = st[f] || 0;
    return { id, ic, name, desc, have, need, got: have >= need };
  });
}
