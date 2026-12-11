import { lazy, Suspense, useState } from 'react';
import { COULEURS_FLUX, FLUX_SALES, FLUX_TYPES, type FluxType } from '../config/compatibilite';
import { T } from '../config/textes';
import type { Plan } from '../engine/types';
import Plan2D, { COULEURS_ZONES } from './Plan2D';

const Plan3D = lazy(() => import('./Plan3D'));

export const FLUX_DEFAUT: Record<FluxType, boolean> = {
  personnel: true, matieres: true, articles: false, produitsFinis: true, dechets: true, materielSale: false, materielPropre: false, matieresSite: false,
};

export function LegendeZones() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-600">
      {(['blanche', 'seche', 'grise'] as const).map((z) => (
        <span key={z} className="flex items-center gap-1">
          <svg width="22" height="12" aria-hidden><rect width="22" height="12" fill={COULEURS_ZONES[z].fond} stroke={COULEURS_ZONES[z].trait} />
            {z === 'blanche' && [4, 11, 18].map((x) => <circle key={x} cx={x} cy={6} r={1.2} fill={COULEURS_ZONES[z].trait} />)}
            {z === 'seche' && [0, 6, 12, 18].map((x) => <line key={x} x1={x} y1={12} x2={x + 6} y2={0} stroke={COULEURS_ZONES[z].trait} />)}
          </svg>
          {T.zones[z]}
        </span>
      ))}
      <span className="flex items-center gap-1"><svg width="22" height="12" aria-hidden><rect width="22" height="12" fill="#FAFAF9" stroke="#d6d3d1" /></svg>Circulation</span>
      <span><b className="text-blue-700">P+</b> surpression · <b className="text-blue-700">P±</b> intermédiaire · <b className="text-amber-700">P−</b> dépression</span>
    </div>
  );
}

export function BasculesFlux({ flux, setFlux, compte }: { flux: Record<FluxType, boolean>; setFlux: (f: Record<FluxType, boolean>) => void; compte?: number }) {
  const tous = FLUX_TYPES.every((t) => flux[t]);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {FLUX_TYPES.map((t) => (
        <button key={t} aria-pressed={flux[t]} onClick={() => setFlux({ ...flux, [t]: !flux[t] })}
          className={`flex items-center gap-1 rounded-full border px-1.5 py-px text-[10.5px] font-medium ${flux[t] ? 'border-stone-300 bg-white text-stone-800' : 'border-stone-200 bg-stone-100 text-stone-400'}`}>
          <svg width="16" height="6" aria-hidden><line x1="0" y1="3" x2="16" y2="3" stroke={COULEURS_FLUX[t]} strokeWidth="3" strokeDasharray={FLUX_SALES.includes(t) ? '4 2' : undefined} opacity={flux[t] ? 1 : 0.3} /></svg>
          {T.flux[t]}
        </button>
      ))}
      <button className="text-[11px] text-[var(--accent)] underline" onClick={() => setFlux(Object.fromEntries(FLUX_TYPES.map((t) => [t, !tous])) as Record<FluxType, boolean>)}>
        {tous ? 'masquer tout' : 'tout afficher'}
      </button>
      {!!compte && <span className="rounded-full bg-red-600 px-2 py-px text-[10.5px] font-bold text-white">⚠ {compte} croisement(s)</span>}
    </div>
  );
}

export default function PlanView({ plan, selection, onSelect }: { plan: Plan; selection: string | null; onSelect: (id: string | null) => void }) {
  const [vue, setVue] = useState<'2d' | '3d'>('2d');
  const [flux, setFlux] = useState(FLUX_DEFAUT);
  const [portes, setPortes] = useState(true);
  if (plan.mode === 'vide') return <div className="flex h-full items-center justify-center p-6 text-center text-sm text-stone-500">{T.plan.vide}</div>;
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-2 py-1.5">
        <div className="flex overflow-hidden rounded-md border border-stone-300" role="group" aria-label="Vue">
          {(['2d', '3d'] as const).map((v) => (
            <button key={v} aria-pressed={vue === v} onClick={() => setVue(v)}
              className={`px-2.5 py-1 text-xs font-bold ${vue === v ? 'bg-[var(--accent)] text-white' : 'bg-white text-stone-600'}`}>{v === '2d' ? T.plan.vue2D : T.plan.vue3D}</button>
          ))}
        </div>
        {vue === '2d' && (
          <label className="flex items-center gap-1 text-[11px] text-stone-600"><input type="checkbox" checked={portes} onChange={(e) => setPortes(e.target.checked)} />{T.plan.portes}</label>
        )}
        <div className="hidden sm:block"><BasculesFlux flux={flux} setFlux={setFlux} compte={plan.croisements.length} /></div>
        <details className="relative sm:hidden">
          <summary className="cursor-pointer rounded-md border border-stone-300 px-2 py-1 text-xs font-semibold">Flux ▾{plan.croisements.length ? ` ⚠ ${plan.croisements.length}` : ''}</summary>
          <div className="absolute left-0 z-30 mt-1 w-72 rounded-md border border-stone-200 bg-white p-2 shadow-lg"><BasculesFlux flux={flux} setFlux={setFlux} compte={plan.croisements.length} /></div>
        </details>
      </div>
      <div className="relative min-h-0 flex-1">
        {vue === '2d'
          ? <Plan2D plan={plan} selection={selection} onSelect={onSelect} flux={flux} portes={portes} />
          : <Suspense fallback={<div className="p-4 text-sm text-stone-500">Chargement de la vue 3D…</div>}><Plan3D plan={plan} selection={selection} onSelect={onSelect} flux={flux} /></Suspense>}
      </div>
      <div className="hidden border-t border-stone-100 px-2 py-1 sm:block"><LegendeZones /></div>
    </div>
  );
}
