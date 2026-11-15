import { AGENT } from './siteContent';

// Relance automatique envoyée aux visiteurs qui ont fait l'estimation sans prendre rendez-vous.
export const AUTO_FOLLOWUP_STEP = 'Relance automatique : estimation sans rendez-vous';
// Seconde relance, envoyée à la main par la conseillère (vers J+10), depuis le dossier du contact.
export const SECOND_FOLLOWUP_STEP = 'Relance n°2 (abandon) : envoi manuel';
/** Nombre de jours après la demande à partir desquels la relance n°2 est conseillée */
export const SECOND_FOLLOWUP_DAYS = 10;

export interface AutoFollowupConfig {
  enabled: boolean;
  delayMinutes: number;
  subject: string;
  body: string;
}

export const DEFAULT_AUTO_FOLLOWUP: AutoFollowupConfig = {
  enabled: true,
  delayMinutes: 10,
  subject: '{Prénom}, votre estimation à {Ville} : de {PrixBas} à {PrixHaut}',
  body: [
    '<p>Bonjour {Prénom},</p>',
    "<p>Vous avez récemment estimé votre {TypeBien} à {Ville} avec notre assistant. Il l'évalue entre <strong>{PrixBas} et {PrixHaut}</strong>.</p>",
    "<p>Cette fourchette est un bon point de départ. Elle s'appuie sur les ventes réelles de votre secteur, mais elle reste une première indication : un robot ne peut pas voir votre bien.</p>",
    "<p>Ce qui fait vraiment la valeur d'un logement, c'est ce qu'on ne voit pas sur une carte : l'état, la luminosité, l'agencement, les travaux faits, l'environnement immédiat. Sur ces points, l'écart entre une estimation automatique et la réalité peut être important, dans un sens comme dans l'autre.</p>",
    "<p>C'est pourquoi je vous propose une visite <strong>offerte et sans engagement</strong>. Je vous remets ensuite un avis de valeur précis, basé sur votre bien et sur les ventes récentes autour de chez vous.</p>",
    `<p>Il suffit de choisir un créneau ci-dessous. Si vous préférez m'appeler, je réponds au ${AGENT.phone}.</p>`,
  ].join(''),
};

/** Message de la relance n°2 (texte simple, variables remplacées à l'envoi). Modifiable depuis la page E-mail. */
export interface SecondFollowupConfig {
  subject: string;
  body: string;
}

export const DEFAULT_SECOND_FOLLOWUP: SecondFollowupConfig = {
  subject: 'Votre projet de vente à {Ville} : où en êtes-vous ?',
  body: [
    'Bonjour {Prénom},',
    "Il y a quelques jours, vous avez estimé votre {TypeBien} à {Ville} avec notre assistant. Je me permets de revenir vers vous, sans insister : peut-être n'avez-vous pas encore eu le temps d'y réfléchir, ou votre projet a évolué.",
    "Si vous le souhaitez, je vous propose toujours une visite offerte et sans engagement. Elle permet de voir ce qu'une estimation en ligne ne peut pas montrer (l'état, la luminosité, l'agencement) et de vous remettre un avis de valeur précis.",
    `Si ce n'est pas le bon moment, aucun souci : répondez simplement à ce message et je ne vous relancerai plus. Sinon, vous pouvez choisir un créneau ci-dessous ou m'appeler au ${AGENT.phone}.`,
  ].join('\n\n'),
};
