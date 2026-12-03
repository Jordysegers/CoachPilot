// Welkomstwizard: drie schermen om door te vegen, voor wie voor het eerst inlogt.
import type React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PSign } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useSettings } from '../lib/settings';
import { C, FONT, T } from '../lib/theme';
import { markWelcomeSeen, WELCOME_ICONS } from '../lib/welcome';

export default function Welcome() {
  const { uid } = useAuth();
  const { welcome } = useSettings();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [i, setI] = useState(0);
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const last = i === welcome.length - 1;

  function done() {
    if (uid) markWelcomeSeen(uid);
    router.back();
  }
  function next() {
    if (last) return done();
    ref.current?.scrollTo({ x: width * (i + 1), animated: true });
    setI(i + 1);
  }

  return (
    <View style={[st.wrap, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <View pointerEvents="none" style={st.glow} />
      <View style={st.top}>
        <PSign size={32} />
        <Text style={[T.bodyM, { color: C.white, flex: 1 }]}>Coachpilot</Text>
        {!last && (
          <Pressable onPress={done} hitSlop={10} accessibilityRole="button">
            <Text style={[T.bodyM, { color: 'rgba(255,255,255,0.85)' }]}>Overslaan</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}
      >
        {welcome.map((s, k) => (
          <View key={k} style={[st.page, { width }]}>
            <View style={st.art}>
              <View style={st.ring} />
              <View style={st.disc}>
                <Ionicons name={WELCOME_ICONS[k] || 'sparkles'} size={64} color={C.white} />
              </View>
            </View>
            <Text style={st.step}>{`${k + 1} van ${welcome.length}`}</Text>
            <Text style={st.title}>{s.title}</Text>
            <Text style={st.text}>{s.text}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={st.dots}>
        {welcome.map((_, k) => (
          <View key={k} style={[st.dot, k === i && st.dotOn]} />
        ))}
      </View>
      <Pressable onPress={next} style={({ pressed }) => [st.btn, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]} accessibilityRole="button">
        <Text style={[T.bodyM, { color: '#2440B4', fontFamily: FONT.sb }]}>{last ? 'Aan de slag' : 'Volgende'}</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#3550E6', experimental_backgroundImage: 'linear-gradient(165deg, #5A75FF 0%, #3550E6 50%, #2440B4 100%)', overflow: 'hidden' },
  glow: { position: 'absolute', top: -160, right: -140, width: 420, height: 420, borderRadius: 210, backgroundColor: 'rgba(255,255,255,0.08)' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, height: 48 },
  page: { paddingHorizontal: 28, justifyContent: 'center', gap: 12 },
  art: { alignSelf: 'center', width: 200, height: 200, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  ring: { position: 'absolute', width: 200, height: 200, borderRadius: 100, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  disc: { width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  step: { fontFamily: FONT.m, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.75)' },
  title: { fontFamily: FONT.sb, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, color: C.white },
  text: { fontFamily: FONT.r, fontSize: 17, lineHeight: 26, color: 'rgba(255,255,255,0.88)' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotOn: { width: 24, backgroundColor: C.white },
  btn: { marginHorizontal: 20, height: 56, borderRadius: 28, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
});
