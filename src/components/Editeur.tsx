// Vue principale : entrées à gauche, plan au centre, détails à droite.
// Sur téléphone : plan toujours visible en haut, panneaux en onglets.
import { useState } from 'react';
import { T } from '../config/textes';
import type { Plan } from '../engine/types';
import type { Bibliotheque, Projet } from '../schema/projet';
import Details, { type OngletDetail } from './Details';
import PlanView from './PlanView';
import Report from './Report';
import {
  BatimentSection, FicheSection, HypothesesSection, LignesSection, MachinesSection, PersonnelSection, ReglementaireSection, StockageSection, SurchargesSection,
} from './Sections';
import { Onglets } from './ui';

export default function Editeur({ projet, plan, set, bib, impression, notifier }: { projet: Projet; plan: Plan; set: (p: Projet) => void; bib: Bibliotheque; impression: boolean; notifier: (m: string, t?: 'info' | 'erreur') => void }) {
  const [selection, setSelection] = useState<string | null>(null);
  const [onglet, setOnglet] = useState<OngletDetail>('local');
  const [mobile, setMobile] = useState<'entrees' | 'details'>('details');
  const props = { projet, set, bib };
  const choisir = (id: string | null) => { setSelection(id); if (id) { setOnglet('local'); setMobile('details'); } };

  const entrees = (
    <div className="space-y-2">
      {([
        [T.sections.lignes, <LignesSection {...props} />, true],
        [T.sections.batiment, <BatimentSection {...props} />, true],
        [T.sections.personnel, <PersonnelSection {...props} />, false],
        [T.sections.machines, <MachinesSection {...props} />, false],
        [T.sections.stockage, <StockageSection {...props} />, false],
        [T.sections.hypotheses, <HypothesesSection {...props} />, false],
        [T.sections.surcharges, <SurchargesSection {...props} />, false],
        [T.sections.fiche, <FicheSection {...props} />, false],
        [T.sections.reglementaire, <ReglementaireSection {...props} />, false],
      ] as const).map(([titre, contenu, ouvert]) => (
        <details key={titre} open={ouvert} className="group rounded-lg border border-stone-200 bg-white shadow-sm">
          <summary className="cursor-pointer select-none px-3 py-2 text-sm font-semibold text-stone-800">{titre}</summary>
          <div className="border-t border-stone-100 p-3">{contenu}</div>
        </details>
      ))}
    </div>
  );
  const details = <Details plan={plan} selection={selection} onSelect={choisir} onglet={onglet} setOnglet={setOnglet} />;

  return (
    <>
      <div className="no-print lg:grid lg:h-[calc(100vh-88px)] lg:grid-cols-[330px_minmax(0,1fr)_390px] lg:gap-3 lg:p-3">
        <aside className="hidden overflow-y-auto pr-1 lg:block">{entrees}</aside>
        <main className="sticky top-0 z-20 h-[46vh] border-b border-stone-200 bg-white lg:static lg:h-auto lg:rounded-lg lg:border lg:shadow-sm">
          <PlanView plan={plan} selection={selection} onSelect={choisir} notifier={notifier} />
        </main>
        <aside className="hidden overflow-y-auto lg:block">{details}</aside>
        <div className="p-2 lg:hidden">
          <Onglets onglets={[{ k: 'details', l: 'Détails' }, { k: 'entrees', l: 'Entrées' }]} actif={mobile} onChange={setMobile} />
          <div className="pt-2">{mobile === 'entrees' ? entrees : details}</div>
        </div>
      </div>
      {impression && <Report plan={plan} />}
    </>
  );
}
