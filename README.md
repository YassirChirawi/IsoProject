# Conception de locaux cosmétiques ISO 22716

Plateforme web 100 % client (Vite, React 18, TypeScript strict, Zod, Three.js, Tailwind, lz-string). Un cabinet de conseil
saisit les données d'un client ; la plateforme génère le programme des locaux, le plan 2D coté, la vue 3D, les flux en
marche en avant, les exigences par local et une check-list de conformité en 27 points.

> Outil d'aide à la conception. Ne remplace pas l'étude d'un architecte ni d'un bureau d'études.

## Lancer en local

```bash
npm install && npm run dev      # http://localhost:5173
npm test                        # tests Vitest (moteur, import/export, partage)
npm run build                   # dossier statique dist/
```

## Obtenir un lien public

**Vercel** (configuration fournie dans `vercel.json`) :

```bash
npx vercel          # première fois : se connecter et lier le projet
npx vercel --prod   # publie et affiche l'URL publique
```

Ou : sur vercel.com, « Add New Project », importer le dépôt GitHub ; Vercel détecte Vite (build `npm run build`, sortie `dist`).

**Netlify** (configuration fournie dans `netlify.toml`) :

```bash
npm run build
npx netlify-cli deploy --prod --dir=dist
```

Ou : sur app.netlify.com, « Add new site » → « Import an existing project » depuis GitHub.

Aucun serveur ni base de données : les projets restent dans le navigateur (localStorage). Pour transmettre un projet,
utiliser « Exporter JSON » ou « Copier le lien de partage » (projet compressé dans l'URL).

## Structure

| Dossier | Contenu |
| --- | --- |
| `src/schema/` | Schéma Zod du projet et de la bibliothèque, types dérivés |
| `src/library/` | Bibliothèque par défaut (lignes, activités, machines) et exigences, rédigées avec nos mots |
| `src/config/` | Hypothèses de dimensionnement, matrice de compatibilité des flux, préréglages pays, origines et paragraphes ISO autorisés, textes de l'interface |
| `src/demo/` | Projet de démonstration (jeu de tests) et projet vierge |
| `src/engine/` | Programme des locaux, agencement (linéaire / en U), graphe des portes, flux, croisements, check-list — fonctions pures |
| `src/store/` | Persistance, version de schéma et migration, import / export, lien de partage |
| `src/components/` | Assistant, panneaux, plan 2D, vue 3D, tableaux, rapport imprimable |

## Limites connues

- Bâtiment rectangulaire, un seul niveau (pas de bâtiment en L, polygonal ni de mezzanine).
- Portes simplifiées : une porte est placée là où une règle l'autorise, au milieu du mur commun.
- Le plan en U consomme plus de circulations que le plan linéaire : sur un bâtiment serré, il peut être refusé (état d'impossibilité) là où le plan linéaire tient.
- Les proportions visées des locaux (largeur ≥ 2,4 m, élancement ≤ 3) ne sont pas toujours atteintes : les écarts sont signalés au point 28 de la check-list.
- Stockage local au navigateur, pas de travail à plusieurs.
- La capture PNG de la vue 3D n'inclut pas les étiquettes (calque HTML).
