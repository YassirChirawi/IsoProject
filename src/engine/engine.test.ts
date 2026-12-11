import { describe, expect, it } from 'vitest';
import { PARAGRAPHES_ISO } from '../config/origines';
import { activiteDepuisType, ligneDepuisType, projetDemo, projetVierge } from '../demo/demo';
import { BIBLIOTHEQUE_DEFAUT } from '../library/defaut';
import type { LigneType, Projet } from '../schema/projet';
import { checklist, genererPlan } from './index';
import type { Plan, Rect } from './types';

const pt = (plan: Plan, n: number) => checklist(plan).find((p) => p.num === n)!;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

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
  it('les 27 points de la check-list sont Conformes', () => {
    const cl = checklist(plan);
    expect(cl).toHaveLength(27);
    expect(cl.filter((p) => p.statut !== 'conforme').map((p) => `${p.num} ${p.titre} ${p.causes.join(' ; ')}`)).toEqual([]);
    expect(cl.filter((p) => p.origine.type === 'iso')).toHaveLength(16);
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
    expect(pt(plan, 3).statut).toBe('conforme');
    expect(plan.croisements).toEqual([]);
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
    expect(pt(plan, 3).statut).toBe(incomplet ? 'aCorriger' : 'conforme');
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
    const plan = genererPlan(p);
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
  const p = projetVierge();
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
      machines: [{ id: 'se-1', nom: 'Mélangeur', surface: 2, hauteur: 1.5, local: 'fabrication' }],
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
