// Graphe des portes : deux locaux contigus sont reliés si une règle l'autorise.
import type { Acces, Couloir, Local, LocalType, Porte, PorteType, Rect } from './types';

export interface Noeud {
  id: string;
  rect: Rect;
  local?: Local;
  couloir?: Couloir;
}

export interface Segment { x1: number; y1: number; x2: number; y2: number }
export interface PorteGraphe extends Porte { seg: Segment }

const PROD: LocalType[] = ['fabrication', 'cure', 'poudres', 'stockageVrac', 'condPrimaire'];
export const estProduction = (l?: Local) => !!l && (PROD.includes(l.type) || (l.type === 'ajoute' && l.bande === 'production'));

const PAIRES: [LocalType, LocalType][] = [
  ['quai', 'quarantaine'], ['dangereux', 'magasinMP'], ['dangereux', 'magasinAC'], ['vestiaire', 'sanitaires'],
  ['activite', 'activite'], ['bureaux', 'pause'], ['echantillotheque', 'condSecondaire'], ['refuses', 'enAttente'],
  ['expedition', 'magasinPF'],
];
const SUR_CM: LocalType[] = ['quai', 'quarantaine', 'magasinMP', 'magasinAC', 'dangereux', 'activite', 'vestiaire', 'sanitaires', 'laboCQ', 'localTechnique'];
const SUR_CP: LocalType[] = ['sasPersonnel', 'sasMatieres', 'vestiaire', 'sanitaires'];
const SUR_CA: LocalType[] = ['condSecondaire', 'enAttente', 'magasinPF', 'dechets', 'pause', 'laverie', 'echantillotheque', 'refuses', 'expedition', 'bureaux'];
const PASSE_PLAT: LocalType[] = ['condPrimaire', 'cure', 'poudres', 'fabrication'];

export function porteAutorisee(a: Noeud, b: Noeud): PorteType | null {
  if (a.couloir && b.couloir) {
    const k = [a.couloir.kind, b.couloir.kind].sort().join('-');
    return ['cm-cm', 'cm-cp', 'cp-cp', 'ca-ca'].includes(k) ? 'ouverture' : null;
  }
  if (a.couloir || b.couloir) {
    const c = (a.couloir ?? b.couloir)!;
    const l = (a.local ?? b.local)!;
    if (c.kind === 'cm') return SUR_CM.includes(l.type) || (l.type === 'ajoute' && l.bande !== 'production' && l.bande !== 'aval') ? 'porte' : null;
    if (c.kind === 'cp') return SUR_CP.includes(l.type) ? 'porte' : null;
    if (SUR_CA.includes(l.type) || (l.type === 'ajoute' && l.bande === 'aval')) return 'porte';
    return PASSE_PLAT.includes(l.type) ? 'passePlat' : null;
  }
  const A = a.local!, B = b.local!;
  if (PAIRES.some(([x, y]) => (A.type === x && B.type === y) || (A.type === y && B.type === x))) return 'porte';
  const [pa, pb] = [estProduction(A), estProduction(B)];
  if (pa && pb) return A.zone === B.zone ? 'porte' : null;
  const autre = pa ? A : pb ? B : null;
  const prod = pa ? A : pb ? B : null;
  if (prod && autre) {
    const o = autre === A ? B : A;
    if ((o.type === 'sasPersonnel' || o.type === 'sasMatieres') && o.zoneDesservie === prod.zone) return 'porte';
    if (o.type === 'pesee' || o.type === 'laverie') return 'porte';
    return null;
  }
  const types = [A.type, B.type];
  if (types.includes('pesee') && types.includes('sasMatieres')) return 'porte';
  return null;
}

const TOL = 0.02, MIN_MUR = 0.8;

/** Segment de mur commun entre deux rectangles (ou null). */
export function murCommun(a: Rect, b: Rect): Segment | null {
  const vert = (x: number) => {
    const y1 = Math.max(a.y, b.y), y2 = Math.min(a.y + a.h, b.y + b.h);
    return y2 - y1 >= MIN_MUR ? { x1: x, y1, x2: x, y2 } : null;
  };
  const horiz = (y: number) => {
    const x1 = Math.max(a.x, b.x), x2 = Math.min(a.x + a.w, b.x + b.w);
    return x2 - x1 >= MIN_MUR ? { x1, y1: y, x2, y2: y } : null;
  };
  if (Math.abs(a.x + a.w - b.x) < TOL) return vert(b.x);
  if (Math.abs(b.x + b.w - a.x) < TOL) return vert(a.x);
  if (Math.abs(a.y + a.h - b.y) < TOL) return horiz(b.y);
  if (Math.abs(b.y + b.h - a.y) < TOL) return horiz(a.y);
  return null;
}

export const EXT = (usage: string) => `ext:${usage}`;

export function construirePortes(locaux: Local[], couloirs: Couloir[], acces: Acces[]): { noeuds: Noeud[]; portes: PorteGraphe[] } {
  const noeuds: Noeud[] = [
    ...locaux.map((l) => ({ id: l.id, rect: l as Rect, local: l })),
    ...couloirs.map((c) => ({ id: c.id, rect: c as Rect, couloir: c })),
  ];
  const portes: PorteGraphe[] = [];
  for (let i = 0; i < noeuds.length; i++)
    for (let j = i + 1; j < noeuds.length; j++) {
      const a = noeuds[i], b = noeuds[j];
      const seg = murCommun(a.rect, b.rect);
      if (!seg) continue;
      const t = porteAutorisee(a, b);
      if (!t) continue;
      portes.push({ id: `${a.id}|${b.id}`, a: a.id, b: b.id, x: (seg.x1 + seg.x2) / 2, y: (seg.y1 + seg.y2) / 2, mur: seg.x1 === seg.x2 ? 'v' : 'h', type: t, seg });
    }
  const vus = new Set<string>();
  for (const ac of acces) {
    const id = EXT(ac.usage);
    if (vus.has(id)) continue;
    vus.add(id);
    const mur = ac.facade === 'nord' || ac.facade === 'sud' ? 'h' : 'v';
    portes.push({ id: `${ac.noeud}|${id}`, a: ac.noeud, b: id, x: ac.x, y: ac.y, mur, type: 'exterieure', usage: ac.usage, facade: ac.facade, seg: { x1: ac.x, y1: ac.y, x2: ac.x, y2: ac.y } });
  }
  return { noeuds, portes };
}
