# Coachpilot – iOS-app (Expo)

De echte iPhone-app van Coachpilot, gebouwd met Expo (SDK 58) en React Native.
Hij gebruikt **dezelfde Supabase-database** als de web-app: accounts, posts, reviews,
nieuws en de hangout zijn dus meteen gedeeld tussen web en app.

## Wat zit erin (fase 1)

| Tab | Wat werkt |
| --- | --- |
| **Parkeren** | Apple Kaarten met alle busparkings (basislijst + wijzigingen uit de database), zoeken, filters (toilet, overnachten, afval, wasstraat), je eigen locatie, sluitingen. |
| Parking-detail | Info, voorzieningen, foto, beoordelingen lezen en plaatsen, navigeren via Apple Kaarten, Google Maps of Waze, bellen, delen, een vraag stellen over de plek. |
| **Community** | Onderwerpen per categorie, onbeantwoorde vragen, discussie met reacties, "nuttig"-likes, vraag stellen, eigen onderwerp verwijderen. |
| **Nieuws** | Berichten met foto en bron, reacties. |
| **Hangout** | Live chat (met de anti-spamregels uit de database). |
| **Account** | Inloggen, registreren, wachtwoord vergeten, profiel en profielfoto bewerken, uitloggen, verzoek om je account te verwijderen. |

Nog niet overgezet (volgt in fase 2+): milieuzones en Amsterdam-kaartlagen,
doorrijhoogtes/gewichten (NDW), "Mijn bus"-afmetingen, parkings doorgeven met foto's,
pushmeldingen, @-vermeldingen en meldingen, chats/vrienden, moderatie, Pro-abonnement, advertenties.

## Structuur

```
mobile/
  src/app/            schermen (Expo Router: elk bestand is een scherm)
    (tabs)/           de vijf tabbladen
    parking/[id].tsx  parking-detail
    post/             discussie + nieuwe vraag
    news/[id].tsx     nieuwsbericht
  src/lib/            Supabase, datalaag (tabel `docs`), inloggen, vaste lijsten
  src/components/     knoppen, kaarten, invoerveld
  src/data/parkings.json  de 201 basis-parkings uit de web-app
```

## Testen op je iPhone (zonder Mac)

1. Installeer **Expo Go** uit de App Store.
2. Op een computer met Node 20+:
   ```bash
   cd mobile
   npm install
   npx expo start
   ```
3. Scan de QR-code met de Camera-app van je iPhone.

## Een echte iOS-build en TestFlight

Je hebt een **Apple Developer-account** nodig (€99 per jaar) en een gratis **Expo-account**.

```bash
cd mobile
npx eas-cli@latest login
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform ios
```

EAS bouwt de app in de cloud (je hebt geen Mac nodig) en zet hem in App Store Connect.
Van daaruit test je via TestFlight en dien je hem in voor de App Store.

Het bundle-id is `nl.coachpilot.app` (in `app.json`). Pas dat aan voordat je de eerste build maakt als je een ander id wilt.

## Voor de App Store-review

- **Account verwijderen**: Apple verplicht dit in de app. Nu stuurt de knop een e-mail naar info@coachpilot.app.
  Beter is een Vercel-functie `api/delete-account.js` die de gebruiker met de service-role key verwijdert (fase 2).
- **Melden en blokkeren**: voor apps met door gebruikers geplaatste inhoud vraagt Apple om een
  manier om inhoud te melden en gebruikers te blokkeren. De web-app heeft dit al; de app krijgt het in fase 2.
- Privacyverklaring-URL en supportpagina invullen in App Store Connect.
