// Justification du classement de chaque local dans une zone. La sectorisation
// est un choix de conception ; chaque classement s'appuie sur les paragraphes
// de l'ISO 22716 qu'il sert.
import { CONCEPTION, iso, type Origine } from '../config/origines';
import type { Local } from '../engine/types';

export interface Justification { texte: string; origines: Origine[] }

export function justificationZone(l: Local): Justification {
  if (l.type === 'sasPersonnel' || l.type === 'sasMatieres') {
    const z = l.zoneDesservie === 'blanche' ? 'Blanche' : 'Sèche';
    return {
      origines: [iso('4.4', '3.5.1.2', '3.5.1.3'), CONCEPTION],
      texte: `Le sas appartient à la zone ${z} qu’il dessert : il en contrôle l’accès (${l.type === 'sasPersonnel' ? 'lavage des mains, tenue de zone' : 'décartonnage et transfert des matières'}) et rend les flux définis.`,
    };
  }
  if (l.type === 'pesee') {
    return {
      origines: [iso('2.20', '7.2.4.1', '4.2'), CONCEPTION],
      texte: 'Interface contrôlée : la pesée est la première étape de la fabrication et manipule des matières ouvertes dans des récipients propres ; elle est séparée des zones grises et précède l’entrée en production.',
    };
  }
  if (l.type === 'laverie') {
    return {
      origines: [iso('4.2', '4.9'), CONCEPTION],
      texte: 'Interface contrôlée : zone de lavage séparée, recevant le matériel sale et rendant du matériel propre à la production ; évacuations sans refoulement.',
    };
  }
  if (l.zone === 'blanche') {
    return {
      origines: [iso('4.1', '4.1.2', '4.2'), CONCEPTION],
      texte: 'Zone Blanche : fabrication et conditionnement primaire de produits à risque microbiologique (produits aqueux) ; le niveau d’exigence le plus élevé protège le produit.',
    };
  }
  if (l.zone === 'seche') {
    return {
      origines: [iso('4.1', '4.1.2', '4.2'), CONCEPTION],
      texte: 'Zone Sèche : produits peu sensibles au risque microbiologique (savons, poudres), séparés de la zone Blanche ; poussières confinées.',
    };
  }
  if (l.zone === 'interface') return { origines: [iso('4.2'), CONCEPTION], texte: 'Interface contrôlée : local ajouté manuellement à ce niveau de propreté.' };
  return {
    origines: [iso('4.2'), CONCEPTION],
    texte: 'Zone Grise : stockage, contrôle, annexes ou circulation ; zone séparée ou délimitée sans exigence de propreté de production.',
  };
}
