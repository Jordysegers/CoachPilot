// GPS voor de navigatie. In de eigen app (niet Expo Go) loopt die ook door met het scherm uit of in een andere app,
// via een achtergrondtaak. In Expo Go kan dat niet; daar volgen we je alleen met de app open.
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

const TASK = 'busconnect-nav-gps';
type Fix = Location.LocationObject;
const subs = new Set<(f: Fix) => void>();

// Moet bij het opstarten van de app gedefinieerd zijn (daarom importeert _layout dit bestand).
try {
  TaskManager.defineTask(TASK, async ({ data, error }) => {
    if (error) return;
    const locs: Fix[] = (data as any)?.locations || [];
    for (const l of locs) subs.forEach((f) => f(l));
  });
} catch {}

export const inExpoGo = Constants.executionEnvironment === 'storeClient';

const OPTS = {
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 1000,
  distanceInterval: 0,
};

/** Start de GPS voor navigatie; geeft een functie terug om te stoppen, en of het in de achtergrond doorloopt. */
export async function startNavGps(onFix: (f: Fix) => void): Promise<{ stop: () => void; background: boolean }> {
  if (!inExpoGo) {
    const bgOpts = {
      ...OPTS,
      activityType: Location.ActivityType.AutomotiveNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: { notificationTitle: 'BusConnect navigeert', notificationBody: 'Je route loopt door op de achtergrond' },
    };
    const start = async () => {
      subs.add(onFix);
      await Location.startLocationUpdatesAsync(TASK, bgOpts);
    };
    try {
      await start();
      return { stop: () => stopBg(onFix), background: true };
    } catch {
      subs.delete(onFix);
      // Mogelijk is 'Altijd' nodig: één keer vragen en opnieuw proberen.
      try {
        const bg = await Location.requestBackgroundPermissionsAsync();
        if (bg.status === 'granted') {
          await start();
          return { stop: () => stopBg(onFix), background: true };
        }
      } catch {
        subs.delete(onFix);
      }
    }
  }
  const w = await Location.watchPositionAsync(OPTS, onFix);
  return { stop: () => w.remove(), background: false };
}

function stopBg(onFix: (f: Fix) => void) {
  subs.delete(onFix);
  Location.hasStartedLocationUpdatesAsync(TASK)
    .then((on) => (on ? Location.stopLocationUpdatesAsync(TASK) : undefined))
    .catch(() => {});
}
