// Basisartikelen voor de naslag. Beheerders en redacteuren kunnen ze aanvullen of overschrijven
// (collectie "wiki" in Supabase, zelfde id). Tekstopmaak: "## " kop, "- " opsomming, lege regel = alinea.

export type WikiCat = { id: string; t: string; d: string; ic: string };
export type WikiArticle = {
  id: string;
  cat: string;
  title: string;
  summary: string;
  body: string;
  sources?: { t: string; url: string }[];
  updatedAt?: number;
  by?: string;
  order?: number;
  deleted?: boolean;
};

export const WIKI_CATS: WikiCat[] = [
  { id: 'regels', t: 'Rij- en rusttijden', d: 'Rijtijden, pauzes, rust en de 12-dagenregeling', ic: 'time-outline' },
  { id: 'tacho', t: 'Tachograaf', d: 'Kaart, handmatige invoer en storingen', ic: 'speedometer-outline' },
  { id: 'buitenland', t: 'Buitenland', d: 'Tol, vignetten en milieuzones', ic: 'globe-outline' },
  { id: 'praktisch', t: 'Praktisch onderweg', d: 'Pech, schade en werken met Coachpilot', ic: 'construct-outline' },
];

const CHECK = 'Regels veranderen. Twijfel je, kijk dan bij de officiële bron hieronder of vraag het je planner.';

export const WIKI_SEED: WikiArticle[] = [
  {
    id: 'rij-en-rusttijden',
    cat: 'regels',
    order: 1,
    title: 'Rij- en rusttijden in het kort',
    summary: 'De belangrijkste getallen uit de Europese regels voor bus- en touringcarchauffeurs.',
    body: `De rij- en rusttijden voor touringcars staan in Europese verordening 561/2006. Dit zijn de hoofdregels.

## Rijden
- Per dag maximaal 9 uur rijden. Twee keer per week mag dat 10 uur zijn.
- Per week maximaal 56 uur rijden.
- Twee weken achter elkaar samen maximaal 90 uur.

## Pauze
- Na 4,5 uur rijden neem je minstens 45 minuten pauze.
- Je mag de pauze splitsen in 15 minuten en daarna 30 minuten, in die volgorde.

## Dagelijkse rust
- Normaal minstens 11 uur aaneengesloten.
- Tussen twee weekrusten mag je die maximaal 3 keer verkorten tot 9 uur.
- Splitsen mag ook: eerst minstens 3 uur, later minstens 9 uur.
- De dagelijkse rust moet klaar zijn binnen 24 uur na het einde van je vorige rust.

## Wekelijkse rust
- Een normale weekrust is minstens 45 uur.
- Een verkorte weekrust is minstens 24 uur. Het verschil compenseer je in één keer, vóór het einde van de derde week daarna.
- Je neemt een weekrust uiterlijk na zes perioden van 24 uur. Voor internationale groepsreizen is er een uitzondering: zie de 12-dagenregeling.

${CHECK}`,
    sources: [
      { t: 'Verordening (EG) 561/2006 op EUR-Lex', url: 'https://eur-lex.europa.eu/legal-content/NL/TXT/?uri=CELEX:32006R0561' },
      { t: 'Inspectie Leefomgeving en Transport', url: 'https://www.ilent.nl' },
    ],
  },
  {
    id: 'twaalf-dagenregeling',
    cat: 'regels',
    order: 2,
    title: 'De 12-dagenregeling',
    summary: 'Wanneer je bij een internationale groepsreis je weekrust mag uitstellen.',
    body: `Bij een internationale, ongeregelde groepsreis (een touringcarreis, geen lijndienst) mag je je wekelijkse rust uitstellen tot na maximaal 12 perioden van 24 uur na je vorige normale weekrust.

## Voorwaarden
- De reis duurt minstens 24 uur aaneengesloten in een ander land dan waar de reis begon.
- Rijd je tussen 22.00 en 06.00 uur, dan met twee chauffeurs, of je rijperiode is in die uren maximaal 3 uur.

## Daarna
- Na de reis neem je twee normale weekrusten achter elkaar.
- Of één normale en één verkorte weekrust van minstens 24 uur. Het verschil compenseer je dan binnen drie weken.

${CHECK}`,
    sources: [{ t: 'Verordening (EG) 561/2006, artikel 8 lid 6 bis', url: 'https://eur-lex.europa.eu/legal-content/NL/TXT/?uri=CELEX:32006R0561' }],
  },
  {
    id: 'tachograaf-basis',
    cat: 'tacho',
    order: 1,
    title: 'Tachograaf: zo doe je het goed',
    summary: 'Kaart, handmatige invoer, landcodes en wat je bij je moet hebben.',
    body: `## Kaart
- Steek je bestuurderskaart in zodra je dienst begint en haal hem pas uit aan het einde.
- Werk je met twee chauffeurs, dan gaat de kaart van wie rijdt in sleuf 1.

## Handmatige invoer
- Werkzaamheden of rust vóórdat je de kaart insteekt, voer je handmatig in.
- Kies bij het insteken de juiste activiteit: rijden, andere werkzaamheden, beschikbaarheid of rust.

## Landcodes
- Voer bij begin en einde van je dagelijkse werkperiode het land in.
- Een slimme tachograaf van de tweede generatie registreert grensovergangen zelf. Bij een oudere tachograaf voer je het nieuwe land in bij de eerste geschikte stop na de grens.

## Wat je bij je hebt
- Je bestuurderskaart.
- Je registraties van vandaag en de 56 dagen ervoor, zoals handgeschreven gegevens en printjes.

## Kaart kwijt of kapot
- Print aan het begin en einde van je rit een overzicht en zet daar je naam, kaartnummer en handtekening op.
- Meld het en vraag binnen 7 kalenderdagen een nieuwe kaart aan. In Nederland doe je dat bij Kiwa Register.

${CHECK}`,
    sources: [
      { t: 'Kiwa Register: tachograafkaarten', url: 'https://www.kiwa.com/nl/nl/' },
      { t: 'Inspectie Leefomgeving en Transport', url: 'https://www.ilent.nl' },
    ],
  },
  {
    id: 'tol-bus',
    cat: 'buitenland',
    order: 1,
    title: 'Tol met de bus in Europa',
    summary: 'Waar je als touringcar tol betaalt en hoe, per land in het kort.',
    body: `Tol voor bussen verschilt per land. Regel het vooraf, dan sta je niet stil bij de grens.

## Per land
- Duitsland: voor bussen geldt de vrachtwagentol (Maut) niet.
- Oostenrijk: voertuigen zwaarder dan 3,5 ton betalen tol per kilometer met een GO-Box achter de voorruit.
- Zwitserland: bussen betalen een vaste heffing per periode (PSVA). Die regel je vooraf of bij de grens.
- Frankrijk, Italië en Spanje: tolwegen met poorten. Een bus valt in een hogere klasse. Met een tolbadge rijd je door de snelle baan.
- Slovenië en Tsjechië: elektronische tol per kilometer voor voertuigen zwaarder dan 3,5 ton.

Je werkgever regelt badges en boxen meestal centraal. Vraag het na vóór vertrek.

${CHECK}`,
    sources: [
      { t: 'GO-Maut Oostenrijk', url: 'https://www.go-maut.at' },
      { t: 'Zwitserse douane (BAZG)', url: 'https://www.bazg.admin.ch' },
    ],
  },
  {
    id: 'milieuzones',
    cat: 'buitenland',
    order: 2,
    title: 'Milieuzones in Europa',
    summary: 'Waar je een vignet of registratie nodig hebt voordat je een stad in rijdt.',
    body: `Veel Europese steden hebben een milieuzone. Wat er nodig is, verschilt per land.

## Per land
- Duitsland: een Umweltplakette, meestal de groene. Bestel hem vooraf.
- Frankrijk: een Crit'Air-vignet. Bestel het alleen via de officiële site, andere sites rekenen extra.
- België: in Antwerpen, Gent en Brussel moet je een buitenlands voertuig vooraf registreren.
- Italië: veel binnensteden hebben een ZTL met camera's. Een bus heeft daar vaak een vergunning nodig, die de klant of het reisbureau aanvraagt.
- Nederland: steden kunnen eigen regels voor touringcars hebben, zoals een vergunning of vaste halteplaatsen.

## Tip
Vraag bij een stedentrip altijd vooraf hoe en waar je mag in- en uitstappen. Collega's in de Community weten het vaak.

${CHECK}`,
    sources: [
      { t: "Crit'Air, officiële site", url: 'https://www.certificat-air.gouv.fr' },
      { t: 'Milieuzones in België', url: 'https://www.lez.brussels' },
    ],
  },
  {
    id: 'pech-en-schade',
    cat: 'praktisch',
    order: 1,
    title: 'Pech, schade of een ongeluk',
    summary: 'Wat je stap voor stap doet, met een bus vol passagiers.',
    body: `## Eerst veiligheid
- Zet de bus zo veilig mogelijk neer, alarmlichten aan, hesje aan.
- Laat passagiers alleen uitstappen als dat veiliger is dan blijven zitten, en dan aan de kant van de vangrail.
- Bij gewonden of gevaar: bel 112.

## Daarna
- Bel je planner of werkgever.
- Maak foto's van de situatie, de schade en kentekens.
- Vul het Europees schadeformulier in met de andere partij. Teken niets wat je niet begrijpt.
- Print bij twijfel een tachograafoverzicht van de dag.

## Passagiers
- Vertel rustig wat er aan de hand is en wat er gaat gebeuren.
- Houd een lijst bij wie er in de bus zit.`,
  },
  {
    id: 'werken-met-coachpilot',
    cat: 'praktisch',
    order: 2,
    title: 'Zo werkt Coachpilot',
    summary: 'Parkings doorgeven, sluitingen melden, vragen stellen en de naslag aanvullen.',
    body: `Coachpilot wordt gemaakt door chauffeurs zelf. Hoe meer je deelt, hoe beter het voor iedereen werkt.

## Parkings
- Mist er een plek? Tik op Kaart op + en prik de plek.
- Klopt iets niet, of is een plek dicht? Open de parking en kies Wijziging doorgeven of Meld dat deze plek gesloten is.
- Schrijf een beoordeling. Collega's zien zo snel of een plek de moeite waard is.

## Vragen
- Stel je vraag op Home of bij Vragen. Kies een categorie, dan vinden de juiste mensen hem.
- Het antwoord dat het meest helpt, krijgt de meeste duimpjes en komt bovenaan.

## Naslag
- Mis je iets, of klopt een artikel niet meer? Tik in het artikel op Verbetering voorstellen.`,
  },
];
