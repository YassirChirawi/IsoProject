// Projet de démonstration (aussi utilisé comme jeu de tests) et projet vierge.
import { DIMENSIONNEMENT_DEFAUT } from '../config/dimensionnement';
import { reglementaireDepuisPreset } from '../config/pays';
import { BIBLIOTHEQUE_DEFAUT } from '../library/defaut';
import {
  SCHEMA_VERSION, type ActiviteProjet, type ActiviteType, type Bibliotheque, type LigneProjet, type LigneType, type Projet,
} from '../schema/projet';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export const ligneDepuisType = (t: LigneType, active = true): LigneProjet => ({ ...clone(t), typeId: t.id, active });
export const activiteDepuisType = (t: ActiviteType, active = true): ActiviteProjet => ({ ...clone(t), typeId: t.id, active });

/** Clés de statut mises en « hypothèse à confirmer » par défaut. */
export const CLES_HYPOTHESES_DIMENSIONNEMENT = [
  'hypotheses.coefMachines', 'hypotheses.minProduction', 'hypotheses.m2Palette', 'hypotheses.vestiaires',
  'hypotheses.sanitaires', 'hypotheses.bureaux', 'hypotheses.pause', 'hypotheses.sas', 'hypotheses.base',
  'hypotheses.circulations', 'hypotheses.geometrie', 'hypotheses.pressions',
];

export function projetVierge(bib: Bibliotheque = BIBLIOTHEQUE_DEFAUT, id = 'p-vierge', maintenant = new Date().toISOString()): Projet {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    nom: 'Nouveau projet',
    creeLe: maintenant,
    majLe: maintenant,
    fiche: {
      cabinet: { nom: '', logo: '', couleur: '#C1272D' },
      consultant: { nom: '', fonction: '' },
      client: { societe: '', representant: '', fonction: '' },
      site: { adresse: '', ville: '', pays: '' },
      dateVisite: '',
      dateDemarrage: '',
      description: '',
      lotsTechniques: [],
    },
    reglementaire: reglementaireDepuisPreset('autre'),
    batiment: {
      longueur: 24,
      largeur: 12,
      hauteur: 6,
      fauxPlafond: 3,
      angleNord: 0,
      facades: {
        nord: { accessible: true, usages: ['entreePersonnel'] },
        sud: { accessible: true, usages: ['sortieDechets', 'maintenance'] },
        est: { accessible: true, usages: ['expedition'] },
        ouest: { accessible: true, usages: ['reception'] },
      },
      facadeReception: 'ouest',
      facadeExpedition: 'est',
    },
    personnel: { effectif: 4, hommes: 2, femmes: 2, equipes: 1, equipeMax: 4, postesAdmin: 1 },
    lignes: bib.lignes.map((l) => ligneDepuisType(l, false)),
    activites: bib.activites.map((a) => activiteDepuisType(a, false)),
    stockage: {
      mp: { palettes: 4, surfaceImposee: null },
      ac: { palettes: 4, surfaceImposee: null },
      pf: { palettes: 4, surfaceImposee: null },
      quarantaine: { palettes: 2, surfaceImposee: null },
    },
    hypotheses: clone(DIMENSIONNEMENT_DEFAUT),
    surcharges: {},
    locauxAjoutes: [],
    statuts: Object.fromEntries(
      ['batiment.dimensions', 'batiment.facades', 'personnel', 'stockage', 'lignes.machines', ...CLES_HYPOTHESES_DIMENSIONNEMENT].map((k) => [k, 'hypothese' as const]),
    ),
  };
}

export function projetDemo(bib: Bibliotheque = BIBLIOTHEQUE_DEFAUT, id = 'p-demo', maintenant = '2026-12-11T09:00:00.000Z'): Projet {
  const p = projetVierge(bib, id, maintenant);
  const actives = new Set(['emulsions', 'liquides', 'savonsFroid', 'savonsChaud', 'poudres']);
  return {
    ...p,
    nom: 'Laboratoire de fabrication de cosmétiques naturels',
    fiche: {
      cabinet: { nom: 'Noor Execution', logo: '', couleur: '#C1272D' },
      consultant: { nom: 'Aicha Berrada', fonction: 'Quality Assistance' },
      client: { societe: 'Unité de fabrication de cosmétiques naturels', representant: 'M. Amhaouch Mohammed', fonction: 'CEO' },
      site: { adresse: '', ville: 'Casablanca', pays: 'Maroc' },
      dateVisite: '2026-12-01',
      dateDemarrage: '2028-01-02',
      description:
        'Laboratoire de fabrication de produits cosmétiques naturels : crèmes, shampoings, gels douche, savons à froid et à chaud, boules effervescentes ; extraction d’huiles végétales et séchage de plantes sur site.',
      lotsTechniques: [
        'Panneaux sandwichs (cloisons et plafonds)',
        'Traitement d’air HVAC et CTA',
        'Boucle d’eau purifiée',
        'Déclaration d’établissement AMMPS',
      ],
    },
    reglementaire: reglementaireDepuisPreset('maroc'),
    batiment: {
      longueur: 29.7,
      largeur: 18,
      hauteur: 9,
      fauxPlafond: 3,
      angleNord: 0,
      facades: {
        nord: { accessible: true, usages: ['entreePersonnel'] },
        sud: { accessible: true, usages: ['sortieDechets', 'maintenance'] },
        est: { accessible: true, usages: ['expedition'] },
        ouest: { accessible: true, usages: ['reception'] },
      },
      facadeReception: 'ouest',
      facadeExpedition: 'est',
    },
    personnel: { effectif: 18, hommes: 9, femmes: 9, equipes: 1, equipeMax: 18, postesAdmin: 3 },
    lignes: bib.lignes.map((l) => ligneDepuisType(l, actives.has(l.id))),
    activites: bib.activites.map((a) => activiteDepuisType(a, a.id !== 'distillation')),
    stockage: {
      mp: { palettes: 14, surfaceImposee: null },
      ac: { palettes: 10, surfaceImposee: null },
      pf: { palettes: 14, surfaceImposee: null },
      quarantaine: { palettes: 6, surfaceImposee: null },
    },
    statuts: {
      ...p.statuts,
      'batiment.fauxPlafond': 'hypothese',
      'personnel.postesAdmin': 'hypothese',
      'personnel.repartition': 'hypothese',
      personnel: 'confirme',
    },
  };
}
