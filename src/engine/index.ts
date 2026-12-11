// Point d'entrée du moteur : projet → plan complet. Pur et déterministe.
import { compat, MATRICE } from '../config/compatibilite';
import type { Projet } from '../schema/projet';
import { agencer, type VarianteU } from './agencement';
import { checklist } from './checklist';
import { detecterCroisements } from './croisements';
import { construireTrajets, graphe } from './flux';
import { construirePortes } from './portes';
import { evaluerFaisabilite } from './faisabilite';
import { genererProgramme } from './programme';
import type { Plan } from './types';

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Forme canonique des entrées : l'ordre des listes saisies (lignes ajoutées,
 * retirées puis rajoutées, machines…) ne doit jamais changer le plan. Le moteur
 * n'utilise aucun tirage aléatoire : aucune graine n'est nécessaire.
 */
export function canoniser(p: Projet): Projet {
  const machines = <T extends { machines: { id: string }[] }>(x: T): T => ({ ...x, machines: [...x.machines].sort((a, b) => cmp(a.id, b.id)) });
  return {
    ...p,
    lignes: [...p.lignes].map(machines).sort((a, b) => cmp(a.zone, b.zone) || cmp(a.typeId, b.typeId) || cmp(a.id, b.id)),
    activites: [...p.activites].map(machines).sort((a, b) => cmp(a.typeId, b.typeId) || cmp(a.id, b.id)),
    locauxAjoutes: [...p.locauxAjoutes].sort((a, b) => cmp(a.id, b.id)),
  };
}

export function genererPlan(entree: Projet): Plan {
  const projet = canoniser(entree);
  const L = projet.batiment.longueur, W = projet.batiment.largeur, surface = L * W;
  const prog = genererProgramme(projet);
  const reserveRequise = projet.hypotheses.reserveCirculation * surface;
  const totalRequis = prog.locaux.reduce((s, l) => s + l.requis, 0);
  const disponible = surface - reserveRequise;
  const deficit = Math.max(0, totalRequis - disponible);
  const base = {
    projet, L, W, surface, totalRequis, reserveRequise, disponible, deficit,
    depassement: deficit > 0.01, supprimes: prog.supprimes,
  };
  if (!prog.locaux.length) {
    return { ...base, mode: 'vide', locaux: [], couloirs: [], portes: [], acces: [], trajets: [], croisements: [], partagesTemporels: [], circulationAllouee: 0, alertes: [{ code: 'programme', message: 'Aucune ligne de production active.' }], faisabilite: { possible: true, contraintes: [], leviers: [], surfaceMinimale: 0 } };
  }
  const construire = (variante: VarianteU): Plan => {
    const geo = agencer(projet, prog.locaux, prog.zonesActives, variante);
    const { noeuds, portes } = construirePortes(geo.locaux, geo.couloirs, geo.acces);
    const g = graphe(noeuds, portes);
    const trajets = construireTrajets(g, geo.locaux, prog.zonesActives);
    const tous = detecterCroisements(trajets, geo.locaux, geo.couloirs, (a, b) => compat(a, b, MATRICE));
    const pl = {
      ...base,
      mode: geo.mode,
      locaux: geo.locaux,
      couloirs: geo.couloirs,
      portes: portes.map(({ seg: _seg, ...p }) => p),
      acces: geo.acces,
      trajets,
      croisements: tous.filter((c) => c.compat === 'incompatible'),
      partagesTemporels: tous.filter((c) => c.compat === 'temporel'),
      circulationAllouee: geo.couloirs.reduce((s, c) => s + c.alloue, 0),
      alertes: geo.alertes,
    };
    return { ...pl, faisabilite: evaluerFaisabilite(pl) };
  };
  const p1 = construire('rangee');
  if (p1.mode !== 'U') return p1;
  // Plan en U : deux variantes géométriques ; on garde celle qui satisfait le
  // plus de points de la check-list, puis celle qui a le moins d'avertissements.
  const p2 = construire('laterale');
  const note = (pl: Plan) => {
    const cl = checklist(pl);
    return cl.reduce((t, x) => t + (x.statut === 'aCorriger' ? (x.origine.type === 'iso' ? -10000 : -1000) : 0), 0) - pl.locaux.reduce((s, l) => s + l.avertissements.length, 0);
  };
  return note(p2) > note(p1) ? p2 : p1;
}

export { checklist };
export type { Plan } from './types';
