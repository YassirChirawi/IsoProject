// Matrice de compatibilité entre types de flux (règle d'agencement 12).
// - incompatible : partage de local, de tronçon de circulation ou intersection = croisement
// - temporel     : partage admis avec séparation dans le temps (choix de conception affiché)
// - compatible   : aucun contrôle
export type FluxType =
  | 'personnel'
  | 'matieres'
  | 'articles'
  | 'produitsFinis'
  | 'dechets'
  | 'materielSale'
  | 'materielPropre'
  | 'matieresSite';

export type Compat = 'compatible' | 'incompatible' | 'temporel';

export const FLUX_TYPES: FluxType[] = [
  'personnel', 'matieres', 'articles', 'produitsFinis', 'dechets', 'materielSale', 'materielPropre', 'matieresSite',
];

export const COULEURS_FLUX: Record<FluxType, string> = {
  personnel: '#2563EB',
  matieres: '#16A34A',
  articles: '#9333EA',
  produitsFinis: '#EA580C',
  dechets: '#57534E',
  materielSale: '#B91C1C',
  materielPropre: '#0891B2',
  matieresSite: '#65A30D',
};

/** Flux « sales » (tracés en pointillés). */
export const FLUX_SALES: FluxType[] = ['dechets', 'materielSale'];

const paires: [FluxType, FluxType, Compat][] = [
  // Propre contre sale
  ['dechets', 'matieres', 'incompatible'],
  ['dechets', 'articles', 'incompatible'],
  ['dechets', 'materielPropre', 'incompatible'],
  ['dechets', 'matieresSite', 'incompatible'],
  ['materielSale', 'matieres', 'incompatible'],
  ['materielSale', 'articles', 'incompatible'],
  ['materielSale', 'materielPropre', 'incompatible'],
  ['materielSale', 'matieresSite', 'incompatible'],
  // Matières premières contre produits finis
  ['matieres', 'produitsFinis', 'incompatible'],
  ['matieresSite', 'produitsFinis', 'incompatible'],
  // Circulation aval partagée : produits finis emballés et déchets / matériel sale
  // en contenants fermés, à des créneaux distincts (choix de conception).
  ['dechets', 'produitsFinis', 'temporel'],
  ['materielSale', 'produitsFinis', 'temporel'],
];

export function compat(a: FluxType, b: FluxType, matrice = MATRICE): Compat {
  return matrice[a]?.[b] ?? 'compatible';
}

export const MATRICE: Record<FluxType, Partial<Record<FluxType, Compat>>> = (() => {
  const m = Object.fromEntries(FLUX_TYPES.map((t) => [t, {}])) as Record<FluxType, Partial<Record<FluxType, Compat>>>;
  for (const [a, b, c] of paires) {
    m[a][b] = c;
    m[b][a] = c;
  }
  return m;
})();
