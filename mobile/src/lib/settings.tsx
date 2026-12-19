// Instellingen die beheerders aanpassen: Pro-prijzen, advertenties en voorzieningen.
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { IconName } from '../components/ui';
import { useCollection } from './db';
import { ROLES, SVC } from './domain';

/** Iconen uit de web-app (i-…) vertaald naar Ionicons. */
export const FAC_ICONS: Record<string, IconName> = {
  'i-wc': 'male-female-outline',
  'i-shower': 'rainy-outline',
  'i-plug': 'flash-outline',
  'i-water': 'water',
  'i-wifi': 'wifi',
  'i-shield': 'shield-checkmark-outline',
  'i-moon': 'moon-outline',
  'i-trash': 'trash-outline',
  'i-coffee': 'cafe-outline',
  'i-wash': 'sparkles-outline',
  'i-fuel': 'speedometer-outline',
  'i-bed': 'bed-outline',
  'i-bus': 'bus-outline',
  'i-car': 'car-outline',
  'i-pin': 'location-outline',
  'i-map': 'map-outline',
  'i-heart': 'heart-outline',
  'i-user': 'person-outline',
  'i-clock': 'time-outline',
  'i-chat': 'chatbubble-outline',
};
const ionOf = (ic?: string): IconName => (ic && FAC_ICONS[ic]) || (ic as IconName) || 'location-outline';

export const SVC_BASE: Record<string, [string, IconName]> = JSON.parse(JSON.stringify(SVC));

import { WELCOME_DEFAULT, type Slide } from './welcome';

export type Ad = { id: string; title: string; kind: 'image' | 'code'; image?: string; link?: string; code?: string; slots?: string[]; active?: boolean; prio?: number; createdAt?: number; updatedAt?: number };
export type ProSettings = { monthly: number; yearly: number; sale: { active: boolean; monthly: number; yearly: number; label: string; until: string } };
export type AdSettings = { mode: 'rotate' | 'prio'; placeholder: boolean; every?: number };
export type Fac = { label?: string; icon?: string; hidden?: boolean; order?: number };

const PRO_DEFAULT: ProSettings = { monthly: 0.99, yearly: 9.99, sale: { active: false, monthly: 0.49, yearly: 4.99, label: 'Actie', until: '' } };

type Ctx = {
  pro: ProSettings;
  saleActive: boolean;
  adSettings: AdSettings;
  ads: Ad[];
  facDocs: Record<string, Fac>;
  /** Teksten van de welkomstwizard. */
  welcome: Slide[];
  /** Functies die je op je profiel kiest. Beheerders voegen toe of halen weg (settings/roles). */
  roles: string[];
  /** Telt mee als versie, zodat schermen die SVC gebruiken opnieuw tekenen. */
  svcVersion: string;
  /** Sleutel voor TomTom (route, bereik, verkeer); leeg als die nog niet is gekoppeld. */
  tomtomKey: string;
};
const SetCtx = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { docs: settings } = useCollection<any>('settings');
  const { docs: ads } = useCollection<Ad>('ads');
  const { docs: facs } = useCollection<Fac>('facilities');

  const value = useMemo<Ctx>(() => {
    const s = Object.fromEntries(settings.map(({ id, ...d }) => [id, d]));
    const p = s.pro || {};
    const pro: ProSettings = { ...PRO_DEFAULT, ...p, sale: { ...PRO_DEFAULT.sale, ...(p.sale || {}) } };
    const saleActive = !!pro.sale.active && !(pro.sale.until && new Date(pro.sale.until + 'T23:59:59') < new Date());

    // Voorzieningen: basislijst + aanpassingen; verborgen weg; op volgorde. Net als applySvc().
    const facDocs: Record<string, Fac> = Object.fromEntries(facs.map(({ id, ...d }) => [id, d]));
    const all: Record<string, { label: string; icon: IconName; order: number; hidden?: boolean }> = {};
    Object.entries(SVC_BASE).forEach(([k, v], i) => (all[k] = { label: v[0], icon: v[1], order: i }));
    Object.entries(facDocs).forEach(([k, d]) => {
      const b = all[k] || { label: '', icon: 'location-outline' as IconName, order: 999 };
      all[k] = { ...b, ...(d.label ? { label: d.label } : {}), ...(d.icon ? { icon: ionOf(d.icon) } : {}), order: d.order ?? b.order, hidden: d.hidden };
    });
    Object.keys(SVC).forEach((k) => delete SVC[k]);
    Object.entries(all)
      .filter(([, d]) => !d.hidden && d.label)
      .sort((a, b) => a[1].order - b[1].order)
      .forEach(([k, d]) => (SVC[k] = [d.label, d.icon]));

    return {
      pro,
      saleActive,
      adSettings: { mode: 'rotate', placeholder: true, ...(s.ads || {}) },
      ads,
      facDocs,
      roles: Array.isArray(s.roles?.list) && s.roles.list.length ? s.roles.list : ROLES,
      welcome: WELCOME_DEFAULT.map((d, i) => ({ title: s.welcome?.slides?.[i]?.title || d.title, text: s.welcome?.slides?.[i]?.text || d.text })),
      svcVersion: Object.keys(SVC).join() + JSON.stringify(facDocs),
      tomtomKey: String(s.tomtom?.key || '').trim(),
    };
  }, [settings, ads, facs]);

  return <SetCtx.Provider value={value}>{children}</SetCtx.Provider>;
}

export function useSettings() {
  const v = useContext(SetCtx);
  if (!v) throw new Error('useSettings buiten SettingsProvider');
  return v;
}

export const euro = (n: number) => '€' + Number(n || 0).toFixed(2).replace('.', ',');
