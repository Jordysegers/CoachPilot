// Categorieën van Community: de vaste lijst, aangepast door beheerders (collectie "categories").
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useCollection } from './db';
import { DEFAULT_CATS } from './domain';

export type Cat = (typeof DEFAULT_CATS)[number] & { order?: number; deleted?: boolean; emoji?: string };

function useCatsValue() {
  const { docs } = useCollection<Cat>('categories');
  return useMemo(() => {
    const byDefault = Object.fromEntries(DEFAULT_CATS.map((c) => [c.id, c]));
    const live = docs.filter((c) => c && c.t && !c.deleted);
    const cats: Cat[] = live.length
      ? live
          .map((c) => ({ ...(byDefault[c.id] || { ic: 'chatbubble-outline', hue: 220, d: '' }), ...c, ic: byDefault[c.id]?.ic || 'chatbubble-outline' }) as Cat)
          .sort((a, b) => (a.order || 0) - (b.order || 0))
      : DEFAULT_CATS;
    const all = docs.map((c) => ({ ...(byDefault[c.id] || { ic: 'chatbubble-outline', hue: 220, d: '' }), ...c }) as Cat);
    const catOf = (id?: string): Cat =>
      cats.find((c) => c.id === id) || all.find((c) => c.id === id) || (byDefault[id || ''] as Cat) || ({ id: id || 'x', t: 'Overig', d: '', ic: 'chatbubble-outline', hue: 220 } as Cat);
    return { cats, all, catOf };
  }, [docs]);
}

type Ctx = ReturnType<typeof useCatsValue>;
const CatCtx = createContext<Ctx | null>(null);
export function CatsProvider({ children }: { children: ReactNode }) {
  return <CatCtx.Provider value={useCatsValue()}>{children}</CatCtx.Provider>;
}
export function useCats() {
  const v = useContext(CatCtx);
  if (!v) throw new Error('useCats buiten CatsProvider');
  return v;
}
