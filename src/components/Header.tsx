import type { ReactNode } from 'react';
import { T } from '../config/textes';
import type { Projet } from '../schema/projet';
import { dateFr, fmt, nbHypotheses } from './ui';

export function Header({ projet, nav, conformite, onFiche }: { projet?: Projet; nav: ReactNode; conformite?: { etat: 'conforme' | 'reserve' | 'aCorriger'; libelle: string }; onFiche?: () => void }) {
  const n = projet ? nbHypotheses(projet) : 0;
  return (
    <header className="no-print border-b-4 border-[var(--accent)] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {projet?.fiche.cabinet.logo
            ? <img src={projet.fiche.cabinet.logo} alt="" className="h-9 w-9 rounded object-contain" />
            : <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] text-base font-black text-white">{(projet?.fiche.cabinet.nom || 'I')[0]}</div>}
          <div className="min-w-0">
            <p className="truncate text-[10px] font-semibold uppercase tracking-widest text-[var(--accent)]">{projet?.fiche.cabinet.nom || T.appli} · ISO 22716</p>
            <h1 className="truncate text-sm font-bold text-stone-900 sm:text-base">{projet?.nom ?? T.appli}</h1>
          </div>
        </div>
        {projet && (
          <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px]">
            <div><dt className="text-stone-500">Client</dt><dd className="font-semibold">{projet.fiche.client.societe || '—'}<span className="block font-normal text-stone-600">{[projet.fiche.client.representant, projet.fiche.client.fonction].filter(Boolean).join(', ')}</span></dd></div>
            <div><dt className="text-stone-500">Site</dt><dd className="font-semibold">{[projet.fiche.site.ville, projet.fiche.site.pays].filter(Boolean).join(', ') || '—'}<span className="block font-normal text-stone-600">{projet.fiche.site.adresse || <i className="text-amber-700">adresse à compléter</i>}</span></dd></div>
            <div><dt className="text-stone-500">Interlocutrice</dt><dd className="font-semibold">{projet.fiche.consultant.nom || '—'}<span className="block font-normal text-stone-600">{projet.fiche.consultant.fonction}</span></dd></div>
            <div><dt className="text-stone-500">Surface</dt><dd className="font-semibold">{fmt(projet.batiment.longueur * projet.batiment.largeur)} m²</dd></div>
            <div><dt className="text-stone-500">Démarrage visé</dt><dd className="font-semibold">{dateFr(projet.fiche.dateDemarrage)}</dd></div>
            <div>
              <dt className="text-stone-500">Hypothèses</dt>
              <dd><span className={`rounded-full px-2 py-px text-[11px] font-bold ${n ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>{T.hypothesesOuvertes(n)}</span></dd>
            </div>
            {onFiche && <div className="self-center"><button onClick={onFiche} className="rounded-md border border-stone-300 px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50" title="Modifier la société cliente, l’adresse, l’interlocutrice…">✎ Fiche projet</button></div>}
            {conformite && (
              <div>
                <dt className="text-stone-500">Conformité du plan</dt>
                <dd><span data-testid="conformite" className={`rounded-full px-2 py-px text-[11px] font-bold ${conformite.etat === 'aCorriger' ? 'bg-red-100 text-red-800' : conformite.etat === 'reserve' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>{conformite.libelle}</span></dd>
              </div>
            )}
          </dl>
        )}
        <nav className="flex flex-wrap gap-1.5">{nav}</nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-3 py-1 text-center text-[11px] text-stone-600 backdrop-blur">
      {T.piedDePage}
    </footer>
  );
}
