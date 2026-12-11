// Schéma Zod du projet et de la bibliothèque ; les types TypeScript en dérivent.
import { z } from 'zod';

// Messages de validation en français
z.config(z.locales.fr());

export const SCHEMA_VERSION = 2;

export const FacadeIdS = z.enum(['nord', 'sud', 'est', 'ouest']);
export const UsageS = z.enum(['reception', 'expedition', 'entreePersonnel', 'sortieDechets', 'maintenance']);
export const ZoneProdS = z.enum(['blanche', 'seche']);
export const RisqueS = z.enum(['eleve', 'modere', 'faible']);
export const ParticulariteS = z.enum([
  'confinement', 'depression', 'humidite', 'cure', 'incendie', 'vapeur', 'corrosif', 'eau', 'poussieres',
]);
/** Rôle d'un local généré par une ligne ; sert aussi d'affectation des machines. */
export const RoleLocalS = z.enum([
  'fabrication', 'cure', 'poudres', 'stockageVrac', 'condPrimaire', 'dangereux', 'condSecondaire', 'activite',
]);

const num = (min = 0) => z.number({ error: 'nombre attendu' }).finite().min(min);

export const MachineS = z.object({
  id: z.string().min(1),
  nom: z.string().min(1, 'nom de machine vide'),
  surface: num(0),
  quantite: z.number().int().min(1).default(1),
  hauteur: num(0),
  local: RoleLocalS,
});

export const LocalLigneS = z.object({ role: RoleLocalS, nom: z.string().min(1) });

export const LigneTypeS = z.object({
  id: z.string().min(1),
  nom: z.string().min(1),
  description: z.string().default(''),
  zone: ZoneProdS,
  risque: RisqueS,
  particularites: z.array(ParticulariteS),
  locaux: z.array(LocalLigneS),
  machines: z.array(MachineS),
});

export const ActiviteTypeS = z.object({
  id: z.string().min(1),
  nom: z.string().min(1),
  description: z.string().default(''),
  particularites: z.array(ParticulariteS),
  machines: z.array(MachineS),
});

export const BibliothequeS = z.object({
  schemaVersion: z.number().int(),
  lignes: z.array(LigneTypeS),
  activites: z.array(ActiviteTypeS),
});

/** Ligne ou activité dans un projet : copie de la bibliothèque, modifiable. */
export const LigneProjetS = LigneTypeS.extend({ typeId: z.string(), active: z.boolean() });
export const ActiviteProjetS = ActiviteTypeS.extend({ typeId: z.string(), active: z.boolean() });

export const FacadeS = z.object({ accessible: z.boolean(), usages: z.array(UsageS) });

export const DimensionnementS = z.object({
  coefMachines: num(1),
  minProduction: num(0),
  m2Palette: num(0),
  vestiaireParPersonne: num(0),
  vestiaireMin: num(0),
  sanitaireParCabinet: num(0),
  personnesParCabinet: num(1),
  bureauParPoste: num(0),
  pauseParPersonne: num(0),
  pauseMin: num(0),
  sasPersonnel: num(1),
  sasMatieres: num(1),
  base: z.object({
    quai: num(1), pesee: num(1), laboCQ: num(1), laverie: num(1), localTechnique: num(1),
    expedition: num(1), dechets: num(1), refuses: num(1), condSecondaire: num(1), dangereux: num(1),
    enAttente: num(1), echantillotheque: num(1), stockageVrac: num(1),
  }),
  reserveCirculation: z.number().min(0).max(0.6),
  largeurCircPersonnel: num(0.8),
  largeurCircMatieres: num(1),
  largeurMinLocal: num(1),
  ratioMax: num(1),
  ratioDegagement: num(1),
  pressionBlanche: z.number(),
  pressionPoudres: z.number(),
  hrPoudres: num(0),
});

export const SurchargeS = z.object({
  surface: z.number().positive().nullable().optional(),
  nom: z.string().optional(),
  supprime: z.boolean().optional(),
  justification: z.string().optional(),
});

export const LocalAjouteS = z.object({
  id: z.string().min(1),
  nom: z.string().min(1),
  bande: z.enum(['amont', 'interface', 'production', 'aval']),
  zone: z.enum(['blanche', 'seche', 'grise', 'interface']),
  surface: num(1),
});

const MagasinS = z.object({ palettes: num(0), surfaceImposee: z.number().positive().nullable() });

export const ProjetS = z.object({
  schemaVersion: z.number().int(),
  id: z.string().min(1),
  nom: z.string().min(1, 'le projet doit avoir un nom'),
  creeLe: z.string(),
  majLe: z.string(),
  fiche: z.object({
    cabinet: z.object({ nom: z.string(), logo: z.string(), couleur: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'couleur au format #RRGGBB') }),
    consultant: z.object({ nom: z.string(), fonction: z.string() }),
    client: z.object({ societe: z.string(), representant: z.string(), fonction: z.string() }),
    site: z.object({ adresse: z.string(), ville: z.string(), pays: z.string() }),
    dateVisite: z.string(),
    dateDemarrage: z.string(),
    description: z.string(),
    lotsTechniques: z.array(z.string()),
  }),
  reglementaire: z.object({
    preset: z.enum(['maroc', 'france', 'autre']),
    pays: z.string(),
    autorite: z.string(),
    demarche: z.string(),
    pieces: z.string(),
  }),
  batiment: z.object({
    longueur: num(3),
    largeur: num(3),
    hauteur: num(2),
    fauxPlafond: num(0),
    angleNord: z.number().min(-360).max(360),
    facades: z.object({ nord: FacadeS, sud: FacadeS, est: FacadeS, ouest: FacadeS }),
    facadeReception: FacadeIdS,
    facadeExpedition: FacadeIdS,
  }),
  personnel: z.object({
    effectif: num(1),
    hommes: num(0),
    femmes: num(0),
    equipes: num(1),
    equipeMax: num(1),
    postesAdmin: num(0),
  }),
  lignes: z.array(LigneProjetS),
  activites: z.array(ActiviteProjetS),
  stockage: z.object({ mp: MagasinS, ac: MagasinS, pf: MagasinS, quarantaine: MagasinS }),
  hypotheses: DimensionnementS,
  surcharges: z.record(z.string(), SurchargeS),
  locauxAjoutes: z.array(LocalAjouteS),
  /** Statut de chaque donnée : clé = chemin du champ. Absent = confirmé. */
  statuts: z.record(z.string(), z.enum(['confirme', 'hypothese'])),
});

export type FacadeId = z.infer<typeof FacadeIdS>;
export type Usage = z.infer<typeof UsageS>;
export type ZoneProd = z.infer<typeof ZoneProdS>;
export type Particularite = z.infer<typeof ParticulariteS>;
export type RoleLocal = z.infer<typeof RoleLocalS>;
export type Machine = z.infer<typeof MachineS>;
export type LigneType = z.infer<typeof LigneTypeS>;
export type ActiviteType = z.infer<typeof ActiviteTypeS>;
export type Bibliotheque = z.infer<typeof BibliothequeS>;
export type LigneProjet = z.infer<typeof LigneProjetS>;
export type ActiviteProjet = z.infer<typeof ActiviteProjetS>;
export type Dimensionnement = z.infer<typeof DimensionnementS>;
export type Surcharge = z.infer<typeof SurchargeS>;
export type LocalAjoute = z.infer<typeof LocalAjouteS>;
export type Projet = z.infer<typeof ProjetS>;

/** Messages d'erreur lisibles à partir d'une erreur Zod. */
export function messagesErreur(err: z.ZodError): string[] {
  return err.issues.slice(0, 12).map((i) => `• ${i.path.length ? i.path.join(' › ') : 'racine'} : ${i.message}`);
}
