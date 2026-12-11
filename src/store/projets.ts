// Gestion des projets et de la bibliothèque : persistance localStorage avec
// numéro de version du schéma, migration, import / export JSON validé.
import { BIBLIOTHEQUE_DEFAUT } from '../library/defaut';
import { projetDemo } from '../demo/demo';
import { BibliothequeS, messagesErreur, ProjetS, SCHEMA_VERSION, type Bibliotheque, type Projet } from '../schema/projet';

const CLE = 'iso22716:donnees';
const LIMITE_OCTETS = 5 * 1024 * 1024; // ordre de grandeur courant du localStorage
export const SEUIL_ALERTE = 0.8;

export interface Donnees {
  schemaVersion: number;
  projets: Projet[];
  bibliotheque: Bibliotheque;
  courant: string | null;
}

export type Resultat<T> = { ok: true; valeur: T } | { ok: false; erreurs: string[] };

/** Migration d'un projet brut vers la version courante du schéma. */
export function migrerProjet(brut: unknown): unknown {
  if (!brut || typeof brut !== 'object') return brut;
  const p = { ...(brut as Record<string, unknown>) };
  const v = typeof p.schemaVersion === 'number' ? p.schemaVersion : 0;
  if (v < 1) {
    // v0 → v1 : statuts, surcharges et locaux ajoutés introduits en v1
    p.statuts ??= {};
    p.surcharges ??= {};
    p.locauxAjoutes ??= [];
    p.schemaVersion = 1;
  }
  if ((p.schemaVersion as number) < 2) {
    // v1 → v2 : quantité par machine
    const avecQte = (xs: unknown) => (Array.isArray(xs) ? xs.map((l) => ({ ...l, machines: (l.machines ?? []).map((m: Record<string, unknown>) => ({ quantite: 1, ...m })) })) : xs);
    p.lignes = avecQte(p.lignes);
    p.activites = avecQte(p.activites);
    // titre et interlocutrice du projet de démonstration
    if (p.nom === 'Démonstration – Laboratoire cosmétique naturel') p.nom = 'Laboratoire de fabrication de cosmétiques naturels';
    const f = p.fiche as { consultant?: { nom?: string; fonction?: string } } | undefined;
    if (f?.consultant?.nom === 'Aicha Berrada' && f.consultant.fonction === 'Assurance Qualité') f.consultant = { ...f.consultant, fonction: 'Quality Assistance' };
    p.schemaVersion = 2;
  }
  return p;
}

export function validerProjet(brut: unknown): Resultat<Projet> {
  const r = ProjetS.safeParse(migrerProjet(brut));
  if (r.success) return { ok: true, valeur: r.data };
  return { ok: false, erreurs: ['Le fichier ne correspond pas au format de projet attendu :', ...messagesErreur(r.error)] };
}

export function importerProjetJSON(texte: string): Resultat<Projet> {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch (e) {
    return { ok: false, erreurs: [`Le fichier n’est pas un JSON valide (${(e as Error).message}).`] };
  }
  if (brut && typeof brut === 'object' && 'projet' in brut) brut = (brut as { projet: unknown }).projet;
  return validerProjet(brut);
}

export function exporterProjetJSON(p: Projet): string {
  return JSON.stringify({ format: 'iso22716-projet', schemaVersion: SCHEMA_VERSION, projet: p }, null, 2);
}

export function importerBibliothequeJSON(texte: string): Resultat<Bibliotheque> {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch (e) {
    return { ok: false, erreurs: [`Le fichier n’est pas un JSON valide (${(e as Error).message}).`] };
  }
  const r = BibliothequeS.safeParse(brut);
  return r.success ? { ok: true, valeur: r.data } : { ok: false, erreurs: ['Bibliothèque invalide :', ...messagesErreur(r.error)] };
}

export const exporterBibliothequeJSON = (b: Bibliotheque) => JSON.stringify(b, null, 2);

// ---------------------------------------------------------------------------
// Persistance
// ---------------------------------------------------------------------------
export function donneesInitiales(): Donnees {
  const demo = projetDemo(BIBLIOTHEQUE_DEFAUT);
  return { schemaVersion: SCHEMA_VERSION, projets: [demo], bibliotheque: structuredClone(BIBLIOTHEQUE_DEFAUT), courant: demo.id };
}

export function charger(stockage: Storage | undefined = globalThis.localStorage): { donnees: Donnees; avertissements: string[] } {
  const avertissements: string[] = [];
  const brut = stockage?.getItem(CLE);
  if (!brut) return { donnees: donneesInitiales(), avertissements };
  try {
    const d = JSON.parse(brut) as Partial<Donnees>;
    const projets: Projet[] = [];
    for (const p of d.projets ?? []) {
      const r = validerProjet(p);
      if (r.ok) projets.push(r.valeur);
      else avertissements.push(`Un projet enregistré n’a pas pu être relu et a été ignoré.`);
    }
    const b = BibliothequeS.safeParse(d.bibliotheque);
    if (!b.success) avertissements.push('La bibliothèque enregistrée est invalide : bibliothèque par défaut rechargée.');
    return {
      donnees: {
        schemaVersion: SCHEMA_VERSION,
        projets,
        bibliotheque: b.success ? b.data : structuredClone(BIBLIOTHEQUE_DEFAUT),
        courant: d.courant && projets.some((p) => p.id === d.courant) ? d.courant : projets[0]?.id ?? null,
      },
      avertissements,
    };
  } catch {
    return { donnees: donneesInitiales(), avertissements: ['Les données enregistrées étaient illisibles : projet de démonstration rechargé.'] };
  }
}

export interface EtatStockage { octets: number; ratio: number; erreur?: string }

export function sauver(d: Donnees, stockage: Storage | undefined = globalThis.localStorage): EtatStockage {
  const texte = JSON.stringify(d);
  const octets = texte.length * 2; // UTF-16
  try {
    stockage?.setItem(CLE, texte);
    return { octets, ratio: octets / LIMITE_OCTETS };
  } catch {
    return { octets, ratio: octets / LIMITE_OCTETS, erreur: 'Stockage du navigateur plein : exportez vos projets en JSON et supprimez-en.' };
  }
}

export function nouvelId(prefixe = 'p'): string {
  return `${prefixe}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Copie d'un projet sous un nouvel identifiant. */
export function dupliquer(p: Projet, nom?: string): Projet {
  const maintenant = new Date().toISOString();
  return { ...structuredClone(p), id: nouvelId(), nom: nom ?? `${p.nom} (copie)`, creeLe: maintenant, majLe: maintenant };
}
