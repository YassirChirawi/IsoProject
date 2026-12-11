// Flux : chemins dans le graphe des portes (plus court chemin de porte en porte)
// et polylignes dans le plan.
import type { FluxType } from '../config/compatibilite';
import type { FacadeId } from '../schema/projet';
import { EXT, estProduction, type Noeud, type PorteGraphe } from './portes';
import type { Couloir, Local, LocalType, Point, Trajet } from './types';

export const LIBELLES_FLUX: Record<FluxType, string> = {
  personnel: 'Personnel',
  matieres: 'Matières premières',
  articles: 'Articles de conditionnement',
  produitsFinis: 'Produits finis',
  dechets: 'Déchets',
  materielSale: 'Matériel sale',
  materielPropre: 'Matériel propre',
  matieresSite: 'Matières produites sur site',
};

const VOIE: Record<FluxType, number> = {
  personnel: -0.35, matieres: -0.2, articles: -0.05, matieresSite: 0.1,
  produitsFinis: -0.25, dechets: 0.25, materielSale: 0.05, materielPropre: 0,
};

const NORMALE: Record<FacadeId, Point> = { ouest: { x: -1, y: 0 }, est: { x: 1, y: 0 }, sud: { x: 0, y: -1 }, nord: { x: 0, y: 1 } };

const dist = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const centre = (n: Noeud): Point => ({ x: n.rect.x + n.rect.w / 2, y: n.rect.y + n.rect.h / 2 });

interface Graphe {
  noeuds: Map<string, Noeud>;
  portesDe: Map<string, PorteGraphe[]>;
}

export function graphe(noeuds: Noeud[], portes: PorteGraphe[]): Graphe {
  const portesDe = new Map<string, PorteGraphe[]>();
  for (const p of portes) {
    for (const n of [p.a, p.b]) {
      if (!portesDe.has(n)) portesDe.set(n, []);
      portesDe.get(n)!.push(p);
    }
  }
  return { noeuds: new Map(noeuds.map((n) => [n.id, n])), portesDe };
}

const autre = (p: PorteGraphe, n: string) => (p.a === n ? p.b : p.a);
const position = (g: Graphe, id: string): Point | null => {
  const n = g.noeuds.get(id);
  if (n) return centre(n);
  const p = g.portesDe.get(id)?.[0];
  return p ? { x: p.x, y: p.y } : null;
};

/** Plus court chemin (Dijkstra sur les portes) de `de` vers `vers`. */
export function cheminPlusCourt(
  g: Graphe, de: string, vers: string, okNoeud: (id: string) => boolean, okPorte: (p: PorteGraphe) => boolean,
): { noeuds: string[]; portes: PorteGraphe[] } | null {
  if (de === vers) return { noeuds: [de], portes: [] };
  const p0 = position(g, de), pFin = position(g, vers);
  if (!p0 || !pFin) return null;
  // état = (porte franchie, nœud où l'on se trouve)
  type Etat = { porte: PorteGraphe; noeud: string };
  const cle = (e: Etat) => `${e.porte.id}>${e.noeud}`;
  const coutDe = new Map<string, number>();
  const prec = new Map<string, string | null>();
  const etats = new Map<string, Etat>();
  const file: { c: number; k: string }[] = [];
  const pousser = (e: Etat, c: number, depuis: string | null) => {
    const k = cle(e);
    if (c < (coutDe.get(k) ?? Infinity)) {
      coutDe.set(k, c); prec.set(k, depuis); etats.set(k, e); file.push({ c, k });
    }
  };
  for (const p of g.portesDe.get(de) ?? []) {
    const n = autre(p, de);
    if (okPorte(p) && (n === vers || okNoeud(n))) pousser({ porte: p, noeud: n }, dist(p0, p), null);
  }
  let fin: string | null = null, meilleur = Infinity;
  while (file.length) {
    file.sort((a, b) => a.c - b.c);
    const { c, k } = file.shift()!;
    if (c > (coutDe.get(k) ?? Infinity) || c >= meilleur) continue;
    const e = etats.get(k)!;
    if (e.noeud === vers) {
      const tot = c + dist(e.porte, pFin);
      if (tot < meilleur) { meilleur = tot; fin = k; }
      continue;
    }
    for (const p of g.portesDe.get(e.noeud) ?? []) {
      if (p.id === e.porte.id || !okPorte(p)) continue;
      const n = autre(p, e.noeud);
      if (n !== vers && !okNoeud(n)) continue;
      pousser({ porte: p, noeud: n }, c + dist(e.porte, p), k);
    }
  }
  if (!fin) return null;
  const portes: PorteGraphe[] = [];
  const noeuds: string[] = [];
  for (let k: string | null = fin; k; k = prec.get(k) ?? null) {
    const e = etats.get(k)!;
    portes.unshift(e.porte);
    noeuds.unshift(e.noeud);
  }
  noeuds.unshift(de);
  return { noeuds, portes };
}

/** Projection d'un point sur la ligne de voie d'une circulation. */
function surVoie(c: Couloir, p: Point, off: number): Point {
  if (c.w >= c.h) return { x: Math.min(c.x + c.w, Math.max(c.x, p.x)), y: c.y + c.h / 2 + off * Math.min(1, c.h / 2) };
  return { x: c.x + c.w / 2 + off * Math.min(1, c.w / 2), y: Math.min(c.y + c.h, Math.max(c.y, p.y)) };
}

const projeterSurSegment = (p: PorteGraphe, ref: Point): Point => ({
  x: Math.min(Math.max(ref.x, Math.min(p.seg.x1, p.seg.x2)), Math.max(p.seg.x1, p.seg.x2)),
  y: Math.min(Math.max(ref.y, Math.min(p.seg.y1, p.seg.y2)), Math.max(p.seg.y1, p.seg.y2)),
});

/** Polyligne d'un chemin : centre des locaux, portes, voies des circulations. */
export function polyligne(g: Graphe, noeuds: string[], portes: PorteGraphe[], type: FluxType): Point[] {
  const off = VOIE[type];
  const pts: Point[] = [];
  const pPorte: Point[] = portes.map((p) => ({ x: p.x, y: p.y }));
  // ouvertures entre circulations : positionnées en face de la porte suivante
  for (let i = 0; i < portes.length; i++) {
    if (portes[i].type !== 'ouverture') continue;
    const ref = pPorte[i + 1] ?? pPorte[i - 1] ?? pPorte[i];
    pPorte[i] = projeterSurSegment(portes[i], ref);
  }
  const ext = (porte: PorteGraphe): Point => {
    const n = NORMALE[porte.facade ?? 'sud'];
    return { x: porte.x + n.x * 1.4, y: porte.y + n.y * 1.4 };
  };
  noeuds.forEach((id, i) => {
    const n = g.noeuds.get(id);
    const entree = i > 0 ? pPorte[i - 1] : null;
    const sortie = i < portes.length ? pPorte[i] : null;
    if (entree) pts.push(entree);
    if (!n) {
      const p = portes[i > 0 ? i - 1 : 0];
      if (p) pts.push(ext(p));
    } else if (n.couloir) {
      if (entree) pts.push(surVoie(n.couloir, entree, off));
      if (sortie) pts.push(surVoie(n.couloir, sortie, off));
      if (!entree && !sortie) pts.push(centre(n));
    } else pts.push(centre(n));
  });
  return pts.filter((q, i) => i === 0 || Math.abs(q.x - pts[i - 1].x) > 1e-6 || Math.abs(q.y - pts[i - 1].y) > 1e-6);
}

// ---------------------------------------------------------------------------
// Définition des flux
// ---------------------------------------------------------------------------
export function construireTrajets(g: Graphe, locaux: Local[], zones: ('blanche' | 'seche')[]): Trajet[] {
  const get = (id: string) => locaux.find((l) => l.id === id);
  const typ = (id: string): LocalType | 'couloir' | 'ext' => {
    const n = g.noeuds.get(id);
    return n?.local ? n.local.type : n?.couloir ? 'couloir' : 'ext';
  };
  const kind = (id: string) => g.noeuds.get(id)?.couloir?.kind;
  const prodZ = (z: string) => locaux.filter((l) => estProduction(l) && l.zone === z);
  const voisins = (id: string) => (g.portesDe.get(id) ?? []).map((p) => autre(p, id));
  const trajets: Trajet[] = [];

  const okBase = (t: FluxType, z?: string) => (id: string): boolean => {
    const l = g.noeuds.get(id)?.local;
    const k = kind(id);
    const ty = typ(id);
    const prod = !!l && estProduction(l) && (!z || l.zone === z);
    switch (t) {
      case 'personnel': return k === 'cm' || k === 'cp' || ty === 'vestiaire' || ty === 'sanitaires' || (ty === 'sasPersonnel' && l?.zoneDesservie === z) || prod;
      case 'matieres': return ['quai', 'quarantaine', 'magasinMP', 'pesee'].includes(ty) || k === 'cm' || k === 'cp' || (ty === 'sasMatieres' && l?.zoneDesservie === z) || prod;
      case 'articles': return ['quai', 'quarantaine', 'magasinAC', 'pesee'].includes(ty) || k === 'cm' || k === 'cp' || (ty === 'sasMatieres' && l?.zoneDesservie === z) || prod;
      case 'produitsFinis': return ['condSecondaire', 'enAttente', 'magasinPF', 'expedition'].includes(ty) || k === 'ca' || prod;
      case 'dechets': return ty === 'dechets' || k === 'ca' || prod;
      case 'materielSale': return ty === 'laverie' || k === 'ca' || prod;
      case 'materielPropre': return ty === 'laverie' || prod;
      case 'matieresSite': return ty === 'activite' || ty === 'quarantaine' || k === 'cm';
    }
  };
  const okPorte = (t: FluxType) => (p: PorteGraphe): boolean => {
    const ta = typ(p.a), tb = typ(p.b);
    const lav = ta === 'laverie' || tb === 'laverie';
    if (t === 'materielSale' && lav) return kind(p.a) === 'ca' || kind(p.b) === 'ca';
    if (t === 'materielPropre' && lav) return kind(p.a) !== 'ca' && kind(p.b) !== 'ca';
    if (lav && t !== 'materielSale' && t !== 'materielPropre') return false;
    return true;
  };

  const route = (t: FluxType, id: string, libelle: string, waypoints: (string | undefined)[], z?: string) => {
    // un accès extérieur absent ne rend pas le flux incomplet : le défaut de
    // façade est signalé par les points 24 à 26
    const exterieurAbsent = (w: string | undefined) => !!w && w.startsWith('ext:') && !g.portesDe.has(w);
    const attendus = waypoints.filter((w) => !exterieurAbsent(w));
    const wp = attendus.filter((w): w is string => !!w && (g.noeuds.has(w) || g.portesDe.has(w)));
    const chemin: string[] = [];
    const portes: PorteGraphe[] = [];
    let complet = wp.length >= 2 && wp.length === attendus.length;
    for (let i = 1; i < wp.length; i++) {
      const c = cheminPlusCourt(g, wp[i - 1], wp[i], okBase(t, z), okPorte(t));
      if (!c) { complet = false; break; }
      chemin.push(...(chemin.length ? c.noeuds.slice(1) : c.noeuds));
      portes.push(...c.portes);
    }
    if (chemin.length < 2) return;
    trajets.push({ id, type: t, libelle, chemin, points: polyligne(g, chemin, portes, t), complet });
  };

  const sortieZone = (z: string) => {
    const rooms = prodZ(z).filter((l) => voisins(l.id).some((v) => kind(v) === 'ca'));
    const ordre: LocalType[] = ['condPrimaire', 'cure', 'poudres', 'fabrication'];
    return rooms.sort((a, b) => ordre.indexOf(a.type) - ordre.indexOf(b.type))[0]?.id;
  };
  const vestiaire = locaux.find((l) => l.type === 'vestiaire')?.id;

  for (const z of zones) {
    const nz = z === 'blanche' ? 'Blanche' : 'Sèche';
    const pz = prodZ(z);
    const fabs = pz.filter((l) => l.type === 'fabrication' || l.type === 'poudres' || l.type === 'ajoute');
    const sasP = `sasPersonnel-${z}`, sasM = `sasMatieres-${z}`;
    const accesZ = voisins(sasP).map((v) => pz.find((l) => l.id === v)).filter((l): l is Local => !!l);
    const entreeZ = (accesZ.find((l) => l.type === 'fabrication' || l.type === 'poudres') ?? accesZ[0] ?? pz[0])?.id;
    route('personnel', `personnel-${z}`, `Personnel → zone ${nz}`, [EXT('entreePersonnel'), vestiaire, get(sasP) ? sasP : undefined, entreeZ], z);
    const amontPesee = get('pesee') ? 'pesee' : get(sasM) ? sasM : undefined;
    const proche = fabs.find((f) => amontPesee && voisins(amontPesee).includes(f.id)) ?? fabs[0];
    route('matieres', `matieres-${z}`, `Matières premières → zone ${nz}`,
      [EXT('reception'), get('quai') ? 'quai' : undefined, get('quarantaine') ? 'quarantaine' : undefined, get('magasinMP') ? 'magasinMP' : undefined, get(sasM) ? sasM : undefined, get('pesee') ? 'pesee' : undefined, proche?.id], z);
    fabs.filter((f) => f !== proche).forEach((f) => route('matieres', `matieres-${f.id}`, `Matières premières → ${f.nom}`, [proche?.id, f.id], z));
    const cibleAC = pz.find((l) => l.type === 'condPrimaire')?.id ?? proche?.id;
    route('articles', `articles-${z}`, `Articles de conditionnement → zone ${nz}`,
      [EXT('reception'), get('quai') ? 'quai' : undefined, get('quarantaine') ? 'quarantaine' : undefined, get('magasinAC') ? 'magasinAC' : undefined, get(sasM) ? sasM : undefined, cibleAC], z);
    const sortie = sortieZone(z);
    route('produitsFinis', `pf-${z}`, `Produits finis zone ${nz}`,
      [sortie, get('condSecondaire') ? 'condSecondaire' : undefined, get('enAttente') ? 'enAttente' : undefined, get('magasinPF') ? 'magasinPF' : undefined, get('expedition') ? 'expedition' : undefined, EXT('expedition')], z);
    route('dechets', `dechets-${z}`, `Déchets zone ${nz}`, [sortie, get('dechets') ? 'dechets' : undefined, EXT('sortieDechets')], z);
    if (get('laverie')) {
      route('materielSale', `sale-${z}`, `Matériel sale zone ${nz} → laverie`, [sortie, 'laverie'], z);
      const retour = pz.find((l) => voisins('laverie').includes(l.id))?.id ?? pz[0]?.id;
      route('materielPropre', `propre-${z}`, `Matériel propre laverie → zone ${nz}`, ['laverie', retour], z);
    }
  }
  for (const a of locaux.filter((l) => l.type === 'activite'))
    route('matieresSite', `site-${a.id}`, `${a.nom} → quarantaine`, [a.id, get('quarantaine') ? 'quarantaine' : undefined]);
  return trajets;
}
