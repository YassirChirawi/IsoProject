// Check-list de conformité du plan : 16 points ISO 22716, 11 points de conception,
// d'ingénierie ou de sécurité. Fonction pure, recalculée à chaque modification.
import { CLIENT, CONCEPTION, INGENIERIE, SECURITE, iso, type Origine } from '../config/origines';
import { FAUX_PLAFOND, LAVE_MAINS } from './programme';
import { estProduction, murCommun } from './portes';
import { facadesTouchees } from './agencement';
import type { Bande, Local, LocalType, Plan, PointControle, Statut } from './types';

const fr = (v: number, d = 1) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const RANG: Record<Bande, number> = { amont: 0, interface: 1, production: 2, aval: 3 };

/** Hypothèses critiques : tant qu'elles sont ouvertes, les points qui en dépendent sont « À vérifier ». */
export const HYPOTHESES_CRITIQUES: Record<string, string> = {
  'batiment.dimensions': 'dimensions du bâtiment',
  'batiment.facades': 'usages des façades',
  'batiment.fauxPlafond': 'hauteur du faux plafond',
  personnel: 'effectif et répartition du personnel',
  'lignes.machines': 'machines et encombrements',
  stockage: 'capacités de stockage',
};
const GEO = ['batiment.dimensions'];
export const DEPENDANCES: Record<number, string[]> = {
  2: ['batiment.dimensions', 'personnel', 'lignes.machines', 'stockage'],
  3: [...GEO, 'batiment.facades'],
  4: ['personnel', ...GEO],
  10: ['lignes.machines'],
  12: [...GEO, 'batiment.facades'],
  15: ['batiment.fauxPlafond'],
  16: ['lignes.machines', ...GEO],
  17: GEO, 18: GEO, 19: GEO, 20: GEO, 21: GEO, 22: GEO, 23: GEO,
  24: ['batiment.facades'], 25: ['batiment.facades'], 26: ['batiment.facades'], 27: ['batiment.facades'],
  28: [...GEO, 'lignes.machines', 'stockage'],
};

export function checklist(plan: Plan): PointControle[] {
  const { locaux, portes, trajets, projet: p } = plan;
  const de = (t: LocalType) => locaux.filter((l) => l.type === t);
  const un = (t: LocalType) => de(t)[0];
  const parId = new Map(locaux.map((l) => [l.id, l]));
  const porteEntre = (a: string, b: string) => portes.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  const voisinsPortes = (id: string) => portes.filter((x) => x.a === id || x.b === id).map((x) => (x.a === id ? x.b : x.a));
  const kindDe = (id: string) => plan.couloirs.find((c) => c.id === id)?.kind;
  const prod = locaux.filter((l) => estProduction(l));
  const zones = [...new Set(prod.map((l) => l.zone))].filter((z): z is 'blanche' | 'seche' => z !== 'grise');
  const lignes = p.lignes.filter((l) => l.active);
  const out: PointControle[] = [];

  const supp = (...ts: LocalType[]) => plan.supprimes.filter((s) => ts.includes(s.type));
  const motifSupp = (ts: LocalType[]) =>
    supp(...ts).map((s) => `Local « ${s.nom} » supprimé manuellement — justification : ${s.justification || '(aucune justification saisie)'}`);

  const point = (num: number, titre: string, origine: Origine, f: () => { statut: Statut; detail: string; causes?: string[] }, requis: LocalType[] = []) => {
    const r = f();
    const sup = motifSupp(requis);
    if (sup.length && r.statut !== 'nonApplicable') out.push({ num, titre, origine, statut: 'aCorriger', detail: r.detail, causes: [...sup, ...(r.causes ?? [])] });
    else out.push({ num, titre, origine, statut: r.statut, detail: r.detail, causes: r.causes ?? [] });
  };
  const ok = (detail: string) => ({ statut: 'conforme' as const, detail });
  const ko = (detail: string, causes: string[] = []) => ({ statut: 'aCorriger' as const, detail, causes });
  const na = (detail: string) => ({ statut: 'nonApplicable' as const, detail });

  if (!locaux.length) {
    return [{ num: 0, titre: 'Aucune ligne de production active', origine: CONCEPTION, statut: 'nonApplicable', detail: 'Activez au moins une ligne pour générer le plan.', causes: [] }];
  }

  // ---------------- Points ISO 22716 ----------------
  point(1, 'Zones séparées ou délimitées : stockage, production, contrôle qualité, annexes, lavage, sanitaires', iso('4.2'), () => {
    const manque = [
      ['stockage', de('magasinMP').length + de('magasinPF').length > 0],
      ['production', prod.length > 0],
      ['contrôle qualité', !!un('laboCQ')],
      ['annexes (vestiaires, pause)', de('vestiaire').length + de('pause').length > 0],
      ['lavage', !!un('laverie')],
      ['sanitaires', !!un('sanitaires')],
    ].filter(([, v]) => !v).map(([k]) => String(k));
    return manque.length ? ko('Zones manquantes', manque) : ok('Chaque fonction dispose de locaux distincts.');
  }, ['magasinMP', 'magasinPF', 'laboCQ', 'laverie', 'sanitaires', 'vestiaire']);

  point(2, 'Surfaces suffisantes et réserve de circulation respectée', iso('4.3'), () => {
    const sous = locaux.filter((l) => l.alloue < l.requis * 0.99);
    const pctCirc = (plan.circulationAllouee / plan.surface) * 100;
    const causes: string[] = [];
    if (plan.depassement) causes.push(`Déficit de ${fr(plan.deficit)} m² : ${fr(plan.totalRequis)} m² requis pour ${fr(plan.disponible)} m² disponibles hors réserve de circulation`);
    if (plan.circulationAllouee < plan.reserveRequise - 0.05) causes.push(`Circulations ${fr(plan.circulationAllouee)} m² (${fr(pctCirc)} %) < réserve ${fr(plan.reserveRequise)} m²`);
    sous.forEach((l) => causes.push(`${l.nom} : ${fr(l.alloue)} m² alloués pour ${fr(l.requis)} m² requis`));
    return causes.length ? ko('Surface insuffisante', causes)
      : ok(`${fr(plan.totalRequis)} m² requis pour ${fr(plan.disponible)} m² disponibles ; circulations ${fr(plan.circulationAllouee)} m² (${fr(pctCirc)} %).`);
  });

  point(3, 'Flux de matières, produits et personnel définis, sans croisement entre flux incompatibles', iso('4.4'), () => {
    const incomplets = trajets.filter((t) => !t.complet).map((t) => `Flux non tracé : ${t.libelle}`);
    const crois = plan.croisements.map((c) => `Croisement ${c.nature === 'local' ? 'dans' : c.nature === 'troncon' ? 'sur' : 'en'} ${c.lieu} : ${c.a} × ${c.b}`);
    const tmp = plan.partagesTemporels.length;
    return incomplets.length || crois.length ? ko('Flux à revoir', [...incomplets, ...crois])
      : ok(`${trajets.length} trajets définis, aucun croisement incompatible.${tmp ? ` ${tmp} partage(s) de circulation avec séparation dans le temps (choix de conception).` : ''}`);
  });

  point(4, 'Sanitaires et vestiaires distincts de la production, accessibles, sans ouverture directe sur elle', iso('4.6'), () => {
    const ann = [...de('sanitaires'), ...de('vestiaire')];
    if (!ann.length) return ko('Sanitaires ou vestiaires absents');
    const ouvre = ann.filter((a) => voisinsPortes(a.id).some((v) => estProduction(parId.get(v))));
    const acc = trajets.filter((t) => t.type === 'personnel' && t.id.startsWith('personnel-')).every((t) => t.complet);
    if (ouvre.length) return ko('Ouverture directe sur la production', ouvre.map((a) => a.nom));
    if (!acc) return ko('Production inaccessible depuis les vestiaires');
    return ok('Annexes hors production, reliées aux sas par la circulation du personnel.');
  }, ['sanitaires', 'vestiaire']);

  point(5, 'Lave-mains aux entrées de production et dans les sanitaires', iso('3.5.1.2'), () => {
    const cibles = [...de('sasPersonnel'), ...de('sanitaires')];
    if (!cibles.length) return ko('Ni sas personnel ni sanitaires');
    const sans = cibles.filter((l) => !l.equipements.includes(LAVE_MAINS));
    return sans.length ? ko('Lave-mains manquant', sans.map((l) => l.nom)) : ok(`Lave-mains prévus : ${cibles.map((l) => l.nom).join(', ')}.`);
  }, ['sasPersonnel', 'sanitaires']);

  point(6, 'Salle de pause hors des zones de production, de contrôle et de stockage', iso('3.5.1.4'), () => {
    const pause = un('pause');
    if (!pause) return ko('Salle de pause absente');
    const interdits: LocalType[] = ['laboCQ', 'magasinMP', 'magasinAC', 'magasinPF', 'quarantaine', 'enAttente', 'refuses'];
    const v = voisinsPortes(pause.id).map((id) => parId.get(id)).filter((l): l is Local => !!l && (estProduction(l) || interdits.includes(l.type)));
    return v.length ? ko('Ouverture vers une zone interdite', v.map((l) => l.nom)) : ok('Salle de pause en zone aval, sans ouverture sur production, contrôle ou stockage.');
  }, ['pause']);

  point(7, 'Emplacements distincts pour les matières en quarantaine et refusées', iso('6.6.6'), () =>
    un('quarantaine') && un('refuses') ? ok('Quarantaine et local des refusés distincts.') : ko('Emplacement manquant'), ['quarantaine', 'refuses']);

  point(8, 'Emplacements distincts pour les produits finis libérés, en attente et refusés', iso('8.3.3'), () =>
    un('magasinPF') && un('enAttente') && un('refuses') ? ok('Magasin produits finis, attente de libération et refusés distincts.') : ko('Emplacement manquant'),
  ['magasinPF', 'enAttente', 'refuses']);

  point(9, 'Zone définie pour les retours et zone sécurisée pour les produits rappelés', iso('8.5', '14.3.4'), () => {
    const r = un('refuses');
    return r ? ok(`${r.nom} : ${r.equipements.join(', ') || 'zone dédiée'}.`) : ko('Local refusés, retours et rappels absent');
  }, ['refuses']);

  point(10, 'Zone définie pour le stockage du vrac', iso('7.2.6'), () => {
    const besoin = lignes.some((l) => l.locaux.some((x) => x.role === 'stockageVrac'));
    if (!besoin && !supp('stockageVrac').length) return na('Aucune ligne active ne demande de stockage vrac.');
    return de('stockageVrac').length ? ok(de('stockageVrac').map((l) => l.nom).join(', ')) : ko('Stockage vrac absent');
  }, ['stockageVrac']);

  point(11, 'Zone désignée pour les échantillons conservés', iso('9.8'), () =>
    un('echantillotheque') ? ok('Échantillothèque prévue.') : ko('Échantillothèque absente'), ['echantillotheque']);

  point(12, 'Flux des déchets sans traversée de la production ni du laboratoire', iso('11.3'), () => {
    if (!un('dechets')) return ko('Local déchets absent');
    const ts = trajets.filter((t) => t.type === 'dechets');
    if (!ts.length) return ko('Aucun flux de déchets tracé');
    const mauvais = ts.filter((t) => !t.complet || t.chemin.slice(1).some((id) => estProduction(parId.get(id)) || parId.get(id)?.type === 'laboCQ'));
    return mauvais.length ? ko('Flux de déchets à revoir', mauvais.map((t) => t.libelle)) : ok('Les déchets sortent de la production par la circulation aval jusqu’au local déchets.');
  }, ['dechets']);

  point(13, 'Matières produites sur site soumises à réception, statut et libération avant usage', iso('6.4', '6.5'), () => {
    const acts = de('activite');
    if (!acts.length) return na('Aucune activité amont active.');
    const ts = trajets.filter((t) => t.type === 'matieresSite');
    const mauvais = ts.filter((t) => !t.complet || t.chemin[t.chemin.length - 1] !== 'quarantaine').map((t) => t.libelle);
    const lien = acts.filter((a) => voisinsPortes(a.id).some((v) => estProduction(parId.get(v)))).map((a) => `${a.nom} communique avec la production`);
    return mauvais.length || lien.length ? ko('Parcours à revoir', [...mauvais, ...lien]) : ok('Les matières produites sur site rejoignent la quarantaine avant libération CQ.');
  }, ['quarantaine']);

  point(14, 'Local technique de l’eau purifiée présent si une ligne utilise de l’eau', iso('6.8'), () => {
    const eau = lignes.filter((l) => l.particularites.includes('eau'));
    if (!eau.length) return na('Aucune ligne active n’utilise d’eau en formule.');
    return un('localTechnique') ? ok(`Eau utilisée par : ${eau.map((l) => l.nom).join(', ')}.`) : ko('Local technique eau purifiée absent');
  }, ['localTechnique']);

  point(15, 'Réseaux en hauteur masqués par un faux plafond technique dans les zones de production', iso('4.9.3'), () => {
    const sans = prod.filter((l) => !l.equipements.includes(FAUX_PLAFOND));
    return sans.length ? ko(`Faux plafond non prévu (hauteur ${fr(p.batiment.fauxPlafond)} m / bâtiment ${fr(p.batiment.hauteur)} m)`, sans.map((l) => l.nom))
      : ok(`Faux plafond technique à ${fr(p.batiment.fauxPlafond)} m sous un bâtiment de ${fr(p.batiment.hauteur)} m.`);
  });

  point(16, 'Équipements de production avec dégagement suffisant pour le nettoyage et la maintenance', iso('5.3.3'), () => {
    const avecM = locaux.filter((l) => l.machines.length);
    if (!avecM.length) return na('Aucune machine déclarée.');
    const k = p.hypotheses.ratioDegagement;
    const sous = avecM.filter((l) => l.alloue < k * l.machines.reduce((s, m) => s + m.surface * (m.quantite ?? 1), 0));
    return sous.length ? ko(`Surface < ${fr(k)} × emprise des machines`, sous.map((l) => l.nom)) : ok(`Chaque local dispose d’au moins ${fr(k)} fois l’emprise de ses machines.`);
  });

  // ---------------- Conception, ingénierie, sécurité ----------------
  point(17, 'Marche en avant respectée : aucune matière ne revient en arrière', CLIENT, () => {
    const types = ['matieres', 'articles', 'produitsFinis', 'matieresSite'];
    const retours: string[] = [];
    for (const t of trajets.filter((t) => types.includes(t.type))) {
      let r = -1;
      for (const id of t.chemin) {
        const l = parId.get(id);
        if (!l || l.type === 'laverie') continue;
        const v = RANG[l.bande];
        if (v < r) { retours.push(`${t.libelle} : retour vers ${l.nom}`); break; }
        r = Math.max(r, v);
      }
    }
    return retours.length ? ko('Retour en arrière', retours) : ok(`Mode ${plan.mode === 'U' ? 'en U' : 'linéaire'} : amont → interface → production → aval.`);
  });

  point(18, 'Sas personnel et sas matières pour chaque zone de production active', CONCEPTION, () => {
    if (!zones.length) return na('Aucune zone de production.');
    const causes: string[] = [];
    for (const z of zones) for (const t of ['sasPersonnel', 'sasMatieres'] as const) {
      const s = locaux.find((l) => l.type === t && l.zoneDesservie === z);
      const nom = `${t === 'sasPersonnel' ? 'Sas personnel' : 'Sas matières'} ${z === 'blanche' ? 'Blanche' : 'Sèche'}`;
      if (!s) causes.push(`${nom} absent`);
      else if (!voisinsPortes(s.id).some((v) => parId.get(v)?.zone === z && estProduction(parId.get(v)))) causes.push(`${nom} sans porte vers sa zone`);
      else if (!voisinsPortes(s.id).some((v) => kindDe(v))) causes.push(`${nom} sans porte vers une circulation`);
    }
    return causes.length ? ko('Sas à revoir', causes) : ok(`Zones desservies : ${zones.map((z) => (z === 'blanche' ? 'Blanche' : 'Sèche')).join(', ')}.`);
  }, ['sasPersonnel', 'sasMatieres']);

  point(19, 'Centrale de pesée en interface, contiguë aux sas matières', CONCEPTION, () => {
    const pe = un('pesee');
    if (!pe) return ko('Centrale de pesée absente');
    const sans = de('sasMatieres').filter((s) => !porteEntre(s.id, pe.id)).map((s) => `${s.nom} non contigu`);
    return pe.bande !== 'interface' || sans.length ? ko('Position à revoir', sans) : ok('Pesée entre les sas matières et la production.');
  }, ['pesee']);

  point(20, 'Laverie avec entrée sale et sortie propre', CONCEPTION, () => {
    const lv = un('laverie');
    if (!lv) return ko('Laverie absente');
    const v = voisinsPortes(lv.id);
    const sale = v.some((id) => kindDe(id) === 'ca');
    const propre = v.some((id) => estProduction(parId.get(id)));
    return sale && propre ? ok('Entrée sale depuis la circulation aval, sortie propre vers la production.') : ko('Portes de la laverie à revoir', [!sale ? 'pas d’entrée sale' : '', !propre ? 'pas de sortie propre' : ''].filter(Boolean));
  }, ['laverie']);

  point(21, 'Laboratoire CQ accessible sans traverser la production', CONCEPTION, () => {
    const lab = un('laboCQ');
    if (!lab) return ko('Laboratoire CQ absent');
    return voisinsPortes(lab.id).some((v) => kindDe(v) === 'cm' || kindDe(v) === 'cp') ? ok('Accès par la circulation amont.') : ko('Laboratoire sans accès par une circulation');
  }, ['laboCQ']);

  point(22, 'Conditionnement primaire contigu aux fabrications de sa zone', CONCEPTION, () => {
    const cps = de('condPrimaire');
    if (!cps.length && !supp('condPrimaire').length) return na('Aucune ligne active ne demande de conditionnement primaire.');
    const causes: string[] = [];
    for (const c of cps) for (const f of prod.filter((l) => l.zone === c.zone && l.type === 'fabrication'))
      if (!murCommun(c, f)) causes.push(`${c.nom} non contigu à ${f.nom}`);
    return causes.length ? ko('Contiguïté à revoir', causes) : ok(cps.map((c) => c.nom).join(', '));
  }, ['condPrimaire']);

  point(23, 'Local poudres confiné, en dépression, sans communication directe avec la zone Blanche', INGENIERIE, () => {
    const pd = de('poudres');
    if (!pd.length) return na('Aucune ligne poudres active.');
    const causes: string[] = [];
    for (const l of pd) {
      if (l.pression !== 'depression') causes.push(`${l.nom} non en dépression`);
      voisinsPortes(l.id).map((v) => parId.get(v)).filter((v) => v?.zone === 'blanche').forEach((v) => causes.push(`${l.nom} communique avec ${v!.nom}`));
    }
    return causes.length ? ko('Confinement à revoir', causes) : ok(`Dépression visée ${fr(p.hypotheses.pressionPoudres, 0)} Pa, HR ≤ ${fr(p.hypotheses.hrPoudres, 0)} %.`);
  }, ['poudres']);

  point(24, 'Local déchets avec sortie extérieure directe', CONCEPTION, () => {
    const d = un('dechets');
    if (!d) return ko('Local déchets absent');
    const a = plan.acces.find((x) => x.usage === 'sortieDechets');
    return a ? ok(`Sortie directe façade ${a.facade}.`) : ko('Aucune façade autorisée pour la sortie des déchets');
  }, ['dechets']);

  point(25, 'Local technique avec accès maintenance extérieur', CONCEPTION, () => {
    const lt = un('localTechnique');
    if (!lt) return ko('Local technique absent');
    const a = plan.acces.find((x) => x.usage === 'maintenance');
    return a ? ok(`Accès maintenance façade ${a.facade}.`) : ko('Aucune façade autorisée pour l’accès maintenance');
  }, ['localTechnique']);

  point(26, 'Locaux à façade obligatoire placés sur des façades autorisées', CONCEPTION, () => {
    const al = plan.alertes.filter((a) => a.code === 'facade').map((a) => a.message);
    return al.length ? ko('Façades à revoir', al) : ok('Quai, expédition, déchets, local technique et entrée du personnel sur des façades autorisées.');
  });

  point(27, 'Stockage séparé et ventilé des produits dangereux', SECURITE, () => {
    const dg = un('dangereux');
    if (!dg && !supp('dangereux').length) return na('Aucun produit corrosif ni inflammable.');
    if (!dg) return ko('Stockage dangereux absent');
    return facadesTouchees(dg, plan.L, plan.W).some((f) => p.batiment.facades[f].accessible)
      ? ok(`${dg.nom} en façade, ventilation dédiée.`) : ko('Stockage dangereux sans façade accessible pour la ventilation');
  }, ['dangereux']);

  point(28, 'Proportions des locaux : largeur visée ≥ ' + fr(p.hypotheses.largeurMinLocal) + ' m et élancement ≤ ' + fr(p.hypotheses.ratioMax, 0) + ' (moyen pour § 4.3 et § 5.3.3)', INGENIERIE, () => {
    const av = locaux.filter((l) => l.avertissements.length);
    if (!av.length) return ok('Tous les locaux respectent la largeur minimale et l’élancement visés.');
    const graves = av.filter((l) => Math.min(l.w, l.h) < 1.8 && l.type !== 'sasPersonnel' && l.type !== 'sasMatieres');
    const causes = av.map((l) => `${l.nom} (${fr(Math.min(l.w, l.h), 2)} × ${fr(Math.max(l.w, l.h), 2)} m) : ${l.avertissements.join(' ; ')}`);
    return graves.length
      ? ko(`${av.length} local(aux) hors proportions, dont ${graves.length} de moins de 1,80 m de large`, causes)
      : { statut: 'aVerifier' as const, detail: `${av.length} local(aux) un peu étroits ou allongés : implantation à vérifier.`, causes };
  });

  // Hypothèses critiques non confirmées : un point qui en dépend ne peut pas être déclaré conforme.
  const ouvertes = (cles: string[]) => cles.filter((k) => Object.entries(p.statuts).some(([c, s]) => s === 'hypothese' && (c === k || c.startsWith(`${k}.`))));
  for (const pc of out) {
    if (pc.statut !== 'conforme') continue;
    const h = ouvertes(DEPENDANCES[pc.num] ?? []);
    if (h.length) {
      pc.statut = 'aVerifier';
      pc.causes = [`Sous réserve de confirmer : ${h.map((k) => HYPOTHESES_CRITIQUES[k]).join(', ')}.`, ...pc.causes];
    }
  }

  // Plan impossible : aucun point qui dépend de la géométrie ne peut être déclaré conforme.
  if (!plan.faisabilite.possible) {
    const GEOMETRIE = [3, 4, 6, 12, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28];
    const motif = 'Plan non valide : contraintes dures non satisfaites (voir l’état d’impossibilité).';
    for (const pc of out) {
      if (pc.num === 2) {
        pc.statut = 'aCorriger';
        pc.causes = [...plan.faisabilite.contraintes.map((c) => `${c.libelle} — ${c.detail}`), ...pc.causes.filter((c) => !c.startsWith('Déficit'))];
      } else if (GEOMETRIE.includes(pc.num) && pc.statut !== 'nonApplicable') {
        pc.statut = 'aVerifier';
        pc.detail = motif;
        pc.causes = pc.causes.filter((c) => c.startsWith('Local « ') || c.startsWith('Sous réserve'));
      }
    }
  }
  return out;
}

export const estIso = (pc: PointControle) => pc.origine.type === 'iso';

/** État global honnête : tient compte des points à corriger, à vérifier et des hypothèses ouvertes. */
export function resumeConformite(points: PointControle[], projet: { statuts: Record<string, string> }) {
  const n = (s: PointControle['statut']) => points.filter((p) => p.statut === s).length;
  const h = Object.values(projet.statuts).filter((s) => s === 'hypothese').length;
  const [c, k, v, na] = [n('conforme'), n('aCorriger'), n('aVerifier'), n('nonApplicable')];
  const etat: 'conforme' | 'reserve' | 'aCorriger' = k > 0 ? 'aCorriger' : v > 0 || h > 0 ? 'reserve' : 'conforme';
  const libelle = k > 0
    ? `${k} point${k > 1 ? 's' : ''} à corriger${v ? `, ${v} à vérifier` : ''}${h ? ` — ${h} hypothèse${h > 1 ? 's' : ''} à confirmer` : ''}`
    : v > 0 || h > 0
      ? `Conforme sous réserve de ${h} hypothèse${h > 1 ? 's' : ''} à confirmer (${v} point${v > 1 ? 's' : ''} à vérifier)`
      : 'Conforme';
  return { etat, libelle, conformes: c, aCorriger: k, aVerifier: v, nonApplicables: na, hypotheses: h };
}
