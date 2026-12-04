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

// Nieuws: welke berichten je al opende. Alles van vóór je eerste keer telt als gelezen (op 3 dagen na).
const NKEY = 'cp-news-read';
let news: { since: number; read: string[] } | null = null;
const nsubs = new Set<(v: typeof news) => void>();
AsyncStorage.getItem(NKEY)
  .then((v) => {
    const p = v ? JSON.parse(v) : null;
    news = p && typeof p.since === 'number' ? { since: p.since, read: Array.isArray(p.read) ? p.read : [] } : { since: Date.now() - 3 * 864e5, read: [] };
    if (!p) AsyncStorage.setItem(NKEY, JSON.stringify(news)).catch(() => {});
    nsubs.forEach((f) => f(news));
  })
  .catch(() => {
    news = { since: Date.now(), read: [] };
    nsubs.forEach((f) => f(news));
  });

export function markNewsRead(id: string) {
  if (!news || news.read.includes(id)) return;
  news = { since: news.since, read: [...news.read, id].slice(-300) };
  nsubs.forEach((f) => f(news));
  AsyncStorage.setItem(NKEY, JSON.stringify(news)).catch(() => {});
}

/** Alles als gelezen markeren. */
export function markAllNewsRead() {
  news = { since: Date.now(), read: [] };
  nsubs.forEach((f) => f(news));
  AsyncStorage.setItem(NKEY, JSON.stringify(news)).catch(() => {});
}

/** Functie die zegt of een nieuwsbericht nog ongelezen is. */
export function useNewsUnread() {
  const [v, setV] = useState(news);
  useEffect(() => {
    nsubs.add(setV);
    setV(news);
    return () => void nsubs.delete(setV);
  }, []);
  return (n: { id: string; createdAt: number }) => !!v && n.createdAt > v.since && !v.read.includes(n.id);
}
