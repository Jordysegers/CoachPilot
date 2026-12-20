// Welkomstwizard: drie schermen om door te vegen, voor wie voor het eerst inlogt.
import type React from 'react';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, PSign } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useSettings } from '../lib/settings';
import { C, FONT, T } from '../lib/theme';
import { markWelcomeSeen } from '../lib/welcome';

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
      <View style={st.top}>
        <PSign size={32} />
        <Text style={[T.bodyM, { color: C.white, flex: 1 }]}>BusConnect</Text>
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
              <Preview k={k % 3} />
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
        <Text style={[T.bodyM, { color: C.white, fontFamily: FONT.sb }]}>{last ? 'Aan de slag' : 'Volgende'}</Text>
      </Pressable>
    </View>
  );
}

/** Per stap een echt stukje app: een busroute, een parking, een vraag aan collega's. */
function Preview({ k }: { k: number }) {
  if (k === 0)
    return (
      <View style={st.card}>
        <View style={st.row}>
          <Text style={st.big}>1 u 12 min</Text>
          <Text style={T.small}>86 km · aankomst 14:05</Text>
        </View>
        <View style={st.route}>
          <View style={[st.routeDot, { backgroundColor: C.ink }]} />
          <View style={st.routeLine} />
          <PSign size={22} />
        </View>
        <View style={st.fact}>
          <Icon name="bus-outline" size={16} color={C.ink2} />
          <Text style={T.small}>Berekend voor jouw bus: 13,5 m · 3,9 m · 24 t</Text>
        </View>
        <View style={st.fact}>
          <Icon name="checkmark-circle" size={16} color={C.ok} />
          <Text style={[T.small, { color: C.ok }]}>Geen borden voor jouw bus op de route</Text>
        </View>
      </View>
    );
  if (k === 1)
    return (
      <View style={st.card}>
        <View style={[st.row, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
          <PSign size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={T.bodyM}>Geldersestraat</Text>
            <Text style={T.meta}>Parkeerplaats · Amersfoort · 1,2 km</Text>
          </View>
        </View>
        <View style={st.tags}>
          {(['Toilet', 'Overnachten', '12 plekken'] as const).map((t) => (
            <View key={t} style={st.tag}>
              <Text style={T.label}>{t}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  return (
    <View style={st.card}>
      <View style={st.fact}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#2E47D6' }} />
        <Text style={T.label}>Parkeren & overnachten</Text>
      </View>
      <Text style={[T.h3, { fontSize: 17, lineHeight: 23 }]}>Waar kan ik met 15 meter staan bij de Keukenhof?</Text>
      <View style={[st.fact, { marginTop: 4 }]}>
        <Text style={[T.meta, { flex: 1 }]}>Marco · 2 uur geleden</Text>
        <Icon name="chatbubble-outline" size={14} color={C.ink2} />
        <Text style={[T.label, { color: C.ink2 }]}>4 antwoorden</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#1D2939', overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, height: 48 },
  page: { paddingHorizontal: 28, justifyContent: 'center', gap: 12 },
  art: { minHeight: 200, justifyContent: 'center', marginBottom: 28 },
  card: { backgroundColor: C.card, borderRadius: 20, borderCurve: 'continuous', padding: 20, gap: 12, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } },
  row: { gap: 2 },
  big: { fontFamily: FONT.sb, fontSize: 24, lineHeight: 30, color: C.ink },
  route: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  routeDot: { width: 10, height: 10, borderRadius: 5 },
  routeLine: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#4A6CFF' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: C.raised, justifyContent: 'center' },
  step: { fontFamily: FONT.m, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.75)' },
  title: { fontFamily: FONT.sb, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, color: C.white },
  text: { fontFamily: FONT.r, fontSize: 17, lineHeight: 26, color: 'rgba(255,255,255,0.88)' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotOn: { width: 24, backgroundColor: C.accent },
  btn: { marginHorizontal: 20, height: 56, borderRadius: 28, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
});
