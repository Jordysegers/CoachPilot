// Zachte overgang: een tab komt binnen met een korte fade en een klein stukje omhoog.
// Alleen als je vanaf een andere tab komt (of de eerste keer), niet als je terugkomt van een
// scherm dat erbovenop lag (nieuws, een vraag): dan staat de pagina er gewoon meteen weer.
import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

export function Appear({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(1)).current;
  const nav = useNavigation();
  const replay = useRef(true);
  useFocusEffect(
    useCallback(() => {
      let stop = false;
      if (replay.current)
        AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
          if (stop || reduce) return;
          v.setValue(0);
          Animated.timing(v, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
        });
      return () => {
        stop = true;
        v.stopAnimation();
        v.setValue(1);
        // Nog steeds in de tabbalk (andere tab gekozen)? Dan de volgende keer weer animeren.
        // Ligt er een scherm bovenop? Dan niet.
        replay.current = !!nav.getParent()?.isFocused();
      };
    }, [v, nav]),
  );
  return (
    <Animated.View style={[{ flex: 1, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}
