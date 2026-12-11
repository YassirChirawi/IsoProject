// Préréglages réglementaires nationaux : tous « à vérifier auprès de l'autorité ».
export type PresetPays = 'maroc' | 'france' | 'autre';

export const PRESETS_PAYS: Record<PresetPays, { libelle: string; pays: string; autorite: string; demarche: string; pieces: string }> = {
  maroc: {
    libelle: 'Maroc (AMMPS)',
    pays: 'Maroc',
    autorite: 'AMMPS – Agence Marocaine du Médicament et des Produits de Santé',
    demarche: 'Déclaration d’établissement de fabrication de produits cosmétiques',
    pieces: 'Plan coté des locaux\nPlan des flux (personnel, matières, produits, déchets)\nTableau des surfaces\nDescription des activités et des équipements',
  },
  france: {
    libelle: 'France (ANSM)',
    pays: 'France',
    autorite: 'ANSM – Agence nationale de sécurité du médicament et des produits de santé',
    demarche: 'Déclaration d’établissement de fabrication ou de conditionnement de produits cosmétiques',
    pieces: 'Plan des locaux\nDescription des activités\nDescription de l’organisation qualité',
  },
  autre: { libelle: 'Autre', pays: '', autorite: '', demarche: '', pieces: '' },
};

/** Pièces que la plateforme peut fournir pour le dossier (elle ne génère pas le dossier lui-même). */
export const PIECES_FOURNIES = ['Plan coté (2D)', 'Plan des flux', 'Tableau des surfaces', 'Check-list de conformité du plan'];

/** Champs réglementaires d'un préréglage (sans le libellé d'affichage). */
export function reglementaireDepuisPreset(preset: PresetPays) {
  const { libelle: _l, ...champs } = PRESETS_PAYS[preset];
  return { preset, ...champs };
}
