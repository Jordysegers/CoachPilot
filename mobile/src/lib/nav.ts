// Navigeren met een andere app (Apple Kaarten, Google Maps of Waze).
import { ActionSheetIOS, Alert, Linking, Platform } from 'react-native';

export function openNavigation(lat: number, lon: number, title = 'Navigeer met') {
  const apple = `http://maps.apple.com/?daddr=${lat},${lon}&dirflg=d`;
  if (Platform.OS !== 'ios') return void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`);
  const apps = [
    ['Apple Kaarten', apple],
    // Universele links: openen de app als die er is, anders de website. iOS laat Expo Go niet
    // controleren of comgooglemaps:// of waze:// bestaat, daarom geen canOpenURL.
    ['Google Maps', `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=driving`],
    ['Waze', `https://waze.com/ul?ll=${lat},${lon}&navigate=yes`],
  ];
  ActionSheetIOS.showActionSheetWithOptions({ options: [...apps.map((a) => a[0]), 'Annuleer'], cancelButtonIndex: apps.length, title }, (i) => {
    const url = apps[i]?.[1];
    if (url) Linking.openURL(url).catch(() => Alert.alert(`${apps[i][0]} openen lukte niet`));
  });
}
