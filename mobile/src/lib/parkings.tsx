// Live parkings (basislijst + wijzigingen uit Supabase), sluitingen en reviews.
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useCollection } from './db';
import { activeClosure, mergeParkings, type Closure, type Parking, type Review } from './domain';

type Ctx = {
  parkings: Parking[];
  byId: (id: string) => Parking | undefined;
  closureOf: (p: Parking) => Closure | null;
  /** De ruwe melding uit "closures" (ook als die verlopen of heropend is). */
  closureDoc: (id: string) => Closure | undefined;
  reviewsOf: (id: string) => (Review & { id: string })[];
  ratingOf: (id: string) => { avg: number; n: number };
  /** Voor de Home-feed: actieve sluitingen en de nieuwste reviews. */
  recentClosures: (Closure & { id: string; at: number })[];
  recentReviews: (Review & { id: string })[];
};

const ParkCtx = createContext<Ctx | null>(null);

export function ParkingsProvider({ children }: { children: ReactNode }) {
  const { docs: parkDocs } = useCollection<Partial<Parking>>('parkings');
  const { docs: closureDocs } = useCollection<Closure>('closures');
  const { docs: reviews } = useCollection<Review>('reviews', { orderBy: 'createdAt', dir: 'desc', limit: 1000 });

  const value = useMemo<Ctx>(() => {
    const m: Record<string, Partial<Parking>> = {};
    parkDocs.forEach(({ id, ...d }) => (m[id] = d));
    const parkings = mergeParkings(m);
    const closures: Record<string, Closure> = {};
    closureDocs.forEach(({ id, ...c }) => (closures[id] = c));
    const rv: Record<string, (Review & { id: string })[]> = {};
    reviews.forEach((r) => (rv[r.parking] = [...(rv[r.parking] || []), r]));
    const byIdMap = new Map(parkings.map((p) => [p.id, p]));
    const recentClosures = closureDocs
      .filter((c) => c.at && byIdMap.has(c.id) && activeClosure(byIdMap.get(c.id)!, c))
      .map((c) => ({ ...c, at: c.at! }));
    return {
      recentClosures,
      recentReviews: reviews.slice(0, 40),
      parkings,
      byId: (id) => parkings.find((p) => p.id === id),
      closureOf: (p) => activeClosure(p, closures[p.id]),
      closureDoc: (id) => closures[id],
      reviewsOf: (id) => rv[id] || [],
      ratingOf: (id) => {
        const l = rv[id] || [];
        return { n: l.length, avg: l.length ? l.reduce((a, r) => a + (r.stars || 0), 0) / l.length : 0 };
      },
    };
  }, [parkDocs, closureDocs, reviews]);

  return <ParkCtx.Provider value={value}>{children}</ParkCtx.Provider>;
}

export function useParkings() {
  const v = useContext(ParkCtx);
  if (!v) throw new Error('useParkings buiten ParkingsProvider');
  return v;
}
