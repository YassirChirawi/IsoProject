// Types du moteur (indépendants de React et de Three.js).
import type { Compat, FluxType } from '../config/compatibilite';
import type { Origine } from '../config/origines';
import type { FacadeId, Machine, Particularite, Projet, Usage } from '../schema/projet';

export type Zone = 'blanche' | 'seche' | 'grise' | 'interface';
export type Bande = 'amont' | 'interface' | 'production' | 'aval';
export const BANDES: Bande[] = ['amont', 'interface', 'production', 'aval'];

export type LocalType =
  | 'quai' | 'quarantaine' | 'magasinMP' | 'magasinAC' | 'dangereux' | 'activite'
  | 'vestiaire' | 'sanitaires' | 'sasPersonnel' | 'sasMatieres' | 'pesee' | 'laboCQ' | 'laverie' | 'localTechnique'
  | 'fabrication' | 'cure' | 'poudres' | 'stockageVrac' | 'condPrimaire'
  | 'condSecondaire' | 'enAttente' | 'refuses' | 'echantillotheque' | 'magasinPF' | 'expedition' | 'dechets'
  | 'bureaux' | 'pause' | 'ajoute';

export type Pression = 'surpression' | 'intermediaire' | 'neutre' | 'depression';

export interface LocalDef {
  id: string;
  nom: string;
  type: LocalType;
  zone: Zone;
  bande: Bande;
  requis: number;
  formule: string;
  impose: boolean;
  pression: Pression;
  equipements: string[];
  machines: Machine[];
  particularites: Particularite[];
  /** Zone de production desservie (sas). */
  zoneDesservie?: 'blanche' | 'seche';
}

export interface Rect { x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }

export interface Local extends LocalDef, Rect {
  alloue: number;
  avertissements: string[];
}

export type CouloirKind = 'cm' | 'cp' | 'ca';
export interface Couloir extends Rect {
  id: string;
  nom: string;
  kind: CouloirKind;
  alloue: number;
}

export type PorteType = 'porte' | 'passePlat' | 'ouverture' | 'exterieure';
export interface Porte {
  id: string;
  a: string;
  b: string; // id d'un local, d'un couloir ou 'exterieur'
  x: number;
  y: number;
  /** Orientation du mur : 'h' = mur horizontal (y constant). */
  mur: 'h' | 'v';
  type: PorteType;
  usage?: Usage;
  facade?: FacadeId;
}

export interface Acces {
  usage: Usage;
  libelle: string;
  noeud: string;
  facade: FacadeId;
  x: number;
  y: number;
}

export interface Trajet {
  id: string;
  type: FluxType;
  libelle: string;
  chemin: string[];
  points: Point[];
  complet: boolean;
}

export interface Croisement {
  a: string;
  b: string;
  types: [FluxType, FluxType];
  nature: 'local' | 'troncon' | 'intersection';
  lieu: string;
  x: number;
  y: number;
  compat: Exclude<Compat, 'compatible'>;
}

export interface Alerte {
  code: 'facade' | 'geometrie' | 'dimension' | 'programme';
  message: string;
  localId?: string;
}

export interface Plan {
  projet: Projet;
  mode: 'lineaire' | 'U' | 'vide';
  L: number;
  W: number;
  surface: number;
  locaux: Local[];
  couloirs: Couloir[];
  portes: Porte[];
  acces: Acces[];
  trajets: Trajet[];
  croisements: Croisement[];
  partagesTemporels: Croisement[];
  totalRequis: number;
  reserveRequise: number;
  disponible: number;
  circulationAllouee: number;
  deficit: number;
  depassement: boolean;
  alertes: Alerte[];
  supprimes: { id: string; nom: string; type: LocalType; justification: string }[];
  faisabilite: import('./faisabilite').Faisabilite;
}

export type Statut = 'conforme' | 'aCorriger' | 'aVerifier' | 'nonApplicable';

export interface PointControle {
  num: number;
  titre: string;
  origine: Origine;
  statut: Statut;
  detail: string;
  causes: string[];
}
