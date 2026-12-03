// Onthoudt tot wanneer je de Hangout hebt gezien, zodat Home alleen nieuwe berichten van anderen meldt.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

const KEY = 'cp-hangout-seen';
let value = 0;
let loaded = false;
const subs = new Set<(v: number) => void>();

AsyncStorage.getItem(KEY)
  .then((v) => {
    value = Math.max(value, Number(v) || 0);
    loaded = true;
    subs.forEach((f) => f(value));
  })
  .catch(() => (loaded = true));

export function markHangoutSeen(at = Date.now()) {
  if (at <= value) return;
  value = at;
  subs.forEach((f) => f(value));
  AsyncStorage.setItem(KEY, String(at)).catch(() => {});
}

/** Tijdstip van het laatst geziene Hangout-bericht; null zolang het nog laadt. */
export function useHangoutSeen() {
  const [v, setV] = useState<number | null>(loaded ? value : null);
  useEffect(() => {
    subs.add(setV);
    if (loaded) setV(value);
    return () => void subs.delete(setV);
  }, []);
  return v;
}
