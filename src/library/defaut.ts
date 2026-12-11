// Bibliothèque par défaut : types de lignes, activités amont et machines.
// Fichier de données : modifiable dans l'interface, exportable en JSON.
import { SCHEMA_VERSION, type Bibliotheque, type Machine, type RoleLocal } from '../schema/projet';

const m = (id: string, nom: string, surface: number, hauteur: number, local: RoleLocal): Machine => ({ id, nom, surface, quantite: 1, hauteur, local });

export const BIBLIOTHEQUE_DEFAUT: Bibliotheque = {
  schemaVersion: SCHEMA_VERSION,
  lignes: [
    {
      id: 'emulsions',
      nom: 'Émulsions (crèmes, laits, lotions)',
      description: 'Produits aqueux, risque microbiologique élevé.',
      zone: 'blanche',
      risque: 'eleve',
      particularites: ['eau'],
      locaux: [
        { role: 'fabrication', nom: 'Fabrication émulsions' },
        { role: 'stockageVrac', nom: 'Stockage vrac' },
        { role: 'condPrimaire', nom: 'Conditionnement primaire' },
      ],
      machines: [
        m('emu-1', 'Cuve d’émulsion sous vide', 4, 2.5, 'fabrication'),
        m('emu-2', 'Homogénéiseur', 1.5, 1.6, 'fabrication'),
        m('emu-3', 'Cuve de stockage', 2, 2, 'stockageVrac'),
        m('emu-4', 'Remplisseuse', 3, 1.8, 'condPrimaire'),
      ],
    },
    {
      id: 'liquides',
      nom: 'Liquides lavants (shampoings, gels douche, savons liquides)',
      description: 'Produits aqueux, risque microbiologique élevé.',
      zone: 'blanche',
      risque: 'eleve',
      particularites: ['eau'],
      locaux: [
        { role: 'fabrication', nom: 'Fabrication liquides lavants' },
        { role: 'stockageVrac', nom: 'Stockage vrac' },
        { role: 'condPrimaire', nom: 'Conditionnement primaire' },
      ],
      machines: [
        m('liq-1', 'Cuve de mélange', 3, 2.2, 'fabrication'),
        m('liq-2', 'Remplisseuse', 3, 1.8, 'condPrimaire'),
        m('liq-3', 'Étiqueteuse', 2, 1.5, 'condSecondaire'),
      ],
    },
    {
      id: 'anhydres',
      nom: 'Produits anhydres (baumes, beurres, huiles de soin, sticks)',
      description: 'Sans eau, risque microbiologique modéré.',
      zone: 'blanche',
      risque: 'modere',
      particularites: [],
      locaux: [
        { role: 'fabrication', nom: 'Fabrication anhydres' },
        { role: 'condPrimaire', nom: 'Conditionnement primaire' },
      ],
      machines: [
        m('anh-1', 'Cuve chauffante', 2, 1.6, 'fabrication'),
        m('anh-2', 'Couleuse', 1.5, 1.5, 'condPrimaire'),
      ],
    },
    {
      id: 'alcooliques',
      nom: 'Produits alcooliques et parfums',
      description: 'Solvant inflammable : risque incendie.',
      zone: 'blanche',
      risque: 'faible',
      particularites: ['incendie'],
      locaux: [
        { role: 'fabrication', nom: 'Fabrication et macération' },
        { role: 'condPrimaire', nom: 'Conditionnement primaire' },
        { role: 'dangereux', nom: 'Stockage inflammables' },
      ],
      machines: [
        m('alc-1', 'Cuve de macération', 2, 2, 'fabrication'),
        m('alc-2', 'Filtration', 1, 1.5, 'fabrication'),
        m('alc-3', 'Remplisseuse', 2, 1.8, 'condPrimaire'),
      ],
    },
    {
      id: 'savonsFroid',
      nom: 'Savons à froid',
      description: 'Soude caustique (corrosif), cure longue.',
      zone: 'seche',
      risque: 'faible',
      particularites: ['corrosif', 'cure'],
      locaux: [
        { role: 'fabrication', nom: 'Fabrication savons à froid' },
        { role: 'cure', nom: 'Salle de cure' },
        { role: 'dangereux', nom: 'Stockage produits dangereux' },
      ],
      machines: [
        m('sf-1', 'Mélangeur', 1.5, 1.4, 'fabrication'),
        m('sf-2', 'Moules', 2, 1, 'fabrication'),
        m('sf-3', 'Étagères de cure', 6, 2.2, 'cure'),
      ],
    },
    {
      id: 'savonsChaud',
      nom: 'Savons à chaud',
      description: 'Soude caustique (corrosif), vapeur.',
      zone: 'seche',
      risque: 'faible',
      particularites: ['corrosif', 'vapeur'],
      locaux: [
        { role: 'fabrication', nom: 'Fabrication savons à chaud' },
        { role: 'dangereux', nom: 'Stockage produits dangereux' },
      ],
      machines: [
        m('sc-1', 'Chaudière de saponification', 3, 2.2, 'fabrication'),
        m('sc-2', 'Extrudeuse', 2, 1.6, 'fabrication'),
        m('sc-3', 'Découpeuse', 1.5, 1.4, 'fabrication'),
        m('sc-4', 'Presse', 1.5, 1.6, 'fabrication'),
      ],
    },
    {
      id: 'poudres',
      nom: 'Poudres et boules effervescentes',
      description: 'Poussières : confinement, dépression, humidité maîtrisée.',
      zone: 'seche',
      risque: 'faible',
      particularites: ['poussieres', 'confinement', 'depression', 'humidite'],
      locaux: [{ role: 'poudres', nom: 'Local poudres confiné' }],
      machines: [
        m('pou-1', 'Mélangeur à poudre', 1.5, 1.6, 'poudres'),
        m('pou-2', 'Presse à boules', 1.5, 1.6, 'poudres'),
        m('pou-3', 'Hotte d’aspiration', 1.5, 2.4, 'poudres'),
      ],
    },
  ],
  activites: [
    {
      id: 'extraction',
      nom: 'Extraction d’huiles végétales',
      description: 'Les huiles passent par la quarantaine et la libération CQ.',
      particularites: [],
      machines: [
        m('ext-1', 'Presse à huile', 2, 1.8, 'activite'),
        m('ext-2', 'Filtration', 1.5, 1.5, 'activite'),
        m('ext-3', 'Cuves', 2, 2, 'activite'),
      ],
    },
    {
      id: 'sechage',
      nom: 'Séchage de plantes et fruits',
      description: '',
      particularites: [],
      machines: [
        m('sec-1', 'Four de séchage', 4, 2.2, 'activite'),
        m('sec-2', 'Broyeur', 1, 1.4, 'activite'),
        m('sec-3', 'Tamis', 1, 1.2, 'activite'),
      ],
    },
    {
      id: 'distillation',
      nom: 'Distillation (hydrolats, huiles essentielles)',
      description: 'Vapeur et risque incendie.',
      particularites: ['vapeur', 'incendie'],
      machines: [m('dis-1', 'Alambic', 3, 2.5, 'activite'), m('dis-2', 'Essencier', 1, 1.5, 'activite')],
    },
  ],
};
