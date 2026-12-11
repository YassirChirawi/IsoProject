// Placement des étiquettes de locaux : nom complet, puis abréviation, puis
// numéro renvoyé à une légende. Taille de police adaptative avec seuil minimal ;
// jamais de texte pivoté ; l'étiquette tient toujours dans son local.
import type { Local } from './types';

export const LARGEUR_CAR = 0.6; // largeur moyenne d'un caractère / taille de police (Helvetica, marge comprise)
export const INTERLIGNE = 1.2;

const ABREV: Partial<Record<Local['type'], string>> = {
  quai: 'Quai réception', quarantaine: 'Quarantaine', magasinMP: 'Magasin MP', magasinAC: 'Magasin AC',
  dangereux: 'Prod. dangereux', sanitaires: 'Sanitaires', pesee: 'Pesée', laboCQ: 'Labo CQ', laverie: 'Laverie',
  localTechnique: 'Local technique', cure: 'Cure', poudres: 'Poudres', stockageVrac: 'Vrac', condPrimaire: 'Cond. primaire',
  condSecondaire: 'Cond. secondaire', enAttente: 'PF en attente', refuses: 'Refusés', echantillotheque: 'Échantillons',
  magasinPF: 'Magasin PF', expedition: 'Expédition', dechets: 'Déchets', bureaux: 'Bureaux', pause: 'Pause',
};

export function nomCourt(l: Local): string {
  if (l.type === 'vestiaire') return l.id === 'vestiaireF' ? 'Vest. F' : l.id === 'vestiaireH' && /hommes/i.test(l.nom) ? 'Vest. H' : 'Vestiaire';
  if (l.type === 'sasPersonnel' || l.type === 'sasMatieres') return `Sas ${l.type === 'sasPersonnel' ? 'P' : 'M'} ${l.zoneDesservie === 'blanche' ? 'B' : 'S'}`;
  if (l.type === 'fabrication') return l.nom.replace(/^Fabrication( et)?\s*/i, 'Fab. ');
  if (l.type === 'activite') return l.nom.split(/[ ’']/)[0];
  return ABREV[l.type] ?? (l.nom.length > 12 ? `${l.nom.slice(0, 11)}.` : l.nom);
}

function couper(t: string, maxCar: number): string[] | null {
  const out: string[] = [];
  let cur = '';
  for (const mot of t.split(' ')) {
    if (mot.length > maxCar) return null;
    if ((cur ? `${cur} ${mot}` : mot).length > maxCar) { out.push(cur); cur = mot; } else cur = cur ? `${cur} ${mot}` : mot;
  }
  if (cur) out.push(cur);
  return out;
}

export interface Etiquette {
  mode: 'nom' | 'court' | 'numero';
  lignes: string[]; // lignes du nom (vide en mode numéro)
  details: string[]; // surface, puis cotes éventuelles
  fs: number; // taille de police (m)
}

/** Choisit l'étiquette la plus complète qui tient dans le local. */
export function etiquette(l: Local, surface: string, cotes: string | null, fsMax: number, fsMin: number): Etiquette {
  const W = l.w * 0.88, H = l.h * 0.86;
  const essais: { mode: Etiquette['mode']; texte: string; details: string[] }[] = [
    ...(cotes ? [{ mode: 'nom' as const, texte: l.nom, details: [surface, cotes] }] : []),
    { mode: 'nom', texte: l.nom, details: [surface] },
    ...(cotes ? [{ mode: 'court' as const, texte: nomCourt(l), details: [surface, cotes] }] : []),
    { mode: 'court', texte: nomCourt(l), details: [surface] },
    { mode: 'court', texte: nomCourt(l), details: [] },
  ];
  for (const e of essais) {
    for (let fs = fsMax; fs >= fsMin - 1e-9; fs -= 0.02) {
      const maxCar = Math.floor(W / (fs * LARGEUR_CAR));
      const lignes = couper(e.texte, maxCar);
      if (!lignes || lignes.length > 3) continue;
      const fsD = fs * 0.9;
      const largeurDetails = Math.max(0, ...e.details.map((d) => d.length * fsD * LARGEUR_CAR));
      // + boîte des glyphes (jambages hauts et bas) au-delà de l'interligne
      const hauteur = lignes.length * fs * INTERLIGNE + e.details.length * fsD * INTERLIGNE + 0.35 * fs;
      if (largeurDetails <= W && hauteur <= H) return { mode: e.mode, lignes, details: e.details, fs };
    }
  }
  return { mode: 'numero', lignes: [], details: [], fs: Math.max(0.16, Math.min(fsMin, l.w * 0.45, l.h * 0.45)) };
}
