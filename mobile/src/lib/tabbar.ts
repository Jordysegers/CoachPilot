// Hoeveel de zwevende tabbalk over dit scherm valt. Gemeten, niet geschat:
// op het ene iOS-scherm loopt de tab tot de onderrand, op het andere stopt hij boven de balk.
import { useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';

const RAW = initialWindowMetrics?.insets.bottom ?? 34;
/** Bovenkant van de tabbalk, gemeten vanaf de onderrand van het scherm. */
export const BAR_TOP = Math.max(RAW, 12) + 48;

export function useTabOverlap() {
  const { height: W } = useWindowDimensions();
  const [h, setH] = useState<number | null>(null);
  const overlap = h == null ? BAR_TOP : Math.max(0, BAR_TOP - Math.max(0, W - h));
  return { overlap, onLayout: (e: LayoutChangeEvent) => setH(Math.round(e.nativeEvent.layout.height)) };
}
