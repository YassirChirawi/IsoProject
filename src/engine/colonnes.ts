// Découpage en tranches d'une « colonne » dans un repère canonique :
//   x ∈ [0, w] : 0 = côté éloigné (façade ou fond), w = côté accès (circulation)
//   y ∈ [0, H] : sens d'empilement
// Une colonne est une suite de blocs : un rang (1 à 3 locaux côte à côte),
// ou un bloc fendu (pile ouest + pile est de même hauteur, contiguës).
// Les surfaces requises sont toujours servies en priorité ; les cibles de forme
// (largeur minimale, élancement maximal) utilisent la marge restante.
import type { LocalDef, Rect } from './types';

export type Bloc =
  | { kind: 'rang'; cells: LocalDef[] }
  | { kind: 'fendu'; ouest: LocalDef[]; est: LocalDef[] };

export interface Formes {
  largeurMin: number;
  ratioMax: number;
  sasMin: number;
}

const estSas = (d: LocalDef) => d.type === 'sasPersonnel' || d.type === 'sasMatieres';
const minProf = (d: LocalDef, largeur: number, f: Formes) =>
  Math.max(estSas(d) ? f.sasMin : f.largeurMin, largeur / f.ratioMax);

/**
 * Répartit `total` entre des éléments ayant une valeur requise et une valeur
 * confortable : on sert d'abord le requis, puis le confort, puis on étire.
 */
export function repartir(req: number[], comf: number[], total: number): number[] {
  const sR = req.reduce((a, b) => a + b, 0);
  if (sR <= 0) return req.map(() => total / Math.max(1, req.length));
  if (sR >= total) return req.map((r) => (r * total) / sR);
  const sC = comf.reduce((a, b) => a + b, 0);
  const t = sC > sR ? Math.min(1, (total - sR) / (sC - sR)) : 1;
  const d = req.map((r, i) => r + t * (comf[i] - r));
  const s = d.reduce((a, b) => a + b, 0);
  return d.map((v) => (v * total) / s);
}

const aire = (ls: LocalDef[]) => ls.reduce((s, d) => s + Math.max(0.01, d.requis), 0);

/** Profondeurs requise et confortable d'un bloc pour une largeur donnée. */
export function profondeurs(b: Bloc, w: number, f: Formes): { req: number; comf: number } {
  if (b.kind === 'rang' || b.ouest.length === 0 || b.est.length === 0) {
    const cells = b.kind === 'rang' ? b.cells : [...b.ouest, ...b.est];
    if (b.kind === 'fendu') {
      // une seule pile : rangs successifs
      return cells.reduce((acc, c) => {
        const p = profondeurs({ kind: 'rang', cells: [c] }, w, f);
        return { req: acc.req + p.req, comf: acc.comf + p.comf };
      }, { req: 0, comf: 0 });
    }
    const a = aire(cells);
    const req = a / w;
    let comf = Math.max(req, ...cells.map((c) => minProf(c, (c.requis / a) * w, f)));
    // cellules trop étroites : profondeur qui permet de leur donner la largeur minimale
    const petites = cells.filter((c) => (c.requis / a) * w < f.largeurMin);
    if (petites.length && petites.length < cells.length) {
      const reste = w - petites.length * Math.min(f.largeurMin, w / cells.length);
      const aGrandes = cells.filter((c) => !petites.includes(c)).reduce((t, c) => t + c.requis, 0);
      if (reste > 0) comf = Math.max(comf, aGrandes / reste);
    }
    return { req, comf };
  }
  const aO = aire(b.ouest), aE = aire(b.est);
  const wO = (w * aO) / (aO + aE), wE = w - wO;
  const req = (aO + aE) / w;
  const pile = (ls: LocalDef[], wp: number) => ls.reduce((s, c) => s + Math.max(c.requis / wp, minProf(c, wp, f)), 0);
  return { req, comf: Math.max(req, pile(b.ouest, wO), pile(b.est, wE)) };
}

export interface Cellule { def: LocalDef; rect: Rect }

/** Place un bloc dans le rectangle canonique [0,w] × [y0, y0+h]. */
export function placerBloc(b: Bloc, w: number, y0: number, h: number, f: Formes): Cellule[] {
  const out: Cellule[] = [];
  if (b.kind === 'fendu' && (b.ouest.length === 0 || b.est.length === 0)) {
    const cells = [...b.ouest, ...b.est];
    const prof = cells.map((c) => profondeurs({ kind: 'rang', cells: [c] }, w, f));
    const hs = repartir(prof.map((p) => p.req), prof.map((p) => p.comf), h);
    let y = y0;
    cells.forEach((c, i) => { out.push({ def: c, rect: { x: 0, y, w, h: hs[i] } }); y += hs[i]; });
    return out;
  }
  if (b.kind === 'rang') {
    const a = aire(b.cells);
    // largeurs proportionnelles, puis élargissement des petites cellules tant que
    // les grandes gardent leur surface requise à cette profondeur
    const prop = b.cells.map((c) => (Math.max(0.01, c.requis) / a) * w);
    const cible = Math.min(f.largeurMin, w / b.cells.length);
    const petites = prop.map((x) => x < cible);
    const manque = prop.reduce((t, x, i) => t + (petites[i] ? cible - x : 0), 0);
    const aGrandes = b.cells.reduce((t, c, i) => t + (petites[i] ? 0 : c.requis), 0);
    const largeurGrandesMin = h > 0 ? aGrandes / h : Infinity;
    const largeurGrandes = prop.reduce((t, x, i) => t + (petites[i] ? 0 : x), 0);
    const marge = Math.max(0, largeurGrandes - largeurGrandesMin);
    const k = manque > 0 ? Math.min(1, marge / manque) : 0;
    const largeurs = prop.map((x, i) => (petites[i] ? x + k * (cible - x) : x));
    const dGrandes = largeurs.reduce((t, x, i) => t + (petites[i] ? x - prop[i] : 0), 0);
    const largeurs2 = largeurs.map((x, i) => (petites[i] || largeurGrandes <= 0 ? x : x - (dGrandes * prop[i]) / largeurGrandes));
    let x = 0;
    b.cells.forEach((c, i) => {
      out.push({ def: c, rect: { x, y: y0, w: largeurs2[i], h } });
      x += largeurs2[i];
    });
    return out;
  }
  const aO = aire(b.ouest), aE = aire(b.est);
  const wO = (w * aO) / (aO + aE), wE = w - wO;
  const pile = (ls: LocalDef[], x: number, wp: number) => {
    const req = ls.map((c) => Math.max(0.01, c.requis) / wp);
    const comf = ls.map((c, i) => Math.max(req[i], minProf(c, wp, f)));
    const hs = repartir(req, comf, h);
    let y = y0;
    ls.forEach((c, i) => { out.push({ def: c, rect: { x, y, w: wp, h: hs[i] } }); y += hs[i]; });
  };
  pile(b.ouest, 0, wO);
  pile(b.est, wO, wE);
  return out;
}

/** Place une suite de blocs dans une colonne canonique de largeur w et longueur H. */
export function placerColonne(blocs: Bloc[], w: number, H: number, f: Formes): Cellule[] {
  const bs = blocs.filter((b) => (b.kind === 'rang' ? b.cells.length : b.ouest.length + b.est.length) > 0);
  if (!bs.length || w <= 0 || H <= 0) return [];
  const prof = bs.map((b) => profondeurs(b, w, f));
  const hs = repartir(prof.map((p) => p.req), prof.map((p) => p.comf), H);
  const out: Cellule[] = [];
  let y = 0;
  bs.forEach((b, i) => { out.push(...placerBloc(b, w, y, hs[i], f)); y += hs[i]; });
  return out;
}

/** Hauteur cumulée des blocs (utile pour aligner deux colonnes). */
export function bornesBlocs(blocs: Bloc[], w: number, H: number, f: Formes): { y0: number; y1: number }[] {
  const bs = blocs.filter((b) => (b.kind === 'rang' ? b.cells.length : b.ouest.length + b.est.length) > 0);
  const prof = bs.map((b) => profondeurs(b, w, f));
  const hs = repartir(prof.map((p) => p.req), prof.map((p) => p.comf), H);
  let y = 0;
  return hs.map((h) => { const r = { y0: y, y1: y + h }; y += h; return r; });
}

export const aireBlocs = (blocs: Bloc[]) =>
  blocs.reduce((s, b) => s + (b.kind === 'rang' ? aire(b.cells) : aire(b.ouest) + aire(b.est)), 0);
