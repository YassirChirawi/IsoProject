// Faisabilité : contraintes dures et leviers. Un plan qui viole une contrainte
// dure n'est jamais présenté comme s'il tenait.
import { CONCEPTION, iso, type Origine } from '../config/origines';
import type { Projet } from '../schema/projet';
import { genererProgramme } from './programme';
import type { LocalType, Plan } from './types';

export interface Contrainte {
  code: 'surface' | 'dimensions' | 'local' | 'flux';
  libelle: string;
  detail: string;
  origine: Origine;
}

export interface Faisabilite {
  possible: boolean;
  contraintes: Contrainte[];
  leviers: string[];
  surfaceMinimale: number;
}

const fr = (v: number, d = 1) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Locaux obligatoires : ils ne disparaissent jamais et ne passent jamais sous leur surface minimale. */
export const OBLIGATOIRES: Partial<Record<LocalType, { origine: Origine; pourquoi: string }>> = {
  sasPersonnel: { origine: CONCEPTION, pourquoi: 'sas d’accès à la zone, moyen retenu pour définir les flux (§ 4.4)' },
  sasMatieres: { origine: CONCEPTION, pourquoi: 'sas d’entrée des matières, moyen retenu pour définir les flux (§ 4.4)' },
  quarantaine: { origine: iso('6.6.6'), pourquoi: 'emplacement distinct des matières en quarantaine' },
  pesee: { origine: iso('2.20', '7.2.4.1'), pourquoi: 'la pesée fait partie de la fabrication' },
  laverie: { origine: iso('4.2'), pourquoi: 'zone de lavage séparée' },
  refuses: { origine: iso('6.6.6', '8.5', '14.3.4'), pourquoi: 'refusés, retours et rappels à part' },
  echantillotheque: { origine: iso('9.8'), pourquoi: 'échantillons conservés dans une zone désignée' },
};

/** Garde de dimensions minimales du bâtiment (repère local de la marche en avant). */
export function dimensionsMinimales(p: Projet): { court: number; long: number } {
  const h = p.hypotheses;
  const circulations = 2 * h.largeurCircMatieres + h.largeurCircPersonnel;
  return { court: 3 * h.largeurMinLocal, long: circulations + 4 * h.largeurMinLocal };
}

export function evaluerFaisabilite(plan: Omit<Plan, 'faisabilite'>): Faisabilite {
  const p = plan.projet;
  const H = p.hypotheses;
  const contraintes: Contrainte[] = [];
  const surfaceMinimale = plan.totalRequis / Math.max(0.01, 1 - H.reserveCirculation);

  // 1. Surface totale
  if (plan.depassement) {
    contraintes.push({
      code: 'surface', origine: iso('4.3'),
      libelle: 'Surface insuffisante pour la réception, le stockage et la production',
      detail: `Déficit de ${fr(plan.deficit)} m² : ${fr(plan.totalRequis)} m² de locaux requis pour ${fr(plan.disponible)} m² disponibles (${fr(plan.surface)} m² moins ${fr(H.reserveCirculation * 100, 0)} % de circulation).`,
    });
  }
  // 2. Dimensions minimales du bâtiment
  const dm = dimensionsMinimales(p);
  const [court, long] = [Math.min(plan.L, plan.W), Math.max(plan.L, plan.W)];
  if (court < dm.court - 1e-6 || long < dm.long - 1e-6) {
    contraintes.push({
      code: 'dimensions', origine: iso('4.3'),
      libelle: 'Bâtiment trop étroit pour une marche en avant avec circulations distinctes',
      detail: `Dimensions ${fr(plan.L, 2)} × ${fr(plan.W, 2)} m ; minimum ${fr(dm.court, 1)} m de largeur et ${fr(dm.long, 1)} m de longueur (3 circulations + 4 rangées de locaux de ${fr(H.largeurMinLocal)} m).`,
    });
  }
  // 3. Locaux sous leur surface requise (seulement si la surface totale suffit)
  let manqueGeo = 0;
  if (!contraintes.length) {
    const sous = plan.locaux.filter((l) => l.alloue < l.requis * 0.99);
    manqueGeo = sous.reduce((s, l) => s + l.requis - l.alloue, 0);
    if (sous.length > 3) {
      contraintes.push({
        code: 'surface', origine: iso('4.3'),
        libelle: 'Surface insuffisante une fois les circulations tracées',
        detail: `Les circulations nécessaires à la marche en avant ${plan.mode === 'U' ? 'en U ' : ''}occupent ${fr(plan.circulationAllouee)} m² (${fr((plan.circulationAllouee / plan.surface) * 100, 0)} % du bâtiment) : il manque environ ${fr(manqueGeo)} m² pour les locaux ; ${sous.length} locaux resteraient sous leur surface requise.`,
      });
    }
    for (const l of sous) {
      const o = OBLIGATOIRES[l.type];
      if (sous.length > 3 && !o) continue;
      contraintes.push({
        code: 'local', origine: o?.origine ?? iso('4.3'),
        libelle: `${l.nom} sous sa surface minimale`,
        detail: `${fr(l.alloue)} m² possibles pour ${fr(l.requis)} m² requis${o ? ` — ${o.pourquoi}` : ''}.`,
      });
    }
    const nonTraces = plan.trajets.filter((t) => !t.complet);
    if (nonTraces.length) {
      contraintes.push({
        code: 'flux', origine: iso('4.4'),
        libelle: 'Flux impossibles à tracer dans la géométrie disponible',
        detail: nonTraces.map((t) => t.libelle).join(' ; '),
      });
    }
  }

  // Leviers
  const leviers: string[] = [];
  if (contraintes.length) {
    const manque = Math.max(0, surfaceMinimale - plan.surface);
    if (manque > 0) {
      leviers.push(`Augmenter la surface du bâtiment à au moins ${fr(surfaceMinimale, 0)} m² (+${fr(manque, 0)} m²), par exemple ${fr(plan.L, 1)} × ${fr(surfaceMinimale / plan.L, 1)} m.`);
    }
    if (manqueGeo > 0) {
      const s2 = plan.surface + manqueGeo * 1.15;
      leviers.push(`Augmenter la surface du bâtiment d’environ ${fr(manqueGeo * 1.15, 0)} m² (vers ${fr(s2, 0)} m²).`);
      if (plan.mode === 'U') leviers.push('Placer réception et expédition sur des façades opposées : la marche en avant linéaire demande moins de circulations que le plan en U.');
    }
    if (court < dm.court || long < dm.long) leviers.push(`Retenir un bâtiment d’au moins ${fr(dm.court, 1)} × ${fr(dm.long, 1)} m.`);
    if (plan.deficit > 0) {
      const sans = (patch: (q: Projet) => Projet) => {
        const t = genererProgramme(patch(structuredClone(p))).locaux.reduce((s, l) => s + l.requis, 0);
        return plan.totalRequis - t;
      };
      const candidats = [
        ...p.lignes.filter((l) => l.active).map((l) => ({ nom: `la ligne « ${l.nom} »`, gain: sans((q) => ({ ...q, lignes: q.lignes.map((x) => (x.id === l.id ? { ...x, active: false } : x)) })) })),
        ...p.activites.filter((a) => a.active).map((a) => ({ nom: `l’activité « ${a.nom} »`, gain: sans((q) => ({ ...q, activites: q.activites.map((x) => (x.id === a.id ? { ...x, active: false } : x)) })) })),
      ].filter((c) => c.gain > 0.5).sort((a, b) => b.gain - a.gain);
      for (const c of candidats.slice(0, 4))
        leviers.push(`Désactiver ${c.nom} : libère ${fr(c.gain)} m²${c.gain >= plan.deficit ? ' (suffit à lui seul)' : ''}.`);
      const emprise = plan.locaux.filter((l) => l.machines.length).reduce((s, l) => s + l.machines.reduce((t, m) => t + m.surface * (m.quantite ?? 1), 0), 0);
      if (emprise > 0) leviers.push(`Réduire l’emprise des machines : ${fr(plan.deficit / H.coefMachines)} m² d’emprise en moins (sur ${fr(emprise)} m²) compenseraient le déficit, si les minima des locaux le permettent.`);
      const palettes = (['mp', 'ac', 'pf', 'quarantaine'] as const).reduce((s, k) => s + (p.stockage[k].surfaceImposee ? 0 : p.stockage[k].palettes), 0);
      if (palettes > 0) leviers.push(`Réduire les stocks : ${Math.ceil(plan.deficit / H.m2Palette)} emplacements palettes en moins (sur ${palettes}) ou externaliser une partie du stockage.`);
    }
  }
  return { possible: contraintes.length === 0, contraintes, leviers, surfaceMinimale };
}
