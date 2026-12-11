import { describe, expect, it } from 'vitest';
import { projetDemo } from '../demo/demo';
import { BIBLIOTHEQUE_DEFAUT } from '../library/defaut';
import { genererPlan } from '../engine';
import { lienDePartage, lireFragment } from './partage';
import {
  charger, donneesInitiales, exporterBibliothequeJSON, exporterProjetJSON, importerBibliothequeJSON, importerProjetJSON, migrerProjet, sauver,
} from './projets';

class Memoire implements Storage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('Import / export', () => {
  const p = projetDemo();
  p.surcharges.laboCQ = { surface: 18, nom: 'Labo CQ' };
  p.statuts['batiment.dimensions'] = 'confirme';

  it('export puis import JSON restaurent exactement le même projet', () => {
    const r = importerProjetJSON(exporterProjetJSON(p));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.valeur).toEqual(p);
      expect(JSON.stringify(genererPlan(r.valeur))).toBe(JSON.stringify(genererPlan(p)));
    }
  });

  it('le lien de partage restaure exactement le même projet', () => {
    const url = lienDePartage(p, 'https://exemple.app/#ancien');
    expect(url.startsWith('https://exemple.app/#projet=')).toBe(true);
    const r = lireFragment(url.slice(url.indexOf('#')));
    expect(r?.ok).toBe(true);
    if (r?.ok) expect(r.valeur).toEqual(p);
  });

  it('un JSON invalide est refusé avec un message clair', () => {
    const r1 = importerProjetJSON('{ pas du json');
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.erreurs[0]).toMatch(/n’est pas un JSON valide/);
    const mauvais = JSON.parse(exporterProjetJSON(p));
    mauvais.projet.batiment.longueur = 'trente';
    delete mauvais.projet.nom;
    const r2 = importerProjetJSON(JSON.stringify(mauvais));
    expect(r2.ok).toBe(false);
    if (!r2.ok) {
      expect(r2.erreurs.join('\n')).toMatch(/batiment › longueur/);
      expect(r2.erreurs.join('\n')).toMatch(/nom/);
    }
  });

  it('un lien de partage corrompu est refusé', () => {
    const r = lireFragment('#projet=abc');
    expect(r?.ok).toBe(false);
  });

  it('bibliothèque : export / import', () => {
    const r = importerBibliothequeJSON(exporterBibliothequeJSON(BIBLIOTHEQUE_DEFAUT));
    expect(r.ok && r.valeur).toEqual(BIBLIOTHEQUE_DEFAUT);
    expect(importerBibliothequeJSON('{"lignes": 3}').ok).toBe(false);
  });
});

describe('Persistance', () => {
  it('premier lancement : projet de démonstration', () => {
    const { donnees } = charger(new Memoire());
    expect(donnees.projets).toHaveLength(1);
    expect(donnees.projets[0].fiche.cabinet.nom).toBe('Noor Execution');
  });
  it('sauvegarde puis rechargement', () => {
    const s = new Memoire();
    const d = donneesInitiales();
    d.projets[0].nom = 'Renommé';
    const etat = sauver(d, s);
    expect(etat.ratio).toBeLessThan(0.8);
    expect(charger(s).donnees.projets[0].nom).toBe('Renommé');
  });
  it('migration d’un projet v0', () => {
    const p = projetDemo() as Record<string, unknown>;
    delete p.statuts; delete p.surcharges; delete p.locauxAjoutes; p.schemaVersion = 0;
    const m = migrerProjet(p) as Record<string, unknown>;
    expect(m.schemaVersion).toBe(2);
    expect(((m.lignes as { machines: { quantite: number }[] }[])[0].machines[0]).quantite).toBe(1);
    expect(m.statuts).toEqual({});
  });
});
