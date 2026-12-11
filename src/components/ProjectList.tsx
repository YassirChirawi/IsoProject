import { useRef } from 'react';
import { T } from '../config/textes';
import type { Projet } from '../schema/projet';
import { Bouton, Card, dateFr, fmt, nbHypotheses } from './ui';

interface Props {
  projets: Projet[];
  courant: string | null;
  onOuvrir: (id: string) => void;
  onNouveauVierge: () => void;
  onDepuisDemo: () => void;
  onDupliquer: (id: string) => void;
  onRenommer: (id: string, nom: string) => void;
  onSupprimer: (id: string) => void;
  onExporter: (id: string) => void;
  onImporter: (texte: string) => void;
}

export default function ProjectList(p: Props) {
  const fichier = useRef<HTMLInputElement>(null);
  return (
    <div className="mx-auto max-w-6xl space-y-3 p-3 lg:p-6">
      <Card title={T.projets.titre} right={
        <div className="flex flex-wrap gap-1.5">
          <Bouton variante="primaire" onClick={p.onDepuisDemo}>{T.projets.depuisDemo}</Bouton>
          <Bouton onClick={p.onNouveauVierge}>{T.projets.nouveauVierge}</Bouton>
          <Bouton onClick={() => fichier.current?.click()}>{T.nav.importer}</Bouton>
          <input ref={fichier} type="file" accept="application/json,.json" className="hidden"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) p.onImporter(await f.text()); e.target.value = ''; }} />
        </div>
      }>
        {p.projets.length === 0 ? <p className="text-sm text-stone-500">{T.projets.aucun}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-stone-200 text-left text-xs text-stone-500">{T.projets.colonnes.map((c, i) => <th key={i} className="py-2 pr-3 font-medium">{c}</th>)}</tr></thead>
              <tbody>
                {p.projets.map((x) => (
                  <tr key={x.id} className={`border-b border-stone-100 ${x.id === p.courant ? 'bg-stone-50' : ''}`}>
                    <td className="py-2 pr-3">
                      <button className="text-left font-medium text-stone-900 hover:text-[var(--accent)] hover:underline" onClick={() => p.onOuvrir(x.id)}>{x.nom}</button>
                      <div className="text-[11px] text-stone-400">{x.fiche.cabinet.nom}{nbHypotheses(x) ? ` · ${T.hypothesesOuvertes(nbHypotheses(x))}` : ''}</div>
                    </td>
                    <td className="py-2 pr-3">{x.fiche.client.societe || x.fiche.client.representant || '—'}</td>
                    <td className="py-2 pr-3">{x.fiche.site.ville || '—'}</td>
                    <td className="py-2 pr-3 tabular-nums">{fmt(x.batiment.longueur * x.batiment.largeur)} m²</td>
                    <td className="py-2 pr-3 text-xs">{dateFr(x.majLe)}</td>
                    <td className="py-2">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Bouton variante="primaire" onClick={() => p.onOuvrir(x.id)}>{T.projets.ouvrir}</Bouton>
                        <Bouton onClick={() => p.onDupliquer(x.id)} title={T.projets.depuisProjet}>{T.projets.dupliquer}</Bouton>
                        <Bouton onClick={() => { const n = window.prompt(T.projets.nouveauNom, x.nom); if (n?.trim()) p.onRenommer(x.id, n.trim()); }}>{T.projets.renommer}</Bouton>
                        <Bouton onClick={() => p.onExporter(x.id)}>{T.nav.exporter}</Bouton>
                        <Bouton variante="danger" onClick={() => { if (window.confirm(T.projets.confirmerSuppression(x.nom))) p.onSupprimer(x.id); }}>{T.projets.supprimer}</Bouton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
