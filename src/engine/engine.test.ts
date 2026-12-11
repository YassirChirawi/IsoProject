import { describe, expect, it } from 'vitest';
import { PARAGRAPHES_ISO } from '../config/origines';
import { activiteDepuisType, ligneDepuisType, projetDemo, projetVierge } from '../demo/demo';
import { BIBLIOTHEQUE_DEFAUT } from '../library/defaut';
import type { LigneType, Projet } from '../schema/projet';
import { checklist, genererPlan } from './index';
import { resumeConformite } from './checklist';
import type { Plan, Rect } from './types';

const pt = (plan: Plan, n: number) => checklist(plan).find((p) => p.num === n)!;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const confirmer = (p: Projet) => { p.statuts = Object.fromEntries(Object.keys(p.statuts).map((k) => [k, 'confirme' as const])); return p; };

function chevauchements(plan: Plan): string[] {
  const rs: (Rect & { id: string })[] = [...plan.locaux, ...plan.couloirs];
  const out: string[] = [];
  for (let i = 0; i < rs.length; i++)
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 0.01 && oy > 0.01) out.push(`${a.id} / ${b.id}`);
    }
  return out;
}
const dansBatiment = (plan: Plan) =>
  [...plan.locaux, ...plan.couloirs].every((r) => r.x > -0.01 && r.y > -0.01 && r.x + r.w < plan.L + 0.01 && r.y + r.h < plan.W + 0.01);

describe('Projet de démonstration', () => {
  const plan = genererPlan(projetDemo());
  it('tient dans 534,6 m² sans chevauchement', () => {
    expect(plan.surface).toBeCloseTo(534.6, 1);
    expect(plan.depassement).toBe(false);
    expect(chevauchements(plan)).toEqual([]);
    expect(dansBatiment(plan)).toBe(true);
    const somme = [...plan.locaux, ...plan.couloirs].reduce((s, r) => s + r.w * r.h, 0);
    expect(somme).toBeLessThanOrEqual(plan.surface + 0.05);
  });
  it('réserve de circulation ≥ 15 %', () => {
    expect(plan.circulationAllouee / plan.surface).toBeGreaterThanOrEqual(0.15);
  });
  it('hypothèses critiques ouvertes : les points qui en dépendent sont « À vérifier », jamais Conformes', () => {
    const cl = checklist(plan);
    expect(cl).toHaveLength(28);
    expect(cl.filter((p) => p.origine.type === 'iso')).toHaveLength(16);
    expect(cl.filter((p) => p.num <= 27 && p.statut === 'aCorriger')).toEqual([]);
    for (const n of [2, 3, 17, 18, 26]) {
      expect(pt(plan, n).statut).toBe('aVerifier');
      expect(pt(plan, n).causes[0]).toMatch(/Sous réserve de confirmer/);
    }
    expect(pt(plan, 1).statut).toBe('conforme'); // ne dépend d'aucune hypothèse critique
    const r = resumeConformite(cl, plan.projet);
    expect(r.libelle).toMatch(/19 hypothèses/);
  });
  it('hypothèses confirmées : les 27 points de la spécification sont Conformes ; point 28 signale les locaux étroits', () => {
    const p = projetDemo();
    p.statuts = Object.fromEntries(Object.keys(p.statuts).map((k) => [k, 'confirme' as const]));
    const cl = checklist(genererPlan(p));
    expect(cl.filter((x) => x.num <= 27 && x.statut !== 'conforme').map((x) => `${x.num} ${x.statut} ${x.causes.join(';')}`)).toEqual([]);
    const p28 = cl.find((x) => x.num === 28)!;
    expect(p28.origine.type).toBe('ingenierie');
    if (p28.statut !== 'conforme') expect(p28.causes.length).toBeGreaterThan(0);
  });
  it('plan linéaire avec les accès attendus', () => {
    expect(plan.mode).toBe('lineaire');
    const f = Object.fromEntries(plan.acces.map((a) => [a.usage, a.facade]));
    expect(f).toMatchObject({ reception: 'ouest', expedition: 'est', entreePersonnel: 'nord', sortieDechets: 'sud', maintenance: 'sud' });
  });
  it('déterministe : deux générations identiques', () => {
    expect(JSON.stringify(genererPlan(projetDemo()))).toBe(JSON.stringify(plan));
  });
});

describe('Variantes de la démonstration', () => {
  it('240 m² : dépassement, déficit affiché, point 2 À corriger', () => {
    const p = projetDemo();
    p.batiment.longueur = 16; p.batiment.largeur = 15;
    const plan = genererPlan(p);
    expect(plan.surface).toBe(240);
    expect(plan.depassement).toBe(true);
    expect(plan.deficit).toBeGreaterThan(150);
    expect(chevauchements(plan)).toEqual([]);
    const p2 = pt(plan, 2);
    expect(p2.statut).toBe('aCorriger');
    expect(p2.causes[0]).toMatch(/Déficit de .* m²/);
  });

  it('sans la ligne poudres : point 23 Non applicable, local poudres absent', () => {
    const p = projetDemo();
    p.lignes.find((l) => l.typeId === 'poudres')!.active = false;
    const plan = genererPlan(p);
    expect(plan.locaux.some((l) => l.type === 'poudres')).toBe(false);
    expect(pt(plan, 23).statut).toBe('nonApplicable');
  });

  it('réception et expédition sur la même façade : plan en U, point 3 Conforme', () => {
    const p = projetDemo();
    p.batiment.facadeExpedition = 'ouest';
    p.batiment.facades.ouest.usages = ['reception', 'expedition'];
    const plan = genererPlan(p);
    expect(plan.mode).toBe('U');
    expect(chevauchements(plan)).toEqual([]);
    expect(dansBatiment(plan)).toBe(true);
    expect(plan.croisements).toEqual([]);
    // Sur 534,6 m², le plan en U demande plus de circulations : soit il tient (point 3
    // conforme), soit il est refusé proprement, contraintes et leviers à l'appui.
    if (plan.faisabilite.possible) expect(pt(plan, 3).statut).toBe('conforme');
    else {
      expect(plan.faisabilite.contraintes[0].code).toBe('surface');
      expect(plan.faisabilite.leviers.some((l) => /façades opposées/.test(l))).toBe(true);
      expect(pt(plan, 3).statut).toBe('aVerifier');
    }
  });

  it('réception et expédition sur façades adjacentes : plan en U, sans chevauchement, défauts signalés', () => {
    const p = projetDemo();
    p.batiment.facadeExpedition = 'sud';
    p.batiment.facades.sud.usages = ['expedition', 'sortieDechets', 'maintenance'];
    const plan = genererPlan(p);
    expect(plan.mode).toBe('U');
    expect(chevauchements(plan)).toEqual([]);
    expect(dansBatiment(plan)).toBe(true);
    // tout flux non tracé ou croisement est signalé au point 3
    const incomplet = plan.trajets.some((t) => !t.complet) || plan.croisements.length > 0;
    if (plan.faisabilite.possible) expect(pt(plan, 3).statut).toBe(incomplet ? 'aCorriger' : 'conforme');
    else expect(plan.faisabilite.contraintes.length).toBeGreaterThan(0);
  });

  it('façades Nord et Sud mitoyennes : le moteur signale le point 26', () => {
    const p = projetDemo();
    p.batiment.facades.nord.accessible = false;
    p.batiment.facades.sud.accessible = false;
    const plan = genererPlan(p);
    const p26 = pt(plan, 26);
    expect(p26.statut).toBe('aCorriger');
    expect(p26.causes.length).toBeGreaterThan(0);
  });

  it('façade Nord mitoyenne, entrée du personnel autorisée au Sud : le moteur replace les locaux', () => {
    const p = projetDemo();
    p.batiment.facades.nord.accessible = false;
    p.batiment.facades.sud.usages = ['sortieDechets', 'maintenance', 'entreePersonnel'];
    const plan = genererPlan(confirmer(p));
    expect(plan.acces.find((a) => a.usage === 'entreePersonnel')?.facade).toBe('sud');
    expect(pt(plan, 26).statut).toBe('conforme');
    expect(pt(plan, 3).statut).toBe('conforme');
  });

  it('suppression manuelle de l’échantillothèque : point 11 À corriger avec la justification', () => {
    const p = projetDemo();
    p.surcharges.echantillotheque = { supprime: true, justification: 'Échantillons conservés chez le sous-traitant' };
    const plan = genererPlan(p);
    const p11 = pt(plan, 11);
    expect(plan.locaux.some((l) => l.id === 'echantillotheque')).toBe(false);
    expect(p11.statut).toBe('aCorriger');
    expect(p11.causes.join(' ')).toContain('Échantillons conservés chez le sous-traitant');
  });

  it('surface imposée : prime sur la formule et est signalée', () => {
    const p = projetDemo();
    p.surcharges.laboCQ = { surface: 20 };
    const l = genererPlan(p).locaux.find((x) => x.id === 'laboCQ')!;
    expect(l.requis).toBe(20);
    expect(l.impose).toBe(true);
  });
});

describe('Projet vierge : une ligne anhydres, 4 personnes', () => {
  const p = confirmer(projetVierge());
  p.lignes.find((l) => l.typeId === 'anhydres')!.active = true;
  const plan = genererPlan(p);
  it('plan cohérent, seuls les locaux nécessaires', () => {
    const types = new Set(plan.locaux.map((l) => l.type));
    for (const t of ['poudres', 'cure', 'dangereux', 'stockageVrac', 'activite'] as const) expect(types.has(t)).toBe(false);
    expect(plan.locaux.some((l) => l.zone === 'seche')).toBe(false);
    expect(plan.locaux.filter((l) => l.type === 'sasPersonnel')).toHaveLength(1);
    expect(chevauchements(plan)).toEqual([]);
    expect(dansBatiment(plan)).toBe(true);
  });
  it('points sans objet en Non applicable', () => {
    for (const n of [10, 13, 14, 23, 27]) expect(pt(plan, n).statut).toBe('nonApplicable');
    expect(pt(plan, 3).statut).toBe('conforme');
  });
  it('aucune ligne active : plan vide', () => {
    expect(genererPlan(projetVierge()).mode).toBe('vide');
  });
});

describe('Bibliothèque', () => {
  it('un type de ligne personnalisé est utilisable dans un nouveau projet', () => {
    const bib = clone(BIBLIOTHEQUE_DEFAUT);
    const perso: LigneType = {
      id: 'serums', nom: 'Sérums', description: '', zone: 'blanche', risque: 'eleve', particularites: ['eau'],
      locaux: [{ role: 'fabrication', nom: 'Fabrication sérums' }, { role: 'condPrimaire', nom: 'Conditionnement primaire' }],
      machines: [{ id: 'se-1', nom: 'Mélangeur', surface: 2, quantite: 1, hauteur: 1.5, local: 'fabrication' }],
    };
    bib.lignes.push(perso);
    const p: Projet = projetVierge(bib);
    p.lignes.find((l) => l.typeId === 'serums')!.active = true;
    const plan = genererPlan(p);
    expect(plan.locaux.some((l) => l.nom === 'Fabrication sérums')).toBe(true);
    expect(pt(plan, 14).statut).toBe('conforme');
  });
  it('les projets gardent une copie : modifier la bibliothèque ne change pas le projet', () => {
    const bib = clone(BIBLIOTHEQUE_DEFAUT);
    const p = projetDemo(bib);
    bib.lignes[0].machines[0].surface = 99;
    expect(p.lignes[0].machines[0].surface).toBe(4);
    expect(activiteDepuisType(bib.activites[0]).machines).not.toBe(bib.activites[0].machines);
    expect(ligneDepuisType(bib.lignes[0]).machines[0].surface).toBe(99);
  });
});

describe('Traçabilité ISO', () => {
  it('tout point ISO cite un paragraphe autorisé', () => {
    const autorises = new Set<string>(PARAGRAPHES_ISO);
    for (const pc of checklist(genererPlan(projetDemo())))
      if (pc.origine.type === 'iso') for (const par of pc.origine.paragraphes) expect(autorises.has(par)).toBe(true);
  });
});

describe('Exigences', () => {
  it('chaque exigence a une origine et tout badge ISO cite un paragraphe autorisé', async () => {
    const { EXIGENCES, exigencesDuLocal } = await import('../library/exigences');
    const autorises = new Set<string>(PARAGRAPHES_ISO);
    for (const e of EXIGENCES) {
      expect(e.origine).toBeDefined();
      if (e.origine.type === 'iso') {
        expect(e.origine.paragraphes.length).toBeGreaterThan(0);
        for (const par of e.origine.paragraphes) expect(autorises.has(par)).toBe(true);
      }
    }
    const plan = genererPlan(projetDemo());
    for (const l of plan.locaux) expect(exigencesDuLocal(l).length).toBeGreaterThan(0);
    // filtre « ISO seulement »
    const fab = plan.locaux.find((l) => l.type === 'fabrication')!;
    const iso = exigencesDuLocal(fab).filter((e) => e.origine.type === 'iso');
    expect(iso.length).toBeGreaterThan(5);
    expect(exigencesDuLocal(fab).length).toBeGreaterThan(iso.length);
  });
});

describe('Déterminisme', () => {
  const geo = (pl: Plan) => [...pl.locaux, ...pl.couloirs].map((l) => `${l.id}:${l.x},${l.y},${l.w},${l.h}`).join('|');
  it('10 générations avec les mêmes entrées : coordonnées de tous les locaux identiques', () => {
    const ref = genererPlan(projetDemo());
    for (let i = 0; i < 10; i++) {
      const pl = genererPlan(projetDemo());
      expect(geo(pl)).toBe(geo(ref));
      expect(JSON.stringify(pl.trajets)).toBe(JSON.stringify(ref.trajets));
    }
  });
  it('l’ordre des listes saisies, un décochage / recochage et un rechargement ne changent pas le plan', async () => {
    const { validerProjet } = await import('../store/projets');
    const a = projetDemo();
    const ref = geo(genererPlan(a));
    const b = clone(a); b.lignes.push(b.lignes.shift()!); b.activites.reverse(); b.lignes.forEach((l) => l.machines.reverse());
    expect(geo(genererPlan(b))).toBe(ref);
    const c = clone(a); c.lignes[0].active = false; genererPlan(c); c.lignes[0].active = true;
    expect(geo(genererPlan(c))).toBe(ref);
    const r = validerProjet(JSON.parse(JSON.stringify(a)));
    expect(r.ok && geo(genererPlan(r.valeur))).toBe(ref);
  });
});

describe('Refus propre quand le programme ne tient pas', () => {
  const OBL = ['sasPersonnel', 'sasMatieres', 'quarantaine', 'pesee', 'laverie'] as const;
  it('bâtiment 12 m × 20 m : état d’impossibilité, contraintes référencées, aucun local obligatoire perdu', () => {
    const p = projetDemo();
    p.batiment.longueur = 20; p.batiment.largeur = 12;
    const plan = genererPlan(p);
    const f = plan.faisabilite;
    expect(f.possible).toBe(false);
    const surf = f.contraintes.find((c) => c.code === 'surface')!;
    expect(surf.origine).toEqual({ type: 'iso', paragraphes: ['4.3'] });
    expect(surf.detail).toMatch(/Déficit de .* m²/);
    expect(f.leviers.some((l) => /Augmenter la surface/.test(l))).toBe(true);
    expect(f.leviers.some((l) => /Désactiver la ligne/.test(l))).toBe(true);
    expect(f.leviers.some((l) => /stocks/.test(l))).toBe(true);
    // les locaux obligatoires restent dans le programme, à leur surface requise
    const ref = genererPlan(projetDemo());
    for (const t of OBL) {
      const avant = ref.locaux.filter((l) => l.type === t), apres = plan.locaux.filter((l) => l.type === t);
      expect(apres.length).toBe(avant.length);
      apres.forEach((l, i) => { expect(l.requis).toBe(avant[i].requis); expect(l.w * l.h).toBeGreaterThan(0); });
    }
    expect(pt(plan, 2).statut).toBe('aCorriger');
    // aucun point dépendant de la géométrie n'est déclaré conforme
    for (const n of [3, 12, 17, 18, 19, 26]) expect(pt(plan, n).statut).toBe('aVerifier');
  });
  it('450 m² : alerte de déficit toujours fonctionnelle', () => {
    const p = projetDemo();
    p.batiment.longueur = 25; p.batiment.largeur = 18;
    const plan = genererPlan(p);
    expect(plan.depassement).toBe(true);
    expect(plan.faisabilite.possible).toBe(false);
    expect(plan.deficit).toBeCloseTo(423.3 - 450 * 0.85, 0);
  });
  it('garde de dimensions minimales du bâtiment', () => {
    const p = projetDemo();
    p.batiment.longueur = 60; p.batiment.largeur = 6;
    const f = genererPlan(p).faisabilite;
    expect(f.contraintes.some((c) => c.code === 'dimensions')).toBe(true);
  });
  it('démonstration : plan possible, 35 locaux', () => {
    const plan = genererPlan(projetDemo());
    expect(plan.faisabilite.possible).toBe(true);
    expect(plan.locaux).toHaveLength(35);
  });
});

describe('Classification des zones', () => {
  it('sas dans la zone desservie, pesée et laverie en interface contrôlée, justification ISO pour chaque local', async () => {
    const { justificationZone } = await import('../library/zones');
    const plan = genererPlan(projetDemo());
    const z = (id: string) => plan.locaux.find((l) => l.id === id)!.zone;
    expect(z('sasPersonnel-blanche')).toBe('blanche');
    expect(z('sasMatieres-seche')).toBe('seche');
    expect(z('pesee')).toBe('interface');
    expect(z('laverie')).toBe('interface');
    const autorises = new Set<string>(PARAGRAPHES_ISO);
    for (const l of plan.locaux) {
      const j = justificationZone(l);
      const isoRef = j.origines.find((o) => o.type === 'iso');
      expect(isoRef).toBeDefined();
      if (isoRef?.type === 'iso') isoRef.paragraphes.forEach((p) => expect(autorises.has(p)).toBe(true));
    }
    expect(plan.locaux.filter((l) => l.zone === 'interface')).toHaveLength(2);
  });
});
