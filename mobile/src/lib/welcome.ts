// Welkomstwizard: drie schermen voor wie voor het eerst inlogt. Beheerders passen de tekst aan (settings/welcome).
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Slide = { title: string; text: string };

export const WELCOME_DEFAULT: Slide[] = [
  {
    title: 'Welkom bij Coachpilot',
    text: 'De app van en voor touringcarchauffeurs. Hier help je elkaar onderweg: met vragen, tips en plekken waar je met de bus terechtkunt.',
  },
  {
    title: 'Parkings in heel Europa',
    text: 'Op de kaart vind je parkings en stopplaatsen voor bussen. Mist er een plek of klopt iets niet? Geef het door, dan heeft iedereen er wat aan.',
  },
  {
    title: 'Vraag het je collega’s',
    text: 'Stel een vraag, zoek terug wat anderen al wisten en kijk in de naslag voor regels en praktische tips. Samen weten we meer dan alleen.',
  },
];

export const WELCOME_ICONS = ['bus', 'map', 'chatbubbles'] as const;

const key = (uid: string) => 'cp-welcome-' + uid;
export const welcomeSeen = (uid: string) => AsyncStorage.getItem(key(uid)).then((v) => !!v).catch(() => true);
export const markWelcomeSeen = (uid: string) => AsyncStorage.setItem(key(uid), '1').catch(() => {});
