// Recente bestemmingen voor de busroute (alleen op dit toestel).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { Place } from './tomtom';

const KEY = 'cp-recent-dest';
let list: Place[] = [];
const subs = new Set<(v: Place[]) => void>();
AsyncStorage.getItem(KEY)
  .then((v) => {
    try {
      list = v ? JSON.parse(v) : [];
    } catch {}
    subs.forEach((f) => f(list));
  })
  .catch(() => {});

export function addRecent(p: Place) {
  list = [p, ...list.filter((x) => Math.abs(x.lat - p.lat) > 1e-4 || Math.abs(x.lon - p.lon) > 1e-4)].slice(0, 8);
  subs.forEach((f) => f(list));
  AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
}
export function removeRecent(p: Place) {
  list = list.filter((x) => Math.abs(x.lat - p.lat) > 1e-4 || Math.abs(x.lon - p.lon) > 1e-4);
  subs.forEach((f) => f(list));
  AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
}
export function clearRecent() {
  list = [];
  subs.forEach((f) => f(list));
  AsyncStorage.removeItem(KEY).catch(() => {});
}
export function useRecent() {
  const [v, setV] = useState(list);
  useEffect(() => {
    subs.add(setV);
    setV(list);
    return () => void subs.delete(setV);
  }, []);
  return v;
}
