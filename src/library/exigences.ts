// Bibliothèque d'exigences, rédigées avec nos mots (le texte de l'ISO 22716:2007
// n'est ni reproduit ni intégré). Chaque exigence est rattachée à un type de
// local, une zone ou une particularité de ligne, et porte son origine.
import { CLIENT, CONCEPTION, INGENIERIE, NATIONAL, SECURITE, iso, type Origine } from '../config/origines';
import type { Local, LocalType, Zone } from '../engine/types';
import type { Particularite } from '../schema/projet';

export interface Exigence {
  id: string;
  texte: string;
  origine: Origine;
  cible: { types?: LocalType[]; zones?: Zone[]; particularites?: Particularite[]; production?: boolean; tous?: boolean };
  /** Ne se vérifie pas sur un plan : formation, documentation, programmes, audits. */
  exploitation?: boolean;
}

const PROD: LocalType[] = ['fabrication', 'cure', 'poudres', 'stockageVrac', 'condPrimaire'];
const STOCK: LocalType[] = ['quarantaine', 'magasinMP', 'magasinAC', 'magasinPF', 'enAttente', 'refuses', 'dangereux'];
const CONTROLE: LocalType[] = ['laboCQ', 'echantillotheque'];

export const EXIGENCES: Exigence[] = [
  // ---------------- ISO 22716 : locaux (chapitre 4) ----------------
  { id: 'loc-proteger', origine: iso('4.1'), cible: { production: true, types: ['pesee', 'sasMatieres'] },
    texte: 'Le local protège le produit, se nettoie, se désinfecte si nécessaire et s’entretient facilement, et limite les risques de confusion entre produits, matières et articles.' },
  { id: 'loc-conception', origine: iso('4.1.2'), cible: { production: true },
    texte: 'La conception du local tient compte du type de produit fabriqué, de l’existant et des méthodes de nettoyage prévues.' },
  { id: 'loc-separe', origine: iso('4.2'), cible: { tous: true },
    texte: 'La fonction du local (stockage, production, contrôle, annexes, lavage ou sanitaires) dispose d’une zone séparée ou clairement délimitée.' },
  { id: 'loc-espace', origine: iso('4.3'), cible: { types: ['quai', ...STOCK, ...PROD, 'activite'] },
    texte: 'L’espace disponible suffit aux opérations de réception, de stockage ou de production qui s’y déroulent.' },
  { id: 'loc-flux', origine: iso('4.4'), cible: { production: true, types: ['sasPersonnel', 'sasMatieres', 'pesee', 'quai', 'expedition'] },
    texte: 'Les circulations de matières, de produits et de personnel qui traversent ce local sont définies pour éviter toute confusion.' },
  { id: 'loc-surfaces', origine: iso('4.5'), cible: { production: true, types: ['pesee', 'sasPersonnel', 'sasMatieres', 'laverie'] },
    texte: 'Sols, murs, plafonds et fenêtres sont faciles à nettoyer ; en construction neuve, surfaces lisses et résistantes aux produits de nettoyage et de désinfection.' },
  { id: 'loc-fenetres', origine: iso('4.5'), cible: { production: true },
    texte: 'Fenêtres fixes si la ventilation est suffisante ; à défaut, ouvrants protégés par des moustiquaires.' },
  { id: 'loc-sanitaires', origine: iso('4.6'), cible: { types: ['vestiaire', 'sanitaires'] },
    texte: 'Lavabos, toilettes et vestiaires sont distincts des zones de production tout en restant accessibles depuis elles.' },
  { id: 'loc-eclairage', origine: iso('4.7'), cible: { production: true, types: ['pesee', 'laboCQ', 'condSecondaire', ...STOCK] },
    texte: 'Éclairage suffisant pour les opérations ; luminaires installés de façon à retenir les débris en cas de bris.' },
  { id: 'loc-ventilation', origine: iso('4.8'), cible: { production: true, types: ['pesee', 'laboCQ'] },
    texte: 'Ventilation suffisante pour les opérations prévues (la norme ne fixe ni niveau de pression ni classe d’air).' },
  { id: 'loc-condensation', origine: iso('4.9'), cible: { production: true, types: ['laverie'] },
    texte: 'Aucune égoutture ni condensation au-dessus des produits ; évacuations sans risque de refoulement.' },
  { id: 'loc-reseaux', origine: iso('4.9.3'), cible: { production: true },
    texte: 'Pas de tuyauteries, gaines ou poutres apparentes au-dessus des produits ou, à défaut, produit protégé ; ici, faux plafond technique.' },
  { id: 'loc-nettoyage', origine: iso('4.10', '4.11', '4.12'), cible: { tous: true }, exploitation: true,
    texte: 'Programme de nettoyage (et si besoin de désinfection) et programme de maintenance définis pour ce local.' },
  { id: 'loc-nuisibles', origine: iso('4.13'), cible: { types: ['quai', 'expedition', 'dechets', 'localTechnique'] },
    texte: 'Ouvertures sur l’extérieur conçues pour limiter l’entrée d’insectes, d’oiseaux et de rongeurs (porte rapide, rideau, désinsectiseur) ; abords maîtrisés.' },
  { id: 'loc-nuisibles-prog', origine: iso('4.13'), cible: { types: ['quai', 'expedition', 'dechets', ...STOCK] }, exploitation: true,
    texte: 'Programme de lutte contre les nuisibles appliqué et suivi.' },

  // ---------------- ISO 22716 : personnel (chapitre 3) ----------------
  { id: 'pers-acces', origine: iso('3.3.1.3'), cible: { production: true, types: ['laboCQ', 'refuses', 'pesee'] }, exploitation: true,
    texte: 'La direction définit les catégories de personnel autorisées à entrer dans ce local.' },
  { id: 'pers-mains', origine: iso('3.5.1.2'), cible: { types: ['sasPersonnel', 'sanitaires'] },
    texte: 'Moyens de lavage des mains à disposition du personnel (lave-mains prévu).' },
  { id: 'pers-tenue', origine: iso('3.5.1.3'), cible: { production: true, types: ['sasPersonnel', 'laboCQ', ...STOCK] }, exploitation: true,
    texte: 'Tenue adaptée à l’activité portée dans les zones de production, de contrôle et de stockage.' },
  { id: 'pers-alimentation', origine: iso('3.5.1.4'), cible: { production: true, types: [...CONTROLE, ...STOCK] }, exploitation: true,
    texte: 'Ni nourriture, ni boisson, ni tabac, ni médicaments personnels dans ce local.' },
  { id: 'pers-pause', origine: iso('3.5.1.4'), cible: { types: ['pause'] },
    texte: 'Salle de pause située hors des zones de production, de contrôle et de stockage, sans ouverture directe sur elles.' },
  { id: 'pers-visiteurs', origine: iso('3.6'), cible: { production: true, types: ['laboCQ'] }, exploitation: true,
    texte: 'Visiteurs de préférence non admis ; à défaut, informés au préalable, équipés d’une tenue et accompagnés.' },

  // ---------------- ISO 22716 : définitions (chapitre 2) ----------------
  { id: 'def-fabrication', origine: iso('2.20'), cible: { types: ['pesee', 'fabrication', 'stockageVrac', 'poudres'] },
    texte: 'Ce local fait partie de la fabrication, qui va de la pesée des matières jusqu’à l’obtention du vrac.' },
  { id: 'def-conditionnement', origine: iso('2.22', '2.23'), cible: { types: ['condPrimaire', 'condSecondaire'] },
    texte: 'Le conditionnement couvre remplissage et étiquetage ; un article est primaire s’il touche le produit, secondaire sinon.' },

  // ---------------- ISO 22716 : équipements (chapitre 5) ----------------
  { id: 'eq-vrac', origine: iso('5.2.2'), cible: { types: ['stockageVrac', 'fabrication'] },
    texte: 'Récipients de vrac protégés de la poussière et de l’humidité.' },
  { id: 'eq-implantation', origine: iso('5.3.2', '5.3.3'), cible: { types: [...PROD, 'activite', 'condSecondaire', 'pesee'] },
    texte: 'Équipements implantés pour que les déplacements de matières, de matériel et de personnel ne nuisent pas à la qualité, avec un dégagement autour pour le nettoyage et la maintenance.' },

  // ---------------- ISO 22716 : matières et articles (chapitre 6) ----------------
  { id: 'mp-reception', origine: iso('6.3', '6.4'), cible: { types: ['quai', 'quarantaine'] },
    texte: 'Contrôle à réception ; chaque matière ou article est identifié et porte un statut (accepté, refusé, en quarantaine).' },
  { id: 'mp-liberation', origine: iso('6.4', '6.5'), cible: { types: ['quarantaine', 'activite'] },
    texte: 'Les matières, y compris celles produites sur site, ne sont utilisées qu’après libération.' },
  { id: 'mp-sol', origine: iso('6.6.4'), cible: { types: ['quarantaine', 'magasinMP', 'magasinAC', 'dangereux'] },
    texte: 'Contenants fermés et stockés hors du sol (rayonnages ou palettes).' },
  { id: 'mp-statuts', origine: iso('6.6.6'), cible: { types: ['quarantaine', 'refuses'] },
    texte: 'Matières en quarantaine et matières refusées rangées dans des emplacements physiques distincts, ou système offrant la même assurance.' },
  { id: 'mp-eau', origine: iso('6.8'), cible: { types: ['localTechnique'], particularites: ['eau'] },
    texte: 'Eau de qualité définie ; réseau désinfectable, sans zone de stagnation.' },

  // ---------------- ISO 22716 : production (chapitre 7) ----------------
  { id: 'prod-pesee', origine: iso('7.2.4.1'), cible: { types: ['pesee'] }, exploitation: true,
    texte: 'Pesées réalisées dans des récipients propres et identifiés.' },
  { id: 'prod-vrac', origine: iso('7.2.6'), cible: { types: ['stockageVrac'] },
    texte: 'Vrac stocké dans une zone définie, avec une durée de stockage maximale fixée.' },
  { id: 'prod-encours', origine: iso('7.3.8'), cible: { types: ['condPrimaire', 'condSecondaire'] },
    texte: 'En-cours de conditionnement séparés et identifiés.' },

  // ---------------- ISO 22716 : produits finis, contrôle, hors spécifications, déchets, rappels ----------------
  { id: 'pf-zones', origine: iso('8.3.1', '8.3.2'), cible: { types: ['magasinPF', 'enAttente'] },
    texte: 'Produits finis stockés dans des zones définies, dans des conditions adaptées.' },
  { id: 'pf-statuts', origine: iso('8.3.3'), cible: { types: ['magasinPF', 'enAttente', 'refuses'] },
    texte: 'Produits libérés, en quarantaine et refusés rangés dans des emplacements distincts, ou système équivalent.' },
  { id: 'pf-retours', origine: iso('8.5'), cible: { types: ['refuses'] },
    texte: 'Produits retournés identifiés et stockés dans une zone définie.' },
  { id: 'cq-echantillons', origine: iso('9.8'), cible: { types: ['echantillotheque', 'laboCQ'] },
    texte: 'Échantillons de produits finis conservés dans une zone désignée.' },
  { id: 'hs-decision', origine: iso('10'), cible: { types: ['refuses'] }, exploitation: true,
    texte: 'Les produits et matières hors spécifications font l’objet d’une décision de destruction ou de retraitement par la qualité.' },
  { id: 'dechets-flux', origine: iso('11.3'), cible: { types: ['dechets'] },
    texte: 'Le flux des déchets ne perturbe ni la production ni le laboratoire ; collecte, transport, stockage et élimination maîtrisés.' },
  { id: 'dechets-contenants', origine: iso('11.4'), cible: { types: ['dechets'], production: true },
    texte: 'Contenants de déchets identifiés (nature et, si besoin, danger).' },
  { id: 'rappels', origine: iso('14.3.4'), cible: { types: ['refuses'] },
    texte: 'Produits rappelés identifiés et stockés à part, dans une zone sécurisée (local fermant à clé).' },
  { id: 'champ', origine: iso('1'), cible: { types: ['dangereux', 'localTechnique'] },
    texte: 'L’ISO 22716 traite de la qualité du produit : la sécurité du personnel et l’environnement relèvent d’autres textes (voir badges « Sécurité »).' },

  // ---------------- Choix de conception ----------------
  { id: 'cc-sectorisation', origine: CONCEPTION, cible: { zones: ['blanche', 'seche'] },
    texte: 'Sectorisation Blanche / Sèche / Grise retenue pour séparer les familles de produits et les niveaux d’exigence ; d’autres découpages sont possibles.' },
  { id: 'cc-sas-blanche', origine: CONCEPTION, cible: { zones: ['blanche'] },
    texte: 'Accès à la zone Blanche uniquement par son sas personnel et son sas matières ; angles arrondis entre sol, murs et plafond ; air traité.' },
  { id: 'cc-cp-contigu', origine: CONCEPTION, cible: { types: ['condPrimaire'] },
    texte: 'Conditionnement primaire contigu aux fabrications de sa zone pour un transfert direct du vrac.' },
  { id: 'cc-interface', origine: CONCEPTION, cible: { zones: ['interface'] },
    texte: 'Interface contrôlée (pesée, laverie) : niveau de propreté intermédiaire entre zone Grise et production, accès réservé au personnel en tenue de production.' },
  { id: 'iso-interface-surfaces', origine: iso('4.5', '4.9'), cible: { zones: ['interface'] },
    texte: 'Surfaces lisses et nettoyables, évacuations sans refoulement, pas de condensation au-dessus des matières ouvertes.' },
  { id: 'iso-interface-tenue', origine: iso('3.5.1.3', '3.3.1.3'), cible: { zones: ['interface'] }, exploitation: true,
    texte: 'Accès limité aux catégories de personnel autorisées, en tenue adaptée.' },
  { id: 'cc-sas-seche', origine: CONCEPTION, cible: { zones: ['seche'] },
    texte: 'Accès à la zone Sèche par ses propres sas personnel et matières.' },
  { id: 'cc-sas', origine: CONCEPTION, cible: { types: ['sasPersonnel', 'sasMatieres'] },
    texte: 'Sas à deux portes non ouvrables simultanément ; banc de franchissement côté personnel.' },
  { id: 'cc-pesee', origine: CONCEPTION, cible: { types: ['pesee'] },
    texte: 'Centrale de pesée en interface, contiguë aux sas matières, avec captation des poussières à la source.' },
  { id: 'cc-laverie', origine: CONCEPTION, cible: { types: ['laverie'] },
    texte: 'Entrée du matériel sale côté circulation aval et sortie du matériel propre côté production, par deux portes distinctes.' },
  { id: 'cc-quarantaine', origine: CONCEPTION, cible: { types: ['quarantaine'] },
    texte: 'Quarantaine physique retenue ; la norme admet aussi un système informatique offrant la même assurance.' },
  { id: 'cc-dechets', origine: CONCEPTION, cible: { types: ['dechets'] },
    texte: 'Local déchets avec sortie extérieure directe, sans repasser par la production.' },
  { id: 'cc-lt', origine: CONCEPTION, cible: { types: ['localTechnique'] },
    texte: 'Local technique avec accès maintenance depuis l’extérieur, sans entrer dans les zones de production.' },
  { id: 'cc-labo', origine: CONCEPTION, cible: { types: ['laboCQ'] },
    texte: 'Laboratoire accessible depuis la circulation amont, sans traverser la production.' },
  { id: 'cc-temporel', origine: CONCEPTION, cible: { types: ['condSecondaire', 'dechets', 'laverie', 'condPrimaire', 'cure', 'poudres'] },
    texte: 'Circulation aval partagée entre produits finis emballés, déchets et matériel sale en contenants fermés, à des créneaux distincts (séparation dans le temps).' },
  { id: 'cc-marche', origine: CLIENT, cible: { tous: true },
    texte: 'Marche en avant : amont → interface → production → aval, sans retour en arrière des matières.' },

  // ---------------- Recommandations d'ingénierie ----------------
  { id: 'ing-pression-blanche', origine: INGENIERIE, cible: { zones: ['blanche'], types: ['sasPersonnel', 'sasMatieres'] },
    texte: 'Zone Blanche en surpression par rapport à la zone Grise, sas à pression intermédiaire (valeurs dans les hypothèses).' },
  { id: 'ing-cta', origine: INGENIERIE, cible: { zones: ['blanche'] },
    texte: 'Air neuf filtré par la CTA, renouvellement adapté aux charges thermiques et à la maîtrise de l’humidité.' },
  { id: 'ing-panneaux', origine: INGENIERIE, cible: { production: true },
    texte: 'Cloisons et plafonds en panneaux sandwichs à parement lisse, joints étanches, plinthes à gorge.' },
  { id: 'ing-poudres', origine: INGENIERIE, cible: { types: ['poudres'], particularites: ['poussieres'] },
    texte: 'Local poudres confiné, en dépression par rapport aux locaux voisins, humidité relative maîtrisée, captation à la source ; aucune communication directe avec la zone Blanche.' },
  { id: 'ing-humidite', origine: INGENIERIE, cible: { particularites: ['humidite'] },
    texte: 'Humidité relative maîtrisée (déshumidification) pour éviter la prise en masse des poudres.' },
  { id: 'ing-vapeur', origine: INGENIERIE, cible: { particularites: ['vapeur'] },
    texte: 'Extraction des buées au droit des équipements à vapeur pour éviter la condensation.' },
  { id: 'ing-cure', origine: INGENIERIE, cible: { types: ['cure'], particularites: ['cure'] },
    texte: 'Salle de cure ventilée, température et humidité stables et enregistrées.' },
  { id: 'ing-epu', origine: INGENIERIE, cible: { types: ['localTechnique'] },
    texte: 'Boucle d’eau purifiée en circulation permanente, points d’usage sans bras mort.' },

  // ---------------- Sécurité et environnement (hors ISO 22716, § 1) ----------------
  { id: 'sec-dangereux', origine: SECURITE, cible: { types: ['dangereux'] },
    texte: 'Stockage séparé et ventilé, en façade, avec rétention ; incompatibles séparés (acides, bases, comburants) ; fiches de données de sécurité affichées.' },
  { id: 'sec-corrosif', origine: SECURITE, cible: { particularites: ['corrosif'] },
    texte: 'Produit corrosif (soude) : douche de sécurité et lave-œil à proximité, équipements de protection individuelle.' },
  { id: 'sec-incendie', origine: SECURITE, cible: { particularites: ['incendie'] },
    texte: 'Risque incendie : zonage des atmosphères explosives à étudier, matériel adapté, détection et moyens d’extinction.' },
  { id: 'sec-poussieres', origine: SECURITE, cible: { particularites: ['poussieres'] },
    texte: 'Poussières : évaluer le risque d’explosion et l’exposition du personnel ; protection respiratoire si nécessaire.' },
  { id: 'sec-vapeur', origine: SECURITE, cible: { particularites: ['vapeur'] },
    texte: 'Équipements sous pression ou à vapeur : contrôles réglementaires et protection contre les brûlures.' },
  { id: 'sec-dechets', origine: SECURITE, cible: { types: ['dechets'] },
    texte: 'Tri et élimination des déchets selon la réglementation environnementale locale (filières agréées).' },

  // ---------------- Réglementation nationale (à vérifier) ----------------
  { id: 'nat-sanitaires', origine: NATIONAL, cible: { types: ['sanitaires', 'vestiaire', 'pause'] },
    texte: 'Nombre de cabinets, vestiaires et équipements à vérifier selon le droit du travail local.' },
  { id: 'nat-dossier', origine: NATIONAL, cible: { production: true },
    texte: 'Plan coté, plan des flux et description des activités à joindre au dossier de déclaration auprès de l’autorité compétente (à vérifier).' },
];

export function exigencesDuLocal(l: Local): Exigence[] {
  const prod = PROD.includes(l.type) || (l.type === 'ajoute' && l.bande === 'production');
  return EXIGENCES.filter((e) => {
    const c = e.cible;
    return !!c.tous || (c.types?.includes(l.type) ?? false) || (c.production && prod) || (c.zones?.includes(l.zone) ?? false)
      || (c.particularites?.some((p) => l.particularites.includes(p)) ?? false);
  });
}

export function exigencesDeZone(z: Zone): Exigence[] {
  return EXIGENCES.filter((e) => e.cible.zones?.includes(z) || ((z === 'blanche' || z === 'seche') && e.cible.production) || e.cible.tous);
}

const ORDRE: Origine['type'][] = ['iso', 'conception', 'client', 'ingenierie', 'securite', 'national'];
export function trierExigences(es: Exigence[]): Exigence[] {
  const cle = (e: Exigence) => {
    const t = ORDRE.indexOf(e.origine.type);
    const p = e.origine.type === 'iso' ? e.origine.paragraphes[0].split('.').map((x) => x.padStart(3, '0')).join('.') : '';
    return `${t}-${p}`;
  };
  return [...es].sort((a, b) => cle(a).localeCompare(cle(b)));
}
