// Foto's schermvullend bekijken: vegen tussen foto's, knijpen om in te zoomen.
import { Image } from 'expo-image';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, FONT } from '../lib/theme';
import { Icon } from './ui';

type Open = (urls: string[], index?: number) => void;
const Ctx = createContext<Open>(() => {});

/** Opent de fotoviewer: open(urls, index). */
export const useLightbox = () => useContext(Ctx);

export function LightboxProvider({ children }: { children: ReactNode }) {
  const [st8, setSt8] = useState<{ urls: string[]; i: number } | null>(null);
  return (
    <Ctx.Provider value={(urls, index = 0) => urls.length && setSt8({ urls, i: index })}>
      {children}
      {st8 && <Viewer urls={st8.urls} start={st8.i} onClose={() => setSt8(null)} />}
    </Ctx.Provider>
  );
}

function Viewer({ urls, start, onClose }: { urls: string[]; start: number; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(start);
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <StatusBar barStyle="light-content" />
      <View style={st.wrap}>
        <FlatList
          data={urls}
          horizontal
          pagingEnabled
          initialScrollIndex={start}
          getItemLayout={(_, k) => ({ length: width, offset: width * k, index: k })}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(u, k) => u + k}
          onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <ScrollView
              style={{ width, height }}
              contentContainerStyle={{ width, height, alignItems: 'center', justifyContent: 'center' }}
              maximumZoomScale={4}
              minimumZoomScale={1}
              centerContent
              bouncesZoom
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
            >
              <Image source={{ uri: item }} style={{ width, height }} contentFit="contain" transition={120} />
            </ScrollView>
          )}
        />
        <View style={[st.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          {urls.length > 1 ? <Text style={st.count}>{`${i + 1} / ${urls.length}`}</Text> : <View />}
          <Pressable onPress={onClose} hitSlop={12} style={st.close} accessibilityRole="button" accessibilityLabel="Sluiten">
            <Icon name="close" size={22} color={C.white} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  count: { fontFamily: FONT.m, fontSize: 15, lineHeight: 20, color: 'rgba(255,255,255,0.85)', marginLeft: 4 },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
});
