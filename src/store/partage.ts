// Lien de partage : le projet compressé (lz-string) dans l'URL.
import LZString from 'lz-string';
import type { Projet } from '../schema/projet';
import { validerProjet, type Resultat } from './projets';

const PARAM = 'projet';

export function encoderProjet(p: Projet): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(p));
}

export function decoderProjet(code: string): Resultat<Projet> {
  const texte = LZString.decompressFromEncodedURIComponent(code);
  if (!texte) return { ok: false, erreurs: ['Le lien de partage est incomplet ou corrompu.'] };
  try {
    return validerProjet(JSON.parse(texte));
  } catch {
    return { ok: false, erreurs: ['Le lien de partage ne contient pas un projet lisible.'] };
  }
}

export function lienDePartage(p: Projet, base: string): string {
  return `${base.split('#')[0]}#${PARAM}=${encoderProjet(p)}`;
}

/** Lit un projet partagé dans le fragment d'URL (« #projet=… »), s'il y en a un. */
export function lireFragment(hash: string): Resultat<Projet> | null {
  const m = hash.replace(/^#/, '').split('&').find((x) => x.startsWith(`${PARAM}=`));
  return m ? decoderProjet(m.slice(PARAM.length + 1)) : null;
}
