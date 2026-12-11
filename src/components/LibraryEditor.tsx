import { useRef, useState } from 'react';
import { T } from '../config/textes';
import { BIBLIOTHEQUE_DEFAUT } from '../library/defaut';
import type { Bibliotheque } from '../schema/projet';
import { exporterBibliothequeJSON, importerBibliothequeJSON, nouvelId } from '../store/projets';
import { EditeurTypeLigne, TableMachines } from './Sections';
import { Bouton, Card } from './ui';

export function telecharger(nom: string, contenu: string, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenu], { type }));
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function LibraryEditor({ bib, set }: { bib: Bibliotheque; set: (b: Bibliotheque) => void }) {
  const fichier = useRef<HTMLInputElement>(null);
  const [erreurs, setErreurs] = useState<string[]>([]);
  return (
    <div className="mx-auto max-w-5xl space-y-3 p-3 lg:p-6">
      <p className="rounded-md border border-sky-200 bg-sky-50 p-2 text-xs text-sky-900">
        La bibliothèque sert à préremplir les nouveaux projets. Chaque projet garde sa propre copie : modifier la bibliothèque ne change pas les projets existants.
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Bouton onClick={() => telecharger('bibliotheque-iso22716.json', exporterBibliothequeJSON(bib))}>Exporter la bibliothèque</Bouton>
        <Bouton onClick={() => fichier.current?.click()}>Importer une bibliothèque</Bouton>
        <Bouton variante="danger" onClick={() => { if (window.confirm('Rétablir la bibliothèque par défaut ?')) set(structuredClone(BIBLIOTHEQUE_DEFAUT)); }}>Rétablir par défaut</Bouton>
        <input ref={fichier} type="file" accept=".json,application/json" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0]; if (!f) return;
          const r = importerBibliothequeJSON(await f.text());
          if (r.ok) { set(r.valeur); setErreurs([]); } else setErreurs(r.erreurs);
          e.target.value = '';
        }} />
      </div>
      {erreurs.length > 0 && <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-2 text-xs text-red-800">{erreurs.map((x) => <div key={x}>{x}</div>)}</div>}

      <Card title="Types de lignes de production" right={
        <Bouton variante="primaire" onClick={() => set({ ...bib, lignes: [...bib.lignes, {
          id: nouvelId('ligne'), nom: 'Nouvelle ligne', description: '', zone: 'blanche', risque: 'modere', particularites: [],
          locaux: [{ role: 'fabrication', nom: 'Fabrication' }, { role: 'condPrimaire', nom: 'Conditionnement primaire' }], machines: [],
        }] })}>+ Type de ligne</Bouton>
      }>
        <div className="space-y-2">
          {bib.lignes.map((l) => {
            const maj = (patch: Partial<typeof l>) => set({ ...bib, lignes: bib.lignes.map((x) => (x.id === l.id ? { ...x, ...patch } : x)) });
            return (
              <details key={l.id} className="rounded-md border border-stone-200 px-3 py-2">
                <summary className="cursor-pointer text-sm font-medium">{l.nom} <span className="text-xs text-stone-500">· {T.zones[l.zone]} · {l.machines.length} machine(s)</span></summary>
                <div className="mt-2 space-y-2">
                  <input className="w-full rounded border border-stone-300 px-2 py-1 text-sm" value={l.nom} onChange={(e) => maj({ nom: e.target.value })} aria-label="Nom du type de ligne" />
                  {l.locaux.filter((x) => ['fabrication', 'cure', 'poudres'].includes(x.role)).map((x) => (
                    <label key={x.role} className="flex items-center gap-2 text-xs">
                      <span className="w-28 text-stone-500">Nom du local {T.roles[x.role].toLowerCase()}</span>
                      <input className="flex-1 rounded border border-stone-200 px-1.5 py-0.5" value={x.nom}
                        onChange={(e) => maj({ locaux: l.locaux.map((y) => (y.role === x.role ? { ...y, nom: e.target.value } : y)) })} />
                    </label>
                  ))}
                  <EditeurTypeLigne ligne={l} onChange={maj} />
                  <TableMachines machines={l.machines} roles={[...l.locaux.map((x) => x.role).filter((r) => r !== 'dangereux'), 'condSecondaire']} onChange={(machines) => maj({ machines })} />
                  <Bouton variante="danger" onClick={() => { if (window.confirm(`Supprimer le type « ${l.nom} » ?`)) set({ ...bib, lignes: bib.lignes.filter((x) => x.id !== l.id) }); }}>Supprimer ce type</Bouton>
                </div>
              </details>
            );
          })}
        </div>
      </Card>

      <Card title="Activités amont" right={
        <Bouton variante="primaire" onClick={() => set({ ...bib, activites: [...bib.activites, { id: nouvelId('act'), nom: 'Nouvelle activité', description: '', particularites: [], machines: [] }] })}>+ Activité</Bouton>
      }>
        <div className="space-y-2">
          {bib.activites.map((a) => {
            const maj = (patch: Partial<typeof a>) => set({ ...bib, activites: bib.activites.map((x) => (x.id === a.id ? { ...x, ...patch } : x)) });
            return (
              <details key={a.id} className="rounded-md border border-stone-200 px-3 py-2">
                <summary className="cursor-pointer text-sm font-medium">{a.nom}</summary>
                <div className="mt-2 space-y-2">
                  <input className="w-full rounded border border-stone-300 px-2 py-1 text-sm" value={a.nom} onChange={(e) => maj({ nom: e.target.value })} aria-label="Nom de l’activité" />
                  <TableMachines machines={a.machines} roles={['activite']} onChange={(machines) => maj({ machines })} />
                  <Bouton variante="danger" onClick={() => set({ ...bib, activites: bib.activites.filter((x) => x.id !== a.id) })}>Supprimer cette activité</Bouton>
                </div>
              </details>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
