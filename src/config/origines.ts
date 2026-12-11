// Origine de chaque règle, exigence ou point de contrôle, et liste fermée des
// paragraphes ISO 22716:2007 autorisés (section « Traçabilité ISO 22716 »).

export const PARAGRAPHES_ISO = [
  '1', '2.20', '2.22', '2.23', '3.3.1.3', '3.5.1.2', '3.5.1.3', '3.5.1.4', '3.6',
  '4.1', '4.1.2', '4.2', '4.3', '4.4', '4.5', '4.6', '4.7', '4.8', '4.9', '4.9.3',
  '4.10', '4.11', '4.12', '4.13', '5.2.2', '5.3.2', '5.3.3', '6.3', '6.4', '6.5',
  '6.6.4', '6.6.6', '6.8', '7.2.4.1', '7.2.6', '7.3.8', '8.3.1', '8.3.2', '8.3.3',
  '8.5', '9.8', '10', '11.3', '11.4', '14.3.4',
] as const;
export type ParagrapheIso = (typeof PARAGRAPHES_ISO)[number];

export type Origine =
  | { type: 'iso'; paragraphes: ParagrapheIso[] }
  | { type: 'conception' }
  | { type: 'ingenierie' }
  | { type: 'securite' }
  | { type: 'national' }
  | { type: 'client' };

export const iso = (...paragraphes: ParagrapheIso[]): Origine => ({ type: 'iso', paragraphes });
export const CONCEPTION: Origine = { type: 'conception' };
export const INGENIERIE: Origine = { type: 'ingenierie' };
export const SECURITE: Origine = { type: 'securite' };
export const NATIONAL: Origine = { type: 'national' };
export const CLIENT: Origine = { type: 'client' };

export function libelleOrigine(o: Origine): string {
  switch (o.type) {
    case 'iso': return `ISO 22716 § ${o.paragraphes.join(', ')}`;
    case 'conception': return 'Choix de conception';
    case 'ingenierie': return 'Recommandation d’ingénierie';
    case 'securite': return 'Sécurité et environnement';
    case 'national': return 'Réglementation nationale';
    case 'client': return 'Choix du client';
  }
}

/** Chapitres ISO utilisés pour classer les exigences. */
export const CHAPITRES: Record<string, string> = {
  '1': 'Domaine d’application',
  '2': 'Termes et définitions',
  '3': 'Personnel',
  '4': 'Locaux',
  '5': 'Équipements',
  '6': 'Matières premières et articles de conditionnement',
  '7': 'Production',
  '8': 'Produits finis',
  '9': 'Laboratoire de contrôle qualité',
  '10': 'Produits hors spécifications',
  '11': 'Déchets',
  '14': 'Réclamations et rappels',
};

export const chapitreDe = (p: string) => p.split('.')[0];
