// Rapport imprimable (PDF via l'impression du navigateur).
import { useMemo } from 'react';
import { FLUX_TYPES, type FluxType } from '../config/compatibilite';
import { LIBELLES_BASE, LIBELLES_DIMENSIONNEMENT } from '../config/dimensionnement';
import { PIECES_FOURNIES } from '../config/pays';
import { T } from '../config/textes';
import { checklist } from '../engine';
import type { Plan } from '../engine/types';
import { exigencesDuLocal } from '../library/exigences';
import { Checklist, ListeExigences } from './Details';
import Plan2D from './Plan2D';
import { BasculesFlux, LegendeZones } from './PlanView';
import SurfacesTable from './SurfacesTable';
import { dateFr, fmt } from './ui';

export const LIBELLES_STATUTS: Record<string, string> = {
  'batiment.dimensions': 'Dimensions et forme du bâtiment',
  'batiment.fauxPlafond': 'Hauteur du faux plafond technique',
  'batiment.facades': 'Façades : accessibilité et usages',
  personnel: 'Effectif et organisation du personnel',
  'personnel.repartition': 'Répartition hommes / femmes',
  'personnel.postesAdmin': 'Nombre de postes administratifs',
  stockage: 'Capacités de stockage (palettes)',
  'lignes.machines': 'Liste des machines et encombrements',
  reglementaire: 'Cadre réglementaire (à vérifier auprès de l’autorité)',
  'hypotheses.coefMachines': `${LIBELLES_DIMENSIONNEMENT.coefMachines[0]} et dégagement minimal`,
  'hypotheses.minProduction': LIBELLES_DIMENSIONNEMENT.minProduction[0],
  'hypotheses.m2Palette': LIBELLES_DIMENSIONNEMENT.m2Palette[0],
  'hypotheses.vestiaires': 'Ratios des vestiaires',
  'hypotheses.sanitaires': 'Ratios des sanitaires (droit du travail local)',
  'hypotheses.bureaux': 'Surface des bureaux',
  'hypotheses.pause': 'Surface de la salle de pause',
  'hypotheses.sas': 'Surfaces des sas',
  'hypotheses.base': `Surfaces de base (${Object.values(LIBELLES_BASE).slice(0, 4).join(', ')}…)`,
  'hypotheses.circulations': 'Réserve et largeurs de circulation',
  'hypotheses.geometrie': 'Largeur minimale et élancement des locaux',
  'hypotheses.pressions': 'Pressions et humidité (recommandations d’ingénierie)',
};

const TOUS: Record<FluxType, boolean> = Object.fromEntries(FLUX_TYPES.map((t) => [t, true])) as Record<FluxType, boolean>;
const AUCUN: Record<FluxType, boolean> = Object.fromEntries(FLUX_TYPES.map((t) => [t, false])) as Record<FluxType, boolean>;

function Entete({ plan, titre }: { plan: Plan; titre: string }) {
  const f = plan.projet.fiche;
  return (
    <div className="mb-2 flex items-end justify-between border-b-2 border-[var(--accent)] pb-1 text-[10px] text-stone-600">
      <span className="text-sm font-bold text-stone-900">{titre}</span>
      <span>{f.cabinet.nom} · {plan.projet.nom} · {f.client.societe || f.client.representant}</span>
    </div>
  );
}

export default function Report({ plan }: { plan: Plan }) {
  const p = plan.projet;
  const f = p.fiche;
  const points = useMemo(() => checklist(plan), [plan]);
  const hyp = Object.entries(p.statuts).filter(([, s]) => s === 'hypothese').map(([k]) => LIBELLES_STATUTS[k] ?? k);
  const pieces = p.reglementaire.pieces.split('\n').map((x) => x.trim()).filter(Boolean);
  if (plan.mode === 'vide') return null;
  return (
    <div className="print-only text-[11px] leading-snug text-stone-900">
      {/* Page de garde */}
      <section className="print-page flex min-h-[250mm] flex-col justify-between">
        <div className="flex items-center gap-3">
          {f.cabinet.logo ? <img src={f.cabinet.logo} alt="" className="h-16 w-16 object-contain" /> : <div className="flex h-16 w-16 items-center justify-center rounded bg-[var(--accent)] text-3xl font-black text-white">{(f.cabinet.nom || 'C')[0]}</div>}
          <div><p className="text-lg font-bold">{f.cabinet.nom}</p><p className="text-stone-500">{[f.consultant.nom, f.consultant.fonction].filter(Boolean).join(', ')}</p></div>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">Programme et plan des locaux — ISO 22716</p>
          <h1 className="mt-1 text-3xl font-bold">{p.nom}</h1>
          <p className="mt-3 text-base">{f.client.societe}</p>
          <p className="text-sm text-stone-600">{[f.client.representant, f.client.fonction].filter(Boolean).join(', ')}</p>
          <p className="mt-2 text-sm">{[f.site.adresse, f.site.ville, f.site.pays].filter(Boolean).join(', ')}</p>
          <table className="mt-6 text-sm">
            <tbody>
              <tr><td className="pr-6 text-stone-500">Date de visite</td><td>{dateFr(f.dateVisite)}</td></tr>
              <tr><td className="pr-6 text-stone-500">Démarrage visé</td><td>{dateFr(f.dateDemarrage)}</td></tr>
              <tr><td className="pr-6 text-stone-500">Surface du bâtiment</td><td>{fmt(plan.surface)} m² ({fmt(plan.L, 2)} × {fmt(plan.W, 2)} m)</td></tr>
              <tr><td className="pr-6 text-stone-500">Rapport édité le</td><td>{new Date().toLocaleDateString('fr-FR')}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="border-t border-stone-300 pt-2 text-[10px] text-stone-500">{T.piedDePage}</p>
      </section>

      {/* Fiche projet + hypothèses ouvertes */}
      <section className="print-page space-y-3">
        <Entete plan={plan} titre="Fiche projet" />
        {f.description && <p>{f.description}</p>}
        <div className="grid grid-cols-2 gap-4">
          <table><tbody>
            <tr><td className="pr-3 text-stone-500">Bâtiment</td><td>{fmt(plan.L, 2)} × {fmt(plan.W, 2)} m, hauteur {fmt(p.batiment.hauteur)} m, faux plafond {fmt(p.batiment.fauxPlafond)} m</td></tr>
            <tr><td className="pr-3 text-stone-500">Marche en avant</td><td>{plan.mode === 'U' ? 'en U' : 'linéaire'} : réception {T.facades[p.batiment.facadeReception]}, expédition {T.facades[p.batiment.facadeExpedition]}</td></tr>
            <tr><td className="pr-3 text-stone-500">Façades</td><td>{(['nord', 'sud', 'est', 'ouest'] as const).map((x) => `${T.facades[x]} : ${p.batiment.facades[x].accessible ? p.batiment.facades[x].usages.map((u) => T.usages[u]).join(', ') || 'accessible' : 'mitoyenne'}`).join(' ; ')}</td></tr>
            <tr><td className="pr-3 text-stone-500">Personnel</td><td>{p.personnel.effectif} pers. ({p.personnel.hommes} H / {p.personnel.femmes} F), {p.personnel.equipes} équipe(s), équipe max. {p.personnel.equipeMax}, {p.personnel.postesAdmin} poste(s) administratif(s)</td></tr>
          </tbody></table>
          <div>
            <p className="font-semibold">Lignes actives</p>
            <ul className="ml-4 list-disc">{p.lignes.filter((l) => l.active).map((l) => <li key={l.id}>{l.nom} — {T.zones[l.zone]}</li>)}</ul>
            {p.activites.some((a) => a.active) && <><p className="mt-1 font-semibold">Activités amont</p><ul className="ml-4 list-disc">{p.activites.filter((a) => a.active).map((a) => <li key={a.id}>{a.nom}</li>)}</ul></>}
            {f.lotsTechniques.length > 0 && <><p className="mt-1 font-semibold">Lots techniques</p><ul className="ml-4 list-disc">{f.lotsTechniques.map((x) => <li key={x}>{x}</li>)}</ul></>}
          </div>
        </div>
        <div>
          <h3 className="font-bold">Hypothèses ouvertes ({hyp.length})</h3>
          {hyp.length ? <ul className="ml-4 list-disc">{hyp.map((h) => <li key={h}>{h} — <i>à confirmer</i></li>)}</ul> : <p>Aucune : toutes les données sont confirmées.</p>}
        </div>
        <div>
          <h3 className="font-bold">Cadre réglementaire national (à vérifier auprès de l’autorité)</h3>
          <p>{p.reglementaire.pays} — {p.reglementaire.autorite} — {p.reglementaire.demarche}</p>
        </div>
      </section>

      {/* Plan coté A3 */}
      <section className="print-a3 print-page">
        <Entete plan={plan} titre="Plan coté" />
        <div className="h-[245mm] w-full"><Plan2D plan={plan} selection={null} onSelect={() => {}} flux={AUCUN} interactif={false} /></div>
        <LegendeZones />
      </section>

      {/* Plan des flux A3 */}
      <section className="print-a3 print-page">
        <Entete plan={plan} titre="Plan des flux" />
        <div className="h-[238mm] w-full"><Plan2D plan={plan} selection={null} onSelect={() => {}} flux={TOUS} portes={false} interactif={false} /></div>
        <div className="flex flex-wrap items-center gap-3"><BasculesFlux flux={TOUS} setFlux={() => {}} /></div>
        <p className="text-[10px] text-stone-600">
          {plan.croisements.length ? `${plan.croisements.length} croisement(s) de flux incompatibles signalé(s).` : 'Aucun croisement entre flux incompatibles.'}
          {plan.partagesTemporels.length ? ` ${plan.partagesTemporels.length} partage(s) de la circulation aval avec séparation dans le temps (choix de conception).` : ''}
        </p>
      </section>

      {/* Surfaces */}
      <section className="print-page"><Entete plan={plan} titre="Tableau des surfaces" /><SurfacesTable plan={plan} /></section>

      {/* Check-list */}
      <section className="print-page"><Entete plan={plan} titre="Check-list de conformité du plan" /><Checklist points={points} isoSeul={false} /></section>

      {/* Exigences par local */}
      <section className="print-page">
        <Entete plan={plan} titre="Exigences par local" />
        <div className="columns-2 gap-5 text-[9.5px]">
          {plan.locaux.map((l) => (
            <div key={l.id} className="mb-3">
              <h3 className="print-avoid mb-1 border-b border-stone-200 text-xs font-bold">{l.nom} — {T.zones[l.zone]}, {fmt(l.alloue)} m²</h3>
              <ListeExigences exigences={exigencesDuLocal(l)} isoSeul={false} />
            </div>
          ))}
        </div>
      </section>

      {/* Pièces pour l'autorité */}
      <section>
        <Entete plan={plan} titre="Pièces pour l’autorité nationale" />
        <p className="mb-1">La plateforme ne génère pas le dossier administratif ({p.reglementaire.demarche || 'démarche à préciser'}, {p.reglementaire.autorite || 'autorité à préciser'}).</p>
        <table className="w-full">
          <thead><tr className="border-b text-left"><th>Pièce attendue (à vérifier auprès de l’autorité)</th><th>Fournie par ce rapport</th></tr></thead>
          <tbody>
            {(pieces.length ? pieces : ['—']).map((x) => {
              const n = x.toLowerCase();
              const fournie = PIECES_FOURNIES.find((pf) => n.includes('flux') ? pf.includes('flux') : n.includes('surface') ? pf.includes('surfaces') : n.includes('plan') ? pf.startsWith('Plan coté') : false);
              return <tr key={x} className="border-b border-stone-100"><td className="py-0.5">{x}</td><td>{fournie ? `Oui : ${fournie}` : 'Non (à constituer)'}</td></tr>;
            })}
          </tbody>
        </table>
        <p className="mt-2 text-[10px] text-stone-500">{T.piedDePage}</p>
      </section>
    </div>
  );
}
