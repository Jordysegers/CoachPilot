// Favorieten: parkings en plekken die je bewaart (alleen op dit toestel).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { Place } from './tomtom';

/** Een bewaarde plek; `pid` is gezet als het een parking is. */
export type Fav = Place & { pid?: string };

const KEY = 'cp-favorites';
let list: Fav[] = [];
const subs = new Set<(v: Fav[]) => void>();
AsyncStorage.getItem(KEY)
  .then((v) => {
    try {
      list = v ? JSON.parse(v) : [];
    } catch {}
    subs.forEach((f) => f(list));
  })
  .catch(() => {});

const same = (a: Fav, b: Fav) => (a.pid && b.pid ? a.pid === b.pid : Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4);
function save(next: Fav[]) {
  list = next;
  subs.forEach((f) => f(list));
  AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
}

export const isFav = (f: Fav) => list.some((x) => same(x, f));
/** Bewaren of weer weghalen; geeft terug of het nu bewaard is. */
export function toggleFav(f: Fav) {
  if (isFav(f)) {
    save(list.filter((x) => !same(x, f)));
    return false;
  }
  save([f, ...list].slice(0, 50));
  return true;
}
export function removeFav(f: Fav) {
  save(list.filter((x) => !same(x, f)));
}

export function useFavs() {
  const [v, setV] = useState(list);
  useEffect(() => {
    subs.add(setV);
    setV(list);
    return () => void subs.delete(setV);
  }, []);
  return { favs: v, has: (f: Fav) => v.some((x) => same(x, f)) };
}

