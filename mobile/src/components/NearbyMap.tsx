// De kaart op Home: echte parkings in de buurt (of in Nederland), met een balk eronder naar de volledige kaart.
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { isStop, km, type Parking } from '../lib/domain';
import { useParkings } from '../lib/parkings';
import { C, R, shadowCard, T } from '../lib/theme';
import { Icon, PSign } from './ui';

type Pt = { lat: number; lon: number };
const NL = { latitude: 52.15, longitude: 5.3, latitudeDelta: 2.6, longitudeDelta: 2.6 };

export function NearbyMap() {
  const { parkings, closureOf } = useParkings();
  const [me, setMe] = useState<Pt | null>(null);

  // Alleen als je al toestemming gaf: geen vraag om je locatie op Home.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const p = await Location.getForegroundPermissionsAsync();
        if (!p.granted) return;
        const pos = (await Location.getLastKnownPositionAsync()) || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
        if (live && pos) setMe({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      } catch {}
    })();
    return () => {
      live = false;
    };
  }, []);

  const { region, shown, near } = useMemo(() => {
    if (!me) return { region: NL, shown: parkings.slice(0, 60), near: 0 };
    const withD = parkings.map((p) => ({ p, d: km(me, p) })).sort((a, b) => a.d - b.d);
    const near = withD.filter((x) => x.d <= 25).length;
    const take = withD.slice(0, Math.max(8, near)).slice(0, 40);
    const far = Math.min(Math.max(take[Math.min(7, take.length - 1)]?.d || 20, 8), 120);
    const delta = (far / 111) * 2.2;
    return { region: { latitude: me.lat, longitude: me.lon, latitudeDelta: delta, longitudeDelta: delta }, shown: take.map((x) => x.p), near };
  }, [me, parkings]);

  const label = me ? (near ? `${near} ${near === 1 ? 'parking' : 'parkings'} binnen 25 km` : 'Parkings bij jou in de buurt') : `${parkings.length.toLocaleString('nl-NL')} parkings voor bussen`;

  return (
    <Pressable onPress={() => router.navigate('/kaart')} style={({ pressed }) => [st.card, pressed && { opacity: 0.95 }]} accessibilityRole="button" accessibilityLabel={label + ', open de kaart'}>
      <View style={st.map} pointerEvents="none">
        <MapView
          key={me ? 'me' : 'nl'}
          style={StyleSheet.absoluteFill}
          initialRegion={region}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          showsPointsOfInterests={false}
          showsUserLocation={!!me}
          toolbarEnabled={false}
        >
          {shown.map((p: Parking) => (
            <Marker key={p.id} coordinate={{ latitude: p.lat, longitude: p.lon }} tracksViewChanges={false} anchor={{ x: 0.5, y: 0.5 }}>
              <PSign size={20} stop={isStop(p)} closed={!!closureOf(p)} />
            </Marker>
          ))}
        </MapView>
      </View>
      <View style={st.bar}>
        <PSign size={28} />
        <View style={{ flex: 1 }}>
          <Text style={T.bodyM} numberOfLines={1}>{label}</Text>
          <Text style={T.meta} numberOfLines={1}>{me ? 'Op basis van je laatste locatie' : 'Door chauffeurs bijgehouden, in heel Europa'}</Text>
        </View>
        <View style={st.open}>
          <Text style={[T.smallM, { color: C.accentText }]}>Kaart</Text>
          <Icon name="chevron-forward" size={16} color={C.accentText} />
        </View>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.card, borderCurve: 'continuous', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20,22,31,0.08)', ...shadowCard },
  map: { height: 176, backgroundColor: '#DCE3EA' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
