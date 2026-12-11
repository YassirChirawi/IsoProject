// Génération du programme des locaux (liste et surfaces requises) à partir du projet.
import type { LigneProjet, Machine, Particularite, Projet, RoleLocal } from '../schema/projet';
import type { Bande, LocalDef, LocalType, Plan, Pression, Zone } from './types';

const r1 = (v: number) => Math.round(v * 10) / 10;
const fr = (v: number) => r1(v).toLocaleString('fr-FR');
const somme = (ms: Machine[]) => ms.reduce((s, m) => s + (Number.isFinite(m.surface) ? Math.max(0, m.surface) : 0) * Math.max(1, m.quantite ?? 1), 0);

export const LAVE_MAINS = 'Lave-mains à commande non manuelle';
export const NUISIBLES = 'Protection contre les nuisibles (porte rapide ou rideau, désinsectiseur)';
export const FAUX_PLAFOND = 'Faux plafond technique (réseaux non apparents)';
export const FERMETURE = 'Fermeture à clé';

export interface Programme {
  locaux: LocalDef[];
  supprimes: Plan['supprimes'];
  zonesActives: ('blanche' | 'seche')[];
}

function def(id: string, nom: string, type: LocalType, zone: Zone, bande: Bande, requis: number, formule: string, extra: Partial<LocalDef> = {}): LocalDef {
  const pression: Pression = zone === 'blanche' ? 'surpression' : 'neutre';
  return { id, nom, type, zone, bande, requis: r1(requis), formule, impose: false, pression, equipements: [], machines: [], particularites: [], ...extra };
}

/** Programme des locaux. Pure : même projet → même résultat. */
export function genererProgramme(p: Projet): Programme {
  const H = p.hypotheses;
  const B = H.base;
  const lignes = p.lignes.filter((l) => l.active);
  const activites = p.activites.filter((a) => a.active);
  const out: LocalDef[] = [];
  if (lignes.length === 0) return { locaux: [], supprimes: [], zonesActives: [] };

  const zonesActives = (['blanche', 'seche'] as const).filter((z) => lignes.some((l) => l.zone === z));
  const fauxPlafond = p.batiment.fauxPlafond > 0 && p.batiment.fauxPlafond < p.batiment.hauteur;

  // ---------- Locaux de production propres à chaque ligne, puis locaux partagés ----------
  const roleNom = (l: LigneProjet, r: RoleLocal) => l.locaux.find((x) => x.role === r)?.nom;
  const propres: Record<string, { def: LocalDef; machines: Machine[] }> = {};
  const partages: Record<string, { def: LocalDef; machines: Machine[]; lignes: LigneProjet[] }> = {};
  const particularites = (ls: LigneProjet[]) => [...new Set(ls.flatMap((l) => l.particularites))] as Particularite[];

  for (const l of lignes) {
    for (const r of ['fabrication', 'cure', 'poudres'] as const) {
      const nom = roleNom(l, r);
      if (!nom) continue;
      const type: LocalType = r;
      propres[`${r}-${l.id}`] = {
        def: def(`${r}-${l.id}`, nom, type, l.zone, 'production', 0, '', {
          particularites: l.particularites,
          pression: r === 'poudres' ? 'depression' : l.zone === 'blanche' ? 'surpression' : 'neutre',
        }),
        machines: [],
      };
    }
    for (const r of ['stockageVrac', 'condPrimaire'] as const) {
      if (!roleNom(l, r)) continue;
      const id = `${r}-${l.zone}`;
      const nom = r === 'stockageVrac' ? `Stockage vrac ${l.zone === 'blanche' ? 'Blanche' : 'Sèche'}` : `Conditionnement primaire ${l.zone === 'blanche' ? 'Blanche' : 'Sèche'}`;
      partages[id] ??= { def: def(id, nom, r, l.zone, 'production', 0, ''), machines: [], lignes: [] };
      partages[id].lignes.push(l);
    }
  }
  const besoinDangereux = lignes.some((l) => l.locaux.some((x) => x.role === 'dangereux') || l.particularites.includes('corrosif') || l.particularites.includes('incendie'))
    || activites.some((a) => a.particularites.includes('incendie'));

  // Affectation des machines
  const machinesCondSec: Machine[] = [];
  for (const l of lignes) {
    const fab = propres[`fabrication-${l.id}`] ?? propres[`poudres-${l.id}`] ?? propres[`cure-${l.id}`];
    for (const m of l.machines) {
      const cible =
        m.local === 'condSecondaire' ? null
        : ['fabrication', 'cure', 'poudres'].includes(m.local) ? propres[`${m.local}-${l.id}`] ?? fab
        : ['stockageVrac', 'condPrimaire'].includes(m.local) ? partages[`${m.local}-${l.zone}`] ?? fab
        : fab;
      if (m.local === 'condSecondaire') machinesCondSec.push(m);
      else if (cible) cible.machines.push(m);
    }
  }
  const prodFormule = (ms: Machine[], min: number, minLib: string) => {
    const sm = somme(ms);
    const brut = sm * H.coefMachines;
    return {
      requis: Math.max(min, brut),
      formule: ms.length ? `${fr(H.coefMachines)} × ${fr(sm)} m² machines${brut < min ? ` → ${minLib} ${fr(min)} m²` : ''}` : `${minLib} ${fr(min)} m²`,
    };
  };
  const equipProd = fauxPlafond ? [FAUX_PLAFOND] : [];

  // ---------- Amont ----------
  const mag = (cle: keyof Projet['stockage'], id: string, nom: string, type: LocalType, bande: Bande) => {
    const s = p.stockage[cle];
    const requis = s.surfaceImposee ?? s.palettes * H.m2Palette;
    return def(id, nom, type, 'grise', bande, requis,
      s.surfaceImposee ? 'surface imposée (stockage)' : `${fr(s.palettes)} palettes × ${fr(H.m2Palette)} m²`);
  };
  out.push(def('quai', 'Quai de réception', 'quai', 'grise', 'amont', B.quai, 'surface de base', { equipements: [NUISIBLES] }));
  out.push(mag('quarantaine', 'quarantaine', 'Quarantaine matières', 'quarantaine', 'amont'));
  out.push(mag('mp', 'magasinMP', 'Magasin matières premières', 'magasinMP', 'amont'));
  out.push(mag('ac', 'magasinAC', 'Magasin articles de conditionnement', 'magasinAC', 'amont'));
  if (besoinDangereux) {
    const nom = lignes.some((l) => l.particularites.includes('incendie')) && lignes.some((l) => l.particularites.includes('corrosif'))
      ? 'Stockage produits dangereux et inflammables'
      : lignes.some((l) => l.particularites.includes('incendie')) ? 'Stockage inflammables' : 'Stockage produits dangereux';
    out.push(def('dangereux', nom, 'dangereux', 'grise', 'amont', B.dangereux, 'surface de base', { equipements: ['Ventilation dédiée', 'Rétention'] }));
  }
  for (const a of activites) {
    const f = prodFormule(a.machines, H.minProduction, 'minimum');
    out.push(def(`activite-${a.id}`, a.nom, 'activite', 'grise', 'amont', f.requis, f.formule, { machines: a.machines, particularites: a.particularites }));
  }

  // ---------- Interface ----------
  const eqMax = Math.max(1, Math.round(p.personnel.equipeMax));
  const tot = Math.max(1, p.personnel.hommes + p.personnel.femmes);
  const mixte = p.personnel.hommes > 0 && p.personnel.femmes > 0;
  const vest = (id: string, nom: string, part: number) => {
    const n = Math.ceil(eqMax * part);
    return def(id, nom, 'vestiaire', 'grise', 'interface', Math.max(H.vestiaireMin, n * H.vestiaireParPersonne),
      `${n} pers. × ${fr(H.vestiaireParPersonne)} m² (min. ${fr(H.vestiaireMin)} m²)`);
  };
  if (mixte) {
    out.push(vest('vestiaireF', 'Vestiaire femmes', p.personnel.femmes / tot));
    out.push(vest('vestiaireH', 'Vestiaire hommes', p.personnel.hommes / tot));
  } else out.push(vest('vestiaireH', 'Vestiaire', 1));
  const cabinets = Math.max(mixte ? 2 : 1, Math.ceil(eqMax / H.personnesParCabinet));
  out.push(def('sanitaires', 'Sanitaires', 'sanitaires', 'grise', 'interface', cabinets * H.sanitaireParCabinet,
    `${cabinets} cabinet(s) × ${fr(H.sanitaireParCabinet)} m²`, { equipements: [LAVE_MAINS] }));
  for (const z of zonesActives) {
    const nz = z === 'blanche' ? 'Blanche' : 'Sèche';
    out.push(def(`sasPersonnel-${z}`, `Sas personnel ${nz}`, 'sasPersonnel', z, 'interface', H.sasPersonnel, 'surface de base',
      { zoneDesservie: z, pression: 'intermediaire', equipements: [LAVE_MAINS, 'Banc de franchissement, tenues'] }));
    out.push(def(`sasMatieres-${z}`, `Sas matières ${nz}`, 'sasMatieres', z, 'interface', H.sasMatieres, 'surface de base',
      { zoneDesservie: z, pression: 'intermediaire' }));
  }
  out.push(def('pesee', 'Centrale de pesée', 'pesee', 'interface', 'interface', B.pesee, 'surface de base', { pression: 'depression', equipements: ['Hotte de pesée'] }));
  out.push(def('laboCQ', 'Laboratoire de contrôle qualité', 'laboCQ', 'grise', 'interface', B.laboCQ, 'surface de base'));
  out.push(def('laverie', 'Laverie', 'laverie', 'interface', 'interface', B.laverie, 'surface de base', { equipements: ['Entrée sale et sortie propre distinctes'] }));
  out.push(def('localTechnique', 'Local technique HVAC, CTA et eau purifiée', 'localTechnique', 'grise', 'interface', B.localTechnique, 'surface de base'));

  // ---------- Production ----------
  const prodOrdre = Object.values(propres);
  for (const { def: d, machines } of prodOrdre) {
    const f = prodFormule(machines, H.minProduction, 'minimum');
    out.push({ ...d, requis: r1(f.requis), formule: f.formule, machines, equipements: [...equipProd, ...(d.type === 'poudres' ? ['Captation des poussières à la source'] : [])] });
  }
  for (const { def: d, machines, lignes: ls } of Object.values(partages)) {
    const min = d.type === 'stockageVrac' ? B.stockageVrac : H.minProduction;
    const f = prodFormule(machines, min, 'minimum');
    out.push({ ...d, requis: r1(f.requis), formule: f.formule, machines, particularites: particularites(ls), equipements: equipProd });
  }

  // ---------- Aval ----------
  const fCS = prodFormule(machinesCondSec, B.condSecondaire, 'minimum');
  out.push(def('condSecondaire', 'Conditionnement secondaire', 'condSecondaire', 'grise', 'aval', fCS.requis, fCS.formule, { machines: machinesCondSec }));
  out.push(def('enAttente', 'Produits finis en attente de libération', 'enAttente', 'grise', 'aval', B.enAttente, 'surface de base'));
  out.push(def('refuses', 'Produits refusés, retours et rappels', 'refuses', 'grise', 'aval', B.refuses, 'surface de base', { equipements: [FERMETURE] }));
  out.push(def('echantillotheque', 'Échantillothèque', 'echantillotheque', 'grise', 'aval', B.echantillotheque, 'surface de base'));
  out.push(mag('pf', 'magasinPF', 'Magasin produits finis', 'magasinPF', 'aval'));
  out.push(def('expedition', 'Expédition', 'expedition', 'grise', 'aval', B.expedition, 'surface de base', { equipements: [NUISIBLES] }));
  out.push(def('dechets', 'Local déchets', 'dechets', 'grise', 'aval', B.dechets, 'surface de base', { equipements: ['Contenants identifiés', NUISIBLES] }));
  const postes = Math.round(p.personnel.postesAdmin);
  if (postes > 0) out.push(def('bureaux', 'Bureaux', 'bureaux', 'grise', 'aval', postes * H.bureauParPoste, `${postes} poste(s) × ${fr(H.bureauParPoste)} m²`));
  out.push(def('pause', 'Salle de pause', 'pause', 'grise', 'aval', Math.max(H.pauseMin, eqMax * H.pauseParPersonne),
    `${eqMax} pers. × ${fr(H.pauseParPersonne)} m² (min. ${fr(H.pauseMin)} m²)`));

  // ---------- Locaux ajoutés ----------
  for (const a of p.locauxAjoutes) out.push(def(a.id, a.nom, 'ajoute', a.zone, a.bande, a.surface, 'local ajouté manuellement'));

  // ---------- Surcharges manuelles ----------
  const supprimes: Plan['supprimes'] = [];
  const locaux = out.flatMap((d) => {
    const s = p.surcharges[d.id];
    if (!s) return [d];
    if (s.supprime) {
      supprimes.push({ id: d.id, nom: s.nom || d.nom, type: d.type, justification: s.justification?.trim() || '' });
      return [];
    }
    const r = { ...d };
    if (s.nom) r.nom = s.nom;
    if (s.surface != null && s.surface > 0) {
      r.requis = r1(s.surface);
      r.impose = true;
      r.formule = `surface imposée (formule : ${d.formule})`;
    }
    return [r];
  });

  return { locaux, supprimes, zonesActives };
}
