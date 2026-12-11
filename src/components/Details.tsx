import { useMemo, useState } from 'react';
import { CHAPITRES, chapitreDe, libelleOrigine } from '../config/origines';
import { T } from '../config/textes';
import { checklist } from '../engine';
import { resumeConformite } from '../engine/checklist';
import type { Plan, PointControle, Zone } from '../engine/types';
import { exigencesDeZone, exigencesDuLocal, trierExigences, type Exigence } from '../library/exigences';
import SurfacesTable from './SurfacesTable';
import { justificationZone } from '../library/zones';
import { BadgeOrigine, fmt, Onglets, PillStatut } from './ui';

export type OngletDetail = 'local' | 'surfaces' | 'checklist' | 'zones';

export function ListeExigences({ exigences, isoSeul }: { exigences: Exigence[]; isoSeul: boolean }) {
  const es = trierExigences(exigences.filter((e) => !isoSeul || e.origine.type === 'iso'));
  const groupes: { titre: string; items: Exigence[] }[] = [];
  for (const e of es) {
    const titre = e.origine.type === 'iso' ? `ISO 22716 — ${chapitreDe(e.origine.paragraphes[0])}. ${CHAPITRES[chapitreDe(e.origine.paragraphes[0])]}` : libelleOrigine(e.origine);
    const g = groupes.find((x) => x.titre === titre);
    if (g) g.items.push(e); else groupes.push({ titre, items: [e] });
  }
  if (!es.length) return <p className="text-xs text-stone-500">Aucune exigence.</p>;
  return (
    <div className="space-y-2">
      {groupes.map((g) => (
        <div key={g.titre} className="print-avoid">
          <h4 className="mb-1 text-[11px] font-bold uppercase tracking-wide text-stone-500">{g.titre}</h4>
          <ul className="space-y-1">
            {g.items.map((e) => (
              <li key={e.id} className="rounded-md border border-stone-100 bg-stone-50/60 px-2 py-1.5 text-xs leading-snug">
                <div className="mb-0.5 flex flex-wrap items-center gap-1">
                  <BadgeOrigine o={e.origine} />
                  {e.exploitation && <span className="rounded border border-stone-300 bg-white px-1.5 py-px text-[10px] text-stone-600">{T.details.aVerifierExploitation}</span>}
                </div>
                {e.texte}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function Checklist({ points, isoSeul, statuts }: { points: PointControle[]; isoSeul: boolean; statuts?: Record<string, string> }) {
  const ps = points.filter((p) => !isoSeul || p.origine.type === 'iso');
  const compte = (iso: boolean) => {
    const xs = points.filter((p) => (p.origine.type === 'iso') === iso);
    return { c: xs.filter((p) => p.statut === 'conforme').length, k: xs.filter((p) => p.statut === 'aCorriger').length, v: xs.filter((p) => p.statut === 'aVerifier').length, n: xs.filter((p) => p.statut === 'nonApplicable').length, t: xs.length };
  };
  const [ci, co] = [compte(true), compte(false)];
  const resume = resumeConformite(points, { statuts: statuts ?? {} });
  return (
    <div className="space-y-2">
      <p className={`rounded-md border px-2 py-1.5 text-xs font-semibold ${resume.etat === 'aCorriger' ? 'border-red-300 bg-red-50 text-red-800' : resume.etat === 'reserve' ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}`}>État global : {resume.libelle}</p>
      <div className="grid grid-cols-2 gap-2 text-[11px]">
        {[['Points ISO 22716', ci], ['Conception, ingénierie, sécurité', co]].map(([l, c]) => {
          const x = c as ReturnType<typeof compte>;
          return (
            <div key={l as string} className={`rounded-md border p-2 ${x.k ? 'border-red-300 bg-red-50' : x.v ? 'border-amber-300 bg-amber-50' : 'border-emerald-300 bg-emerald-50'}`}>
              <div className="font-semibold">{l as string}</div>
              <div><b className="text-emerald-700">{x.c}</b> conformes · <b className="text-amber-700">{x.v}</b> à vérifier · <b className="text-red-700">{x.k}</b> à corriger · {x.n} sans objet / {x.t}</div>
            </div>
          );
        })}
      </div>
      <ol className="space-y-1.5">
        {ps.map((p) => (
          <li key={p.num} className={`print-avoid rounded-md border px-2 py-1.5 text-xs ${p.statut === 'aCorriger' ? 'border-red-300 bg-red-50/60' : 'border-stone-200 bg-white'}`}>
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold">{p.num}. {p.titre}</span>
              <PillStatut s={p.statut} />
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1"><BadgeOrigine o={p.origine} /><span className="text-stone-600">{p.detail}</span></div>
            {p.causes.length > 0 && <ul className="ml-4 mt-0.5 list-disc text-[11px] text-red-800">{p.causes.map((c) => <li key={c}>{c}</li>)}</ul>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function Details({ plan, selection, onSelect, onglet, setOnglet }: {
  plan: Plan; selection: string | null; onSelect: (id: string | null) => void; onglet: OngletDetail; setOnglet: (o: OngletDetail) => void;
}) {
  const [isoSeul, setIsoSeul] = useState(false);
  const points = useMemo(() => checklist(plan), [plan]);
  const local = plan.locaux.find((l) => l.id === selection);
  const aCorriger = points.filter((p) => p.statut === 'aCorriger' || p.statut === 'aVerifier').length;
  const filtre = (
    <label className="flex items-center gap-1.5 text-[11px] font-medium text-stone-600">
      <input type="checkbox" checked={isoSeul} onChange={(e) => setIsoSeul(e.target.checked)} />{T.details.isoSeulement}
    </label>
  );
  return (
    <div className="rounded-lg border border-stone-200 bg-white shadow-sm">
      <Onglets actif={onglet} onChange={setOnglet} onglets={[
        { k: 'local', l: 'Local' },
        { k: 'surfaces', l: 'Surfaces' },
        { k: 'checklist', l: <>Check-list {aCorriger > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-[10px] text-white">{aCorriger}</span>}</> },
        { k: 'zones', l: 'Exigences par zone' },
      ]} />
      <div className="p-3">
        {onglet === 'local' && (!local ? <p className="text-xs text-stone-500">{T.details.choisirLocal}</p> : (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">{local.nom}</h3>
                <p className="text-[11px] text-stone-500">{T.zones[local.zone]} · bande {T.bandes[local.bande]} · pression {local.pression}</p>
              </div>
              <button className="text-xs text-stone-400 hover:text-stone-700" onClick={() => onSelect(null)} aria-label="Désélectionner">✕</button>
            </div>
            <dl className="grid grid-cols-3 gap-1 text-[11px]">
              <div className="rounded bg-stone-50 p-1.5"><dt className="text-stone-500">Requis</dt><dd className="font-semibold">{fmt(local.requis)} m²{local.impose ? ` (${T.details.surfaceImposee})` : ''}</dd></div>
              <div className={`rounded p-1.5 ${local.alloue < local.requis * 0.99 ? 'bg-red-50 text-red-800' : 'bg-stone-50'}`}><dt className="text-stone-500">Alloué</dt><dd className="font-semibold">{fmt(local.alloue)} m²</dd></div>
              <div className="rounded bg-stone-50 p-1.5"><dt className="text-stone-500">Dimensions</dt><dd className="font-semibold">{fmt(local.w, 2)} × {fmt(local.h, 2)} m</dd></div>
            </dl>
            <div className="rounded-md border border-stone-200 bg-stone-50 p-2 text-[11px]">
              <div className="mb-0.5 flex flex-wrap items-center gap-1"><b>Classement : {T.zones[local.zone]}</b>{justificationZone(local).origines.map((o, i) => <BadgeOrigine key={i} o={o} />)}</div>
              {justificationZone(local).texte}
            </div>
            <p className="text-[11px] text-stone-500">Formule : {local.formule}</p>
            {local.avertissements.length > 0 && <p className="text-[11px] text-amber-700">⚠ {local.avertissements.join(' ; ')}</p>}
            {local.equipements.length > 0 && <p className="text-[11px]"><b>Équipements de local :</b> {local.equipements.join(' · ')}</p>}
            {local.machines.length > 0 && <p className="text-[11px]"><b>Machines :</b> {local.machines.map((m) => `${m.nom} (${fmt(m.surface)} m²)`).join(' · ')}</p>}
            <div className="flex items-center justify-between border-t border-stone-100 pt-2"><h4 className="text-xs font-bold">Exigences</h4>{filtre}</div>
            <ListeExigences exigences={exigencesDuLocal(local)} isoSeul={isoSeul} />
          </div>
        ))}
        {onglet === 'surfaces' && <SurfacesTable plan={plan} selection={selection} onSelect={(id) => onSelect(id)} />}
        {onglet === 'checklist' && <div className="space-y-2"><div className="flex justify-end">{filtre}</div><Checklist points={points} isoSeul={isoSeul} statuts={plan.projet.statuts} /></div>}
        {onglet === 'zones' && (
          <div className="space-y-3">
            <div className="flex justify-end">{filtre}</div>
            {(['blanche', 'seche', 'interface', 'grise'] as Zone[]).filter((z) => z === 'grise' || plan.locaux.some((l) => l.zone === z)).map((z) => (
              <details key={z} open={z !== 'grise'} className="rounded-md border border-stone-200 p-2">
                <summary className="cursor-pointer text-sm font-semibold">{T.zones[z]} <span className="text-xs font-normal text-stone-500">({plan.locaux.filter((l) => l.zone === z).length} locaux)</span></summary>
                <div className="mt-2 space-y-2">
                  <div className="rounded-md bg-stone-50 p-2 text-[11px]">
                    <p className="mb-1 font-semibold">Locaux classés et justification</p>
                    <ul className="space-y-0.5">
                      {plan.locaux.filter((l) => l.zone === z).map((l) => {
                        const j = justificationZone(l);
                        return <li key={l.id}><b>{l.nom}</b> — {j.origines.filter((o) => !isoSeul || o.type === 'iso').map((o, i) => <span key={i} className="mr-1"><BadgeOrigine o={o} /></span>)}</li>;
                      })}
                    </ul>
                    {plan.locaux.some((l) => l.zone === z) && <p className="mt-1 text-stone-600">{justificationZone(plan.locaux.find((l) => l.zone === z)!).texte}</p>}
                  </div>
                  <ListeExigences exigences={exigencesDeZone(z)} isoSeul={isoSeul} />
                </div>
              </details>
            ))}
            <p className="text-[11px] text-stone-500">Autorité : {plan.projet.reglementaire.autorite || '—'} — {plan.projet.reglementaire.demarche || '—'} (à vérifier auprès de l’autorité).</p>
          </div>
        )}
      </div>
    </div>
  );
}
