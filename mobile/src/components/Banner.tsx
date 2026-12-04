// Banner boven een profiel: je eigen foto, of anders een rustig licht vlak.
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../lib/auth';

export const BANNER_PLAIN = '#E6E0D8';

/** De bannerfoto van iemand, of null als die er niet is. */
export function useBannerImage(id?: string | null) {
  const { profiles } = useAuth();
  const url = id ? profiles[id]?.banner : undefined;
  return url && /^https?:/.test(url) ? url : null;
}

export function Banner({ id, height, children }: { id?: string | null; height: number; children?: ReactNode }) {
  const img = useBannerImage(id);
  return (
    <View style={{ height, backgroundColor: BANNER_PLAIN, overflow: 'hidden' }}>
      {img && (
        <>
          <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,14,30,0.22)' }]} />
        </>
      )}
      {children}
    </View>
  );
}
