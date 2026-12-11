import { T } from '../config/textes';
import { BANDES, type Plan, type Zone } from '../engine/types';
import { COULEURS_ZONES } from './Plan2D';
import { fmt } from './ui';

const ZONES: Zone[] = ['blanche', 'seche', 'interface', 'grise'];

export default function SurfacesTable({ plan, selection, onSelect }: { plan: Plan; selection?: string | null; onSelect?: (id: string) => void }) {
  const pctCirc = (plan.circulationAllouee / plan.surface) * 100;
  const valide = plan.faisabilite.possible;
  const a = (v: number) => (valide ? fmt(v) : '—');
  const somme = (f: (l: Plan['locaux'][number]) => boolean, k: 'requis' | 'alloue') => plan.locaux.filter(f).reduce((s, l) => s + l[k], 0);
  return (
    <div className="space-y-2">
      {plan.depassement ? (
        <div role="alert" className="rounded-md border-2 border-red-500 bg-red-50 p-2.5 text-xs text-red-800">
          <strong>⛔ Dépassement de surface — déficit de {fmt(plan.deficit)} m².</strong> {fmt(plan.totalRequis)} m² requis pour {fmt(plan.disponible)} m² disponibles
          ({fmt(plan.surface)} m² moins la réserve de circulation de {fmt(plan.reserveRequise)} m²). Aucun plan n’est dessiné : les surfaces requises sont conservées, voir l’état d’impossibilité.
        </div>
      ) : (
        <div className="rounded-md border border-emerald-300 bg-emerald-50 p-2.5 text-xs text-emerald-900">
          ✓ {fmt(plan.totalRequis)} m² requis pour {fmt(plan.disponible)} m² disponibles hors réserve de circulation ; marge {fmt(plan.disponible - plan.totalRequis)} m².
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b border-stone-200 text-left text-stone-500">
              <th className="py-1 pr-1 font-medium">Local</th>
              <th className="py-1 pr-1 text-right font-medium">Requis</th>
              <th className="py-1 pr-1 text-right font-medium">Alloué</th>
              <th className="py-1 text-right font-medium">Dim. (m)</th>
            </tr>
          </thead>
          {BANDES.map((b) => {
            const ls = plan.locaux.filter((l) => l.bande === b);
            if (!ls.length) return null;
            return (
              <tbody key={b}>
                <tr><td colSpan={4} className="bg-stone-50 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-500">Bande {T.bandes[b]}</td></tr>
                {ls.map((l) => {
                  const ko = valide && l.alloue < l.requis * 0.99;
                  return (
                    <tr key={l.id} onClick={() => onSelect?.(l.id)}
                      className={`cursor-pointer border-b border-stone-100 align-top hover:bg-stone-50 ${ko ? 'bg-red-50 text-red-800' : ''} ${selection === l.id ? 'outline outline-1 outline-[var(--accent)]' : ''}`}>
                      <td className="py-1 pr-1">
                        <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: COULEURS_ZONES[l.zone].fond, border: `1px solid ${COULEURS_ZONES[l.zone].trait}` }} />
                        {l.nom}
                        {l.impose && <span className="ml-1 rounded bg-violet-100 px-1 text-[9.5px] font-semibold text-violet-800">{T.details.surfaceImposee}</span>}
                        <div className="pl-3.5 text-[10px] text-stone-400">{l.formule}</div>
                        {valide && l.avertissements.length > 0 && <div className="pl-3.5 text-[10px] text-amber-700">⚠ {l.avertissements.join(' ; ')}</div>}
                      </td>
                      <td className="py-1 pr-1 text-right tabular-nums">{fmt(l.requis)}</td>
                      <td className={`py-1 pr-1 text-right tabular-nums ${ko ? 'font-bold' : ''}`}>{a(l.alloue)}</td>
                      <td className="py-1 text-right tabular-nums text-stone-500">{valide ? `${fmt(Math.min(l.w, l.h), 2)}×${fmt(Math.max(l.w, l.h), 2)}` : '—'}</td>
                    </tr>
                  );
                })}
                <tr className="font-semibold text-stone-700"><td className="py-1">Total {T.bandes[b]}</td><td className="text-right tabular-nums">{fmt(somme((l) => l.bande === b, 'requis'))}</td><td className="text-right tabular-nums">{fmt(somme((l) => l.bande === b, 'alloue'))}</td><td /></tr>
              </tbody>
            );
          })}
          <tbody>
            <tr><td colSpan={4} className="bg-stone-50 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-500">Circulations</td></tr>
            {plan.couloirs.map((c) => (
              <tr key={c.id} className="border-b border-stone-100 text-stone-600"><td className="py-1 italic">{c.nom}</td><td /><td className="text-right tabular-nums">{fmt(c.alloue)}</td><td className="text-right tabular-nums">{fmt(Math.min(c.w, c.h), 2)}×{fmt(Math.max(c.w, c.h), 2)}</td></tr>
            ))}
          </tbody>
          <tfoot className="font-semibold">
            {ZONES.map((z) => (
              <tr key={z}><td className="pt-1">Total {T.zones[z]}</td><td className="text-right tabular-nums">{fmt(somme((l) => l.zone === z, 'requis'))}</td><td className="text-right tabular-nums">{fmt(somme((l) => l.zone === z, 'alloue'))}</td><td /></tr>
            ))}
            <tr className={plan.circulationAllouee < plan.reserveRequise - 0.05 ? 'text-red-700' : ''}>
              <td>Réserve de circulation (min. {fmt(plan.projet.hypotheses.reserveCirculation * 100, 0)} %)</td>
              <td className="text-right tabular-nums">{fmt(plan.reserveRequise)}</td>
              <td className="text-right tabular-nums">{fmt(plan.circulationAllouee)}</td>
              <td className="text-right tabular-nums">{fmt(pctCirc)} %</td>
            </tr>
            <tr className={`border-t-2 ${plan.depassement ? 'border-red-500 bg-red-50 text-red-700' : 'border-stone-300'}`}>
              <td className="py-1">Locaux + réserve / bâtiment</td>
              <td className="text-right tabular-nums">{fmt(plan.totalRequis + plan.reserveRequise)}</td>
              <td className="text-right tabular-nums">{fmt(plan.surface)}</td>
              <td className="text-right">{plan.depassement ? `− ${fmt(plan.deficit)} m²` : 'OK'}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
