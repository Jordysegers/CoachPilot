// Banner boven een profiel: eigen foto, of een vlak in de profieltoon met een groot, vaag P-bord.
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { FONT, TONE } from '../lib/theme';

export function Banner({ id, height, children }: { id?: string | null; height: number; children?: ReactNode }) {
  const { profiles } = useAuth();
  const url = id ? profiles[id]?.banner : undefined;
  const img = url && /^https?:/.test(url) ? url : null;
  return (
    <View style={{ height, backgroundColor: TONE.acc, overflow: 'hidden' }}>
      {img ? (
        <>
          <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,14,30,0.28)' }]} />
        </>
      ) : (
        <View pointerEvents="none" style={st.sign}>
          <Text style={st.p}>P</Text>
        </View>
      )}
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  sign: { position: 'absolute', right: -24, bottom: -40, width: 200, height: 200, borderRadius: 40, borderWidth: 10, borderColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center' },
  p: { fontFamily: FONT.sb, fontSize: 140, lineHeight: 160, color: 'rgba(255,255,255,0.10)' },
});
