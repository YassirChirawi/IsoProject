// État d'impossibilité : affiché à la place du plan quand une contrainte dure échoue.
import type { Plan } from '../engine/types';
import { OBLIGATOIRES } from '../engine/faisabilite';
import { BadgeOrigine, fmt } from './ui';

export default function Impossible({ plan }: { plan: Plan }) {
  const f = plan.faisabilite;
  const obligatoires = plan.locaux.filter((l) => OBLIGATOIRES[l.type]);
  return (
    <div className="h-full overflow-y-auto p-4" role="alert" aria-label="Plan impossible">
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="rounded-lg border-2 border-red-500 bg-red-50 p-3">
          <p className="text-base font-bold text-red-800">⛔ Le programme ne tient pas dans ce bâtiment : aucun plan n’est dessiné.</p>
          <p className="mt-1 text-sm text-red-900">
            {plan.deficit > 0 ? <>Déficit de <strong>{fmt(plan.deficit)} m²</strong>. </> : null}
            Surface minimale nécessaire : <strong>{fmt(f.surfaceMinimale, 0)} m²</strong> (locaux {fmt(plan.totalRequis)} m² + réserve de circulation de {fmt(plan.projet.hypotheses.reserveCirculation * 100, 0)} %) ; bâtiment actuel : {fmt(plan.surface)} m² ({fmt(plan.L, 2)} × {fmt(plan.W, 2)} m).
          </p>
        </div>
        <section>
          <h3 className="mb-1 text-sm font-bold">Contraintes impossibles à satisfaire</h3>
          <ul className="space-y-1.5">
            {f.contraintes.map((c, i) => (
              <li key={i} className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs">
                <div className="mb-0.5 flex flex-wrap items-center gap-1.5"><BadgeOrigine o={c.origine} /><b>{c.libelle}</b></div>
                {c.detail}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="mb-1 text-sm font-bold">Leviers possibles</h3>
          <ul className="ml-4 list-disc space-y-0.5 text-xs">{f.leviers.map((l) => <li key={l}>{l}</li>)}</ul>
        </section>
        <section>
          <h3 className="mb-1 text-sm font-bold">Locaux obligatoires conservés à leur surface minimale</h3>
          <p className="mb-1 text-[11px] text-stone-500">Ils ne sont jamais supprimés ni réduits pour faire tenir le plan.</p>
          <table className="w-full text-xs">
            <tbody>
              {obligatoires.map((l) => (
                <tr key={l.id} className="border-b border-stone-100">
                  <td className="py-1">{l.nom}</td>
                  <td className="py-1"><BadgeOrigine o={OBLIGATOIRES[l.type]!.origine} /></td>
                  <td className="py-1 text-right tabular-nums">{fmt(l.requis)} m² requis</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
