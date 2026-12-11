import { useState } from 'react';
import { T } from '../config/textes';
import type { Bibliotheque, Projet } from '../schema/projet';
import {
  BatimentSection, FicheSection, HypothesesSection, LignesSection, MachinesSection, PersonnelSection, ReglementaireSection, StockageSection, validerEtape,
} from './Sections';
import { Bouton, Card } from './ui';

export default function Wizard({ projet, set, bib, onTerminer }: { projet: Projet; set: (p: Projet) => void; bib: Bibliotheque; onTerminer: () => void }) {
  const [i, setI] = useState(0);
  const [erreurs, setErreurs] = useState<string[]>([]);
  const n = T.assistant.etapes.length;
  const props = { projet, set, bib };
  const contenu = [
    <FicheSection key={0} {...props} />,
    <ReglementaireSection key={1} {...props} />,
    <BatimentSection key={2} {...props} />,
    <PersonnelSection key={3} {...props} />,
    <LignesSection key={4} {...props} />,
    <div key={5} className="space-y-4"><MachinesSection {...props} /><h3 className="text-sm font-semibold">{T.sections.stockage}</h3><StockageSection {...props} /></div>,
    <HypothesesSection key={6} {...props} />,
  ][i];
  const suivant = () => {
    const e = validerEtape(i, projet);
    setErreurs(e);
    if (e.length) return;
    if (i === n - 1) onTerminer(); else setI(i + 1);
  };
  return (
    <div className="mx-auto max-w-3xl space-y-3 p-3 lg:p-6">
      <div>
        <div className="mb-1 flex justify-between text-xs text-stone-500"><span>{T.assistant.etape(i + 1, n)}</span><span>{T.assistant.etapes[i]}</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={i + 1} aria-valuemin={1} aria-valuemax={n}>
          <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${((i + 1) / n) * 100}%` }} />
        </div>
        <ol className="mt-2 flex flex-wrap gap-1 text-[11px]">
          {T.assistant.etapes.map((e, k) => (
            <li key={e}>
              <button onClick={() => { if (k < i) { setErreurs([]); setI(k); } }} disabled={k > i}
                className={`rounded-full px-2 py-0.5 ${k === i ? 'bg-[var(--accent)] text-white' : k < i ? 'bg-stone-200 text-stone-700 hover:bg-stone-300' : 'bg-stone-100 text-stone-400'}`}>
                {k + 1}. {e}
              </button>
            </li>
          ))}
        </ol>
      </div>
      <Card title={T.assistant.etapes[i]}>{contenu}</Card>
      {erreurs.length > 0 && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">{T.assistant.corriger}</p>
          <ul className="ml-4 list-disc">{erreurs.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
      <div className="flex justify-between">
        <Bouton disabled={i === 0} onClick={() => { setErreurs([]); setI(i - 1); }}>← {T.assistant.precedent}</Bouton>
        <Bouton variante="primaire" onClick={suivant}>{i === n - 1 ? T.assistant.terminer : `${T.assistant.suivant} →`}</Bouton>
      </div>
    </div>
  );
}
