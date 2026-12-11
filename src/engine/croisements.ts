// Détection des croisements entre flux incompatibles (règle 12) :
// même local traversé, même tronçon de circulation, ou intersection des
// polylignes ailleurs que dans un sas.
import { compat as compatDefaut, type Compat, type FluxType } from '../config/compatibilite';
import type { Couloir, Croisement, Local, Point, Rect, Trajet } from './types';

const EPS = 1e-7;
const eq = (a: Point, b: Point) => Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4;
const orient = (a: Point, b: Point, c: Point) => {
  const v = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return Math.abs(v) < EPS ? 0 : v > 0 ? 1 : -1;
};

/** Intersection propre de deux segments (non colinéaires, hors extrémités communes). */
export function intersection(a: Point, b: Point, c: Point, d: Point): Point | null {
  if (eq(a, c) || eq(a, d) || eq(b, c) || eq(b, d)) return null;
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
  if (o1 === 0 || o2 === 0 || o3 === 0 || o4 === 0) return null; // colinéaire ou contact : traité par les tronçons
  if (o1 === o2 || o3 === o4) return null;
  const den = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
  const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / den;
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
}

const dans = (p: Point, r: Rect, m = 0.01) => p.x > r.x - m && p.x < r.x + r.w + m && p.y > r.y - m && p.y < r.y + r.h + m;

/** Intervalle parcouru le long d'une circulation, pour chaque passage du trajet. */
function intervalles(t: Trajet, c: Couloir): [number, number][] {
  const horiz = c.w >= c.h;
  const s = (p: Point) => (horiz ? p.x : p.y);
  const out: [number, number][] = [];
  let cur: number[] = [];
  for (const p of t.points) {
    if (dans(p, c, 0.001)) cur.push(s(p));
    else if (cur.length) { out.push([Math.min(...cur), Math.max(...cur)]); cur = []; }
  }
  if (cur.length) out.push([Math.min(...cur), Math.max(...cur)]);
  return out;
}

export function detecterCroisements(
  trajets: Trajet[], locaux: Local[], couloirs: Couloir[],
  compat: (a: FluxType, b: FluxType) => Compat = compatDefaut,
): Croisement[] {
  const out: Croisement[] = [];
  const sas = locaux.filter((l) => l.type === 'sasPersonnel' || l.type === 'sasMatieres');
  const parId = new Map(locaux.map((l) => [l.id, l]));
  const vu = new Set<string>();
  const ajouter = (c: Croisement) => {
    const k = `${[c.a, c.b].sort().join('/')}/${c.nature}/${c.lieu}`;
    if (!vu.has(k)) { vu.add(k); out.push(c); }
  };
  for (let i = 0; i < trajets.length; i++)
    for (let j = i + 1; j < trajets.length; j++) {
      const A = trajets[i], B = trajets[j];
      const cp = compat(A.type, B.type);
      if (cp === 'compatible') continue;
      const base = { a: A.id, b: B.id, types: [A.type, B.type] as [FluxType, FluxType], compat: cp };
      // 1. même local traversé (intermédiaire pour au moins un des deux)
      const inter = (t: Trajet) => new Set(t.chemin.slice(1, -1));
      const iA = inter(A), iB = inter(B), tousA = new Set(A.chemin), tousB = new Set(B.chemin);
      for (const id of new Set([...A.chemin, ...B.chemin])) {
        const l = parId.get(id);
        if (!l || l.type === 'sasPersonnel' || l.type === 'sasMatieres') continue;
        if (tousA.has(id) && tousB.has(id) && (iA.has(id) || iB.has(id)))
          ajouter({ ...base, nature: 'local', lieu: l.nom, x: l.x + l.w / 2, y: l.y + l.h / 2 });
      }
      // 2. même tronçon de circulation
      for (const c of couloirs) {
        for (const [a0, a1] of intervalles(A, c))
          for (const [b0, b1] of intervalles(B, c)) {
            const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
            if (hi - lo > 0.3) {
              const m = (lo + hi) / 2;
              const horiz = c.w >= c.h;
              ajouter({ ...base, nature: 'troncon', lieu: c.nom, x: horiz ? m : c.x + c.w / 2, y: horiz ? c.y + c.h / 2 : m });
            }
          }
      }
      // 3. intersection des polylignes hors sas
      for (let s = 1; s < A.points.length; s++)
        for (let r = 1; r < B.points.length; r++) {
          const p = intersection(A.points[s - 1], A.points[s], B.points[r - 1], B.points[r]);
          if (!p || sas.some((x) => dans(p, x))) continue;
          const lieu = locaux.find((l) => dans(p, l))?.nom ?? couloirs.find((c) => dans(p, c))?.nom ?? 'plan';
          ajouter({ ...base, nature: 'intersection', lieu, x: p.x, y: p.y });
        }
    }
  return out;
}
