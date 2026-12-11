// Moteur d'agencement : place les locaux dans le bâtiment (marche en avant
// linéaire ou en U), crée les circulations et les accès en façade.
//
// Linéaire (repère local u : réception → expédition, v : latéral) :
//   [Amont + services] [Circ. matières] [Circ. personnel] [Sas + pesée] [Production | laverie] [Circ. aval] [Aval]
// En U (u : le long de la façade avant, v : profondeur) :
//   avant : [Amont + services | Aval] ; puis rangée de circulations [matières | aval] ;
//   fond  : [Circ. matières] [Circ. personnel] [Sas + pesée] [Production] [Circ. aval]
import type { FacadeId, Projet, Usage } from '../schema/projet';
import { aireBlocs, bornesBlocs, placerColonne, repartir, type Bloc, type Cellule, type Formes } from './colonnes';
import type { Acces, Alerte, Couloir, CouloirKind, Local, LocalDef, Rect } from './types';

export const OPPOSEE: Record<FacadeId, FacadeId> = { nord: 'sud', sud: 'nord', est: 'ouest', ouest: 'est' };

/** Repère local → global. */
interface Repere { U: number; V: number; axeU: 'x' | 'y'; flipU: boolean; flipV: boolean }

function versGlobal(r: Rect, f: Repere, L: number, W: number): Rect {
  // r : u = x, v = y, w = étendue u, h = étendue v
  if (f.axeU === 'x') {
    return { x: f.flipU ? L - (r.x + r.w) : r.x, y: f.flipV ? W - (r.y + r.h) : r.y, w: r.w, h: r.h };
  }
  return { x: f.flipV ? L - (r.y + r.h) : r.y, y: f.flipU ? W - (r.x + r.w) : r.x, w: r.h, h: r.w };
}

function facadeLocale(cote: 'u0' | 'u1' | 'v0' | 'v1', f: Repere): FacadeId {
  if (f.axeU === 'x') {
    if (cote === 'u0') return f.flipU ? 'est' : 'ouest';
    if (cote === 'u1') return f.flipU ? 'ouest' : 'est';
    if (cote === 'v0') return f.flipV ? 'nord' : 'sud';
    return f.flipV ? 'sud' : 'nord';
  }
  if (cote === 'u0') return f.flipU ? 'nord' : 'sud';
  if (cote === 'u1') return f.flipU ? 'sud' : 'nord';
  if (cote === 'v0') return f.flipV ? 'est' : 'ouest';
  return f.flipV ? 'ouest' : 'est';
}

const EPS = 0.02;
export function facadesTouchees(r: Rect, L: number, W: number): FacadeId[] {
  const out: FacadeId[] = [];
  if (r.x < EPS) out.push('ouest');
  if (Math.abs(r.x + r.w - L) < EPS) out.push('est');
  if (r.y < EPS) out.push('sud');
  if (Math.abs(r.y + r.h - W) < EPS) out.push('nord');
  return out;
}

/** Point milieu du côté d'un rectangle situé sur une façade. */
export function milieuFacade(r: Rect, f: FacadeId): { x: number; y: number } {
  switch (f) {
    case 'ouest': return { x: 0, y: r.y + r.h / 2 };
    case 'est': return { x: r.x + r.w, y: r.y + r.h / 2 };
    case 'sud': return { x: r.x + r.w / 2, y: 0 };
    case 'nord': return { x: r.x + r.w / 2, y: r.y + r.h };
  }
}

const autorise = (p: Projet, f: FacadeId, u: Usage) => p.batiment.facades[f].accessible && p.batiment.facades[f].usages.includes(u);

export interface Geometrie {
  mode: 'lineaire' | 'U';
  locaux: Local[];
  couloirs: Couloir[];
  acces: Acces[];
  alertes: Alerte[];
}

// ---------------------------------------------------------------------------
// Construction des blocs à partir du programme
// ---------------------------------------------------------------------------
function blocs(defs: LocalDef[], zonesActives: ('blanche' | 'seche')[]) {
  const get = (id: string) => defs.find((d) => d.id === id);
  const deType = (...ts: LocalDef['type'][]) => defs.filter((d) => ts.includes(d.type));
  const opt = (...xs: (LocalDef | undefined)[]) => xs.filter((x): x is LocalDef => !!x);

  // Colonne amont + services
  const vest = deType('vestiaire');
  const blocVest: Bloc = { kind: 'fendu', ouest: opt(get('sanitaires')), est: vest };
  const blocQuai: Bloc = { kind: 'fendu', ouest: opt(get('quai'), get('dangereux')), est: opt(get('quarantaine'), get('magasinMP'), get('magasinAC')) };
  const acts = deType('activite');
  const blocsActs: Bloc[] = [];
  for (let i = 0; i < acts.length; i += 2) blocsActs.push({ kind: 'rang', cells: acts.slice(i, i + 2) });
  const ajoutesAmont = defs.filter((d) => d.type === 'ajoute' && (d.bande === 'amont' || d.bande === 'interface'));
  const blocLT: Bloc = { kind: 'rang', cells: opt(get('localTechnique'), get('laboCQ')) };
  const amont = { vest: blocVest, quai: blocQuai, autres: [...blocsActs, ...ajoutesAmont.map((d): Bloc => ({ kind: 'rang', cells: [d] }))], lt: blocLT };

  // Colonne aval (côté éloigné = façade d'expédition)
  const ajoutesAval = defs.filter((d) => d.type === 'ajoute' && d.bande === 'aval');
  const aval = {
    tete: { kind: 'rang', cells: opt(get('bureaux'), get('pause')) } as Bloc,
    milieu: [
      { kind: 'rang', cells: opt(get('echantillotheque'), get('condSecondaire')) },
      { kind: 'rang', cells: opt(get('refuses'), get('enAttente')) },
      { kind: 'rang', cells: opt(get('expedition'), get('magasinPF')) },
      ...ajoutesAval.map((d): Bloc => ({ kind: 'rang', cells: [d] })),
    ] as Bloc[],
    queue: { kind: 'rang', cells: opt(get('dechets')) } as Bloc,
  };

  // Production : un groupe de blocs par zone, laverie entre les zones
  // Bloc d'une zone : pile ouest = fabrications (accès sas / pesée), pile est =
  // conditionnement primaire en tête (contigu à toutes les fabrications), puis
  // cure, vrac et local poudres (au bout, loin de la zone Blanche), contre la
  // circulation aval (sortie des produits).
  const zoneBlocs = (z: 'blanche' | 'seche', premier: boolean): Bloc[] => {
    const ds = defs.filter((d) => d.zone === z && (d.bande === 'production'));
    const fabs = ds.filter((d) => d.type === 'fabrication' || (d.type === 'ajoute'));
    const ordreEst: LocalDef['type'][] = ['condPrimaire', 'cure', 'stockageVrac', 'poudres'];
    const est = ds.filter((d) => ordreEst.includes(d.type)).sort((a, b) => ordreEst.indexOf(a.type) - ordreEst.indexOf(b.type));
    if (!fabs.length) return est.map((d): Bloc => ({ kind: 'rang', cells: [d] }));
    if (!est.length) return fabs.map((d): Bloc => ({ kind: 'rang', cells: [d] }));
    void premier;
    // Position du conditionnement primaire dans la pile est qui maximise son
    // contact avec chaque fabrication (hauteurs proportionnelles aux surfaces).
    const cp = est.find((d) => d.type === 'condPrimaire');
    if (cp) {
      const autres = est.filter((d) => d !== cp);
      const aW = fabs.reduce((t, d) => t + d.requis, 0), aE = est.reduce((t, d) => t + d.requis, 0);
      const bornesW: [number, number][] = [];
      let y = 0;
      for (const d of fabs) { bornesW.push([y, y + d.requis / aW]); y += d.requis / aW; }
      let meilleur = 0, score = -Infinity;
      for (let i = 0; i <= autres.length; i++) {
        const y0 = autres.slice(0, i).reduce((t, d) => t + d.requis / aE, 0), y1 = y0 + cp.requis / aE;
        const s2 = Math.min(...bornesW.map(([a, b]) => Math.min(b, y1) - Math.max(a, y0)));
        if (s2 > score + 1e-9) { score = s2; meilleur = i; }
      }
      est.splice(0, est.length, ...autres.slice(0, meilleur), cp, ...autres.slice(meilleur));
    }
    return [{ kind: 'fendu', ouest: fabs, est }];
  };
  const laverie = get('laverie');
  const prod: { zone: 'blanche' | 'seche' | 'laverie'; blocs: Bloc[] }[] = [];
  zonesActives.forEach((z, i) => {
    prod.push({ zone: z, blocs: zoneBlocs(z, i === 0) });
    if (i === 0 && laverie) prod.push({ zone: 'laverie', blocs: [{ kind: 'rang', cells: [laverie] }] });
  });
  if (!zonesActives.length && laverie) prod.push({ zone: 'laverie', blocs: [{ kind: 'rang', cells: [laverie] }] });

  return { amont, aval, prod, get };
}

/** Place la colonne « sas + pesée » alignée sur les zones de production. */
function placerInterface(
  get: (id: string) => LocalDef | undefined,
  zones: { zone: string; y0: number; y1: number }[],
  w: number, H: number, f: Formes,
): Cellule[] {
  const zs = zones.filter((z) => z.zone !== 'laverie');
  const lav = zones.find((z) => z.zone === 'laverie');
  const pesee = get('pesee');
  const out: Cellule[] = [];
  const segment = (ls: LocalDef[], y0: number, y1: number) => {
    if (!ls.length || y1 - y0 <= 0.01) return;
    const req = ls.map((d) => d.requis / w);
    const comf = req.map((r) => Math.max(r, f.sasMin));
    const hs = repartir(req, comf, y1 - y0);
    let y = y0;
    ls.forEach((d, i) => { out.push({ def: d, rect: { x: 0, y, w, h: hs[i] } }); y += hs[i]; });
  };
  const sas = (z: string) => [get(`sasPersonnel-${z}`), get(`sasMatieres-${z}`)].filter((x): x is LocalDef => !!x);
  if (!zs.length) {
    if (pesee) out.push({ def: pesee, rect: { x: 0, y: 0, w, h: H } });
    return out;
  }
  const z1 = zs[0], z2 = zs[1];
  const sas1 = sas(z1.zone), sas2 = z2 ? sas(z2.zone).reverse() : [];
  const req = (ls: LocalDef[]) => ls.reduce((t, d) => t + d.requis / w, 0);
  const CONTACT = 0.9;
  if (!pesee) {
    const coupe = z2 ? (z1.y1 + z2.y0) / 2 : H;
    segment(sas1, 0, coupe);
    if (z2) segment(sas2, coupe, H);
    return out;
  }
  const dReq = pesee.requis / w;
  let p0: number, p1: number;
  if (z2) {
    // la pesée doit toucher les deux zones (de part et d'autre de la laverie)
    const lav0 = lav ? lav.y0 : z1.y1, lav1 = lav ? lav.y1 : z2.y0;
    const d = Math.max(dReq, lav1 - lav0 + 2 * CONTACT);
    const ideal = (lav0 + lav1) / 2 - d / 2;
    const lo = Math.max(req(sas1), lav1 + CONTACT - d), hi = Math.min(H - req(sas2) - d, lav0 - CONTACT);
    p0 = lo <= hi ? Math.min(hi, Math.max(lo, ideal)) : Math.min(Math.max(0.5, ideal), H - d - 0.5);
    p1 = p0 + d;
  } else {
    p0 = Math.max(0.5, Math.min(z1.y1 - CONTACT, H - dReq));
    p1 = H;
  }
  // Cas dégénéré (bâtiment trop petit) : répartition proportionnelle, aucun local ne disparaît.
  const r1 = req(sas1), r2 = req(sas2);
  if (p0 < r1 * 0.5 || H - p1 < r2 * 0.5 || p1 - p0 < dReq * 0.5) {
    const k = H / Math.max(1e-6, r1 + dReq + r2);
    p0 = r1 * k; p1 = p0 + dReq * k;
  }
  out.push({ def: pesee, rect: { x: 0, y: p0, w, h: p1 - p0 } });
  segment(sas1, 0, p0);
  if (z2) segment(sas2, p1, H);
  return out;
}

// ---------------------------------------------------------------------------
// Agencement complet
// ---------------------------------------------------------------------------
export type VarianteU = 'rangee' | 'laterale';

export function agencer(p: Projet, defs: LocalDef[], zonesActives: ('blanche' | 'seche')[], varianteU: VarianteU = 'rangee'): Geometrie {
  const L = p.batiment.longueur, W = p.batiment.largeur, S = L * W;
  const H = p.hypotheses;
  const f: Formes = { largeurMin: H.largeurMinLocal, ratioMax: H.ratioMax, sasMin: 1.2 };
  const R = p.batiment.facadeReception, E = p.batiment.facadeExpedition;
  const mode: 'lineaire' | 'U' = OPPOSEE[R] === E ? 'lineaire' : 'U';
  const alertes: Alerte[] = [];
  const b = blocs(defs, zonesActives);

  let wCM = H.largeurCircMatieres, wCP = H.largeurCircPersonnel, wCA = H.largeurCircMatieres;
  const cellsLocales: { c: Cellule; r: Rect }[] = []; // r : rectangle en repère local (u, v)
  const couloirsLocaux: { id: string; nom: string; kind: CouloirKind; r: Rect }[] = [];
  let rep: Repere;

  const aW = aireBlocs([b.amont.vest, b.amont.quai, ...b.amont.autres, b.amont.lt]);
  const aD = aireBlocs([b.aval.tete, ...b.aval.milieu, b.aval.queue]);
  const aP = b.prod.reduce((s, z) => s + aireBlocs(z.blocs), 0);
  const aI = defs.filter((d) => d.type === 'sasPersonnel' || d.type === 'sasMatieres' || d.type === 'pesee').reduce((s, d) => s + d.requis, 0);

  // Placement de la production + interface dans une bande [u0, u0 + wI + wP] × [v0, v0 + Hb]
  const placerCoeur = (u0: number, v0: number, wI: number, wP: number, Hb: number) => {
    const tous = b.prod.flatMap((z) => z.blocs);
    const bornes = bornesBlocs(tous, wP, Hb, f);
    let k = 0;
    const zones = b.prod.map((z) => {
      const y0 = bornes[k]?.y0 ?? 0;
      k += z.blocs.filter((bl) => (bl.kind === 'rang' ? bl.cells.length : bl.ouest.length + bl.est.length) > 0).length;
      const y1 = bornes[k - 1]?.y1 ?? y0;
      return { zone: z.zone, y0, y1 };
    });
    for (const c of placerColonne(tous, wP, Hb, f)) cellsLocales.push({ c, r: { x: u0 + wI + c.rect.x, y: v0 + c.rect.y, w: c.rect.w, h: c.rect.h } });
    for (const c of placerInterface(b.get, zones, wI, Hb, f)) cellsLocales.push({ c, r: { x: u0 + c.rect.x, y: v0 + c.rect.y, w: c.rect.w, h: c.rect.h } });
  };

  if (mode === 'lineaire') {
    rep = { axeU: R === 'ouest' || R === 'est' ? 'x' : 'y', flipU: R === 'est' || R === 'nord', flipV: false, U: 0, V: 0 };
    rep.U = rep.axeU === 'x' ? L : W;
    rep.V = rep.axeU === 'x' ? W : L;
    const { U, V } = rep;
    // réserve de circulation : élargit les circulations si nécessaire
    const besoin = H.reserveCirculation * S;
    const kC = Math.max(1, besoin / ((wCM + wCP + wCA) * V));
    wCM *= kC; wCP *= kC; wCA *= kC;
    const Uu = Math.max(1, U - wCM - wCP - wCA);

    // Extrémités latérales : A = v0, B = v1
    const A = facadeLocale('v0', rep), Bf = facadeLocale('v1', rep);
    const bout = (u: Usage): 'A' | 'B' | null => (autorise(p, A, u) ? 'A' : autorise(p, Bf, u) ? 'B' : null);
    const persEnd = bout('entreePersonnel');
    const maintEnd = bout('maintenance');
    const wasteEnd = bout('sortieDechets');

    // Local déchets au bout de la circulation aval, sur la façade de sortie des
    // déchets : forme compacte, accès direct depuis la circulation aval.
    const dechets = b.get('dechets');
    const largeurs = (enCouloir: boolean) => {
      const aDeff = enCouloir ? aD - dechets!.requis : aD;
      const aT = aW + aI + aP + aDeff || 1;
      let [wW, wI, wP, wD] = [aW, aI, aP, aDeff].map((a) => (a / aT) * Uu);
      // colonne sas + pesée : largeur minimale praticable
      const wImin = Math.min(1.9, Uu * 0.12);
      if (wI < wImin && aI > 0) {
        const k = (Uu - wImin) / (Uu - wI);
        [wW, wP, wD] = [wW * k, wP * k, wD * k];
        wI = wImin;
      }
      return { wW, wI, wP, wD };
    };
    const hd = dechets ? Math.max(f.largeurMin, dechets.requis / wCA) : 0;
    const colonneD = (enCouloir: boolean) => {
      let c: Bloc[] = enCouloir ? [b.aval.tete, ...b.aval.milieu] : [b.aval.tete, ...b.aval.milieu, b.aval.queue];
      const fin = enCouloir ? wasteEnd : wasteEnd === null && persEnd === 'B' ? 'A' : 'B';
      if (fin === 'A') c = c.reverse();
      return c;
    };
    // Le local déchets ne va au bout de la circulation aval que si le rang aval
    // qui lui fait face garde au moins 1 m de contact avec cette circulation.
    let dechetsEnCouloir = !!dechets && wasteEnd !== null && V > hd + 2;
    if (dechetsEnCouloir) {
      const cells = placerColonne(colonneD(true), largeurs(true).wD, V, f);
      const bout = cells.filter((c) => (wasteEnd === 'A' ? c.rect.y < 1e-6 : c.rect.y + c.rect.h > V - 1e-6));
      if (bout.some((c) => c.rect.h < hd + 1)) dechetsEnCouloir = false;
    }
    const { wW, wI, wP, wD } = largeurs(dechetsEnCouloir);

    // Le local technique doit toucher la façade de maintenance ; les vestiaires
    // sont desservis par la circulation du personnel (qui touche les deux bouts).
    let colW: Bloc[] = [b.amont.vest, b.amont.quai, ...b.amont.autres, b.amont.lt];
    if (maintEnd === 'A' || (maintEnd === null && persEnd === 'B')) colW = colW.reverse();
    const colD = colonneD(dechetsEnCouloir);

    let u = 0;
    for (const c of placerColonne(colW, wW, V, f)) cellsLocales.push({ c, r: { x: u + c.rect.x, y: c.rect.y, w: c.rect.w, h: c.rect.h } });
    u += wW;
    couloirsLocaux.push({ id: 'couloirMatieres', nom: 'Circulation matières amont', kind: 'cm', r: { x: u, y: 0, w: wCM, h: V } });
    u += wCM;
    couloirsLocaux.push({ id: 'couloirPersonnel', nom: 'Circulation personnel', kind: 'cp', r: { x: u, y: 0, w: wCP, h: V } });
    u += wCP;
    placerCoeur(u, 0, wI, wP, V);
    u += wI + wP;
    if (dechetsEnCouloir) {
      const yd = wasteEnd === 'A' ? 0 : V - hd;
      cellsLocales.push({ c: { def: dechets!, rect: { x: 0, y: 0, w: wCA, h: hd } }, r: { x: u, y: yd, w: wCA, h: hd } });
      couloirsLocaux.push({ id: 'couloirAval', nom: 'Circulation aval', kind: 'ca', r: { x: u, y: wasteEnd === 'A' ? hd : 0, w: wCA, h: V - hd } });
    } else {
      couloirsLocaux.push({ id: 'couloirAval', nom: 'Circulation aval', kind: 'ca', r: { x: u, y: 0, w: wCA, h: V } });
    }
    u += wCA;
    // colonne aval en miroir : côté éloigné = façade d'expédition
    for (const c of placerColonne(colD, wD, V, f)) cellsLocales.push({ c, r: { x: u + wD - c.rect.x - c.rect.w, y: c.rect.y, w: c.rect.w, h: c.rect.h } });
  } else {
    // ---------------- Plan en U ----------------
    const Ff = E;
    const axeU: 'x' | 'y' = Ff === 'sud' || Ff === 'nord' ? 'x' : 'y';
    const flipV = Ff === 'nord' || Ff === 'est';
    // u0 = côté amont (circulation matières), u1 = côté aval.
    let flipU = axeU === 'x' ? R === 'est' : R === 'nord';
    if (R === Ff) {
      // façade commune : on choisit le sens qui place l'entrée du personnel et
      // la maintenance côté amont, la sortie des déchets côté aval.
      const score = (fu: boolean) => {
        const t: Repere = { axeU, flipU: fu, flipV, U: 0, V: 0 };
        const u0 = facadeLocale('u0', t), u1 = facadeLocale('u1', t);
        return (autorise(p, u0, 'entreePersonnel') ? 4 : 0) + (autorise(p, u0, 'maintenance') ? 2 : 0) + (autorise(p, u1, 'sortieDechets') ? 3 : 0);
      };
      flipU = score(true) > score(false);
    }
    rep = { axeU, flipU, flipV, U: axeU === 'x' ? L : W, V: axeU === 'x' ? W : L };
    const { U, V } = rep;
    const colD: Bloc[] = [b.aval.milieu[2], b.aval.milieu[1], b.aval.milieu[0], ...b.aval.milieu.slice(3), b.aval.tete, b.aval.queue];
    if (varianteU === 'rangee') {
      // ---- Façade avant longue : rangée de circulations derrière l'amont et l'aval ----
      //   avant : [amont | aval] ; rangée : [circ. matières | circ. aval] ;
      //   fond : [circ. matières][circ. personnel][sas + pesée][production][circ. aval]
      const wC = H.largeurCircMatieres;
      const Ub = Math.max(1, U - wCM - wCP - wCA);
      const aF = aW + aD || 1, aB = aI + aP || 1;
      let hF = ((V - wC) * Ub * aF) / (U * aB + Ub * aF);
      hF = Math.min(Math.max(hF, 2.4), V - wC - 2.4);
      const uA = (U * aW) / aF;
      const Hb = V - hF - wC;
      const colA: Bloc[] = R === Ff ? [b.amont.lt, b.amont.vest, b.amont.quai, ...b.amont.autres] : [b.amont.quai, b.amont.vest, ...b.amont.autres, b.amont.lt];
      for (const c of placerColonne(colA, hF, uA, f)) cellsLocales.push({ c, r: { x: c.rect.y, y: c.rect.x, w: c.rect.h, h: c.rect.w } });
      for (const c of placerColonne([b.aval.queue, ...colD.slice(0, -1)], hF, U - uA, f)) cellsLocales.push({ c, r: { x: U - c.rect.y - c.rect.h, y: c.rect.x, w: c.rect.h, h: c.rect.w } });
      couloirsLocaux.push({ id: 'couloirMatieres', nom: 'Circulation matières amont', kind: 'cm', r: { x: 0, y: hF, w: uA, h: wC } });
      couloirsLocaux.push({ id: 'couloirAval', nom: 'Circulation aval', kind: 'ca', r: { x: uA, y: hF, w: U - uA, h: wC } });
      const v0 = hF + wC;
      const aT = aI + aP || 1;
      couloirsLocaux.push({ id: 'couloirMatieres2', nom: 'Circulation matières amont', kind: 'cm', r: { x: 0, y: v0, w: wCM, h: Hb } });
      couloirsLocaux.push({ id: 'couloirPersonnel', nom: 'Circulation personnel', kind: 'cp', r: { x: wCM, y: v0, w: wCP, h: Hb } });
      placerCoeur(wCM + wCP, v0, (aI / aT) * Ub, (aP / aT) * Ub, Hb);
      couloirsLocaux.push({ id: 'couloirAval2', nom: 'Circulation aval', kind: 'ca', r: { x: U - wCA, y: v0, w: wCA, h: Hb } });
      if (uA > U - wCA) alertes.push({ code: 'geometrie', message: 'Plan en U : la circulation aval ne rejoint pas la production ; revoir les proportions.' });
    } else {
      // ---- Façade avant courte : circulations latérales sur toute la profondeur ----
      //   circ. matières le long de u0, circ. aval le long de u1 ; à l'avant amont
      //   et aval séparés par un mur ; au fond circ. personnel, sas + pesée, production.
      const Ui = Math.max(1, U - wCM - wCA);
      const aF = aW + aD || 1, aB = aI + aP || 1;
      let hF = ((Ui - wCP) * V * aF) / (Ui * aB + (Ui - wCP) * aF);
      hF = Math.min(Math.max(hF, 2.4), V - 2.4);
      const wA = (Ui * aW) / aF, wDp = Ui - wA;
      const Hb = V - hF;
      const colA: Bloc[] = [b.amont.quai, b.amont.vest, ...b.amont.autres, b.amont.lt];
      let vCM = 0;
      if (R !== Ff) {
        // réception sur la façade latérale u0 : le quai occupe l'angle avant
        const quai = b.get('quai');
        if (quai) {
          vCM = Math.min(hF * 0.5, Math.max(quai.requis / (wCM + wA), 2.4));
          cellsLocales.push({ c: { def: quai, rect: { x: 0, y: 0, w: wCM + wA, h: vCM } }, r: { x: 0, y: 0, w: wCM + wA, h: vCM } });
          const q = colA[0];
          if (q.kind === 'fendu') colA[0] = { kind: 'fendu', ouest: q.ouest.filter((d) => d.id !== 'quai'), est: q.est };
        }
      }
      for (const c of placerColonne(colA, wA, hF - vCM, f)) cellsLocales.push({ c, r: { x: wCM + wA - c.rect.x - c.rect.w, y: vCM + c.rect.y, w: c.rect.w, h: c.rect.h } });
      for (const c of placerColonne(colD, wDp, hF, f)) cellsLocales.push({ c, r: { x: wCM + wA + c.rect.x, y: c.rect.y, w: c.rect.w, h: c.rect.h } });
      couloirsLocaux.push({ id: 'couloirMatieres', nom: 'Circulation matières amont', kind: 'cm', r: { x: 0, y: vCM, w: wCM, h: V - vCM } });
      couloirsLocaux.push({ id: 'couloirAval', nom: 'Circulation aval', kind: 'ca', r: { x: U - wCA, y: 0, w: wCA, h: V } });
      const aT = aI + aP || 1;
      couloirsLocaux.push({ id: 'couloirPersonnel', nom: 'Circulation personnel', kind: 'cp', r: { x: wCM, y: hF, w: wCP, h: Hb } });
      placerCoeur(wCM + wCP, hF, (aI / aT) * (Ui - wCP), (aP / aT) * (Ui - wCP), Hb);
    }
  }

  // ---------- Passage au repère global ----------
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const locaux: Local[] = cellsLocales.map(({ c, r }) => {
    const g = versGlobal(r, rep, L, W);
    const av: string[] = [];
    const petit = Math.min(g.w, g.h), grand = Math.max(g.w, g.h);
    const sas = c.def.type === 'sasPersonnel' || c.def.type === 'sasMatieres';
    if (!sas && petit < H.largeurMinLocal - 0.05) av.push(`largeur ${petit.toFixed(2).replace('.', ',')} m < ${String(H.largeurMinLocal).replace('.', ',')} m visés`);
    if (!sas && grand / Math.max(0.01, petit) > H.ratioMax + 0.05) av.push(`élancement ${(grand / petit).toFixed(1).replace('.', ',')} > ${H.ratioMax}`);
    return { ...c.def, ...g, alloue: r2(g.w * g.h), avertissements: av };
  });
  const couloirs: Couloir[] = couloirsLocaux.map((c) => {
    const g = versGlobal(c.r, rep, L, W);
    return { id: c.id, nom: c.nom, kind: c.kind, ...g, alloue: r2(g.w * g.h) };
  });

  // ---------- Accès en façade ----------
  const acces: Acces[] = [];
  const placerAcces = (noeuds: { id: string; r: Rect }[], usage: Usage, libelle: string, prefere?: FacadeId) => {
    for (const n of noeuds) {
      const fs = facadesTouchees(n.r, L, W).filter((fa) => autorise(p, fa, usage));
      fs.sort((a, b2) => (a === prefere ? -1 : b2 === prefere ? 1 : 0));
      if (fs.length) {
        const pt = milieuFacade(n.r, fs[0]);
        acces.push({ usage, libelle, noeud: n.id, facade: fs[0], ...pt });
        return true;
      }
    }
    return false;
  };
  const loc = (id: string) => locaux.filter((l) => l.id === id).map((l) => ({ id: l.id, r: l as Rect }));
  const cou = (k: CouloirKind) => couloirs.filter((c) => c.kind === k).map((c) => ({ id: c.id, r: c as Rect }));
  const exiger = (ok: boolean, message: string, localId?: string) => { if (!ok) alertes.push({ code: 'facade', message, localId }); };

  if (locaux.length) {
    if (b.get('quai')) exiger(placerAcces(loc('quai'), 'reception', 'Entrée matières (quai)', R), 'Aucune façade accessible autorisant la réception ne borde le quai.', 'quai');
    if (b.get('expedition')) exiger(placerAcces(loc('expedition'), 'expedition', 'Sortie produits finis (expédition)', E), 'Aucune façade accessible autorisant l’expédition ne borde l’expédition.', 'expedition');
    if (b.get('dechets')) exiger(placerAcces(loc('dechets'), 'sortieDechets', 'Sortie déchets'), 'Le local déchets ne touche aucune façade accessible autorisant la sortie des déchets.', 'dechets');
    if (b.get('localTechnique')) exiger(placerAcces(loc('localTechnique'), 'maintenance', 'Accès maintenance'), 'Le local technique ne touche aucune façade accessible autorisant l’accès maintenance.', 'localTechnique');
    exiger(
      placerAcces([...cou('cp'), ...cou('cm'), ...locaux.filter((l) => l.type === 'vestiaire').map((l) => ({ id: l.id, r: l as Rect }))], 'entreePersonnel', 'Entrée personnel'),
      'Aucune façade accessible autorisant l’entrée du personnel ne borde les circulations ou les vestiaires.',
    );
    const dg = locaux.find((l) => l.type === 'dangereux');
    if (dg && !facadesTouchees(dg, L, W).some((fa) => p.batiment.facades[fa].accessible))
      alertes.push({ code: 'facade', message: 'Le stockage des produits dangereux ne touche aucune façade accessible (ventilation).', localId: dg.id });
  }

  return { mode, locaux, couloirs, acces, alertes };
}
