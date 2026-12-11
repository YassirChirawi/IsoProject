// Sections de saisie du projet : utilisées par l'assistant et par le panneau latéral.
import { useState } from 'react';
import { LIBELLES_BASE, LIBELLES_DIMENSIONNEMENT } from '../config/dimensionnement';
import { PIECES_FOURNIES, PRESETS_PAYS, reglementaireDepuisPreset, type PresetPays } from '../config/pays';
import { T } from '../config/textes';
import { activiteDepuisType, ligneDepuisType } from '../demo/demo';
import { genererProgramme } from '../engine/programme';
import { OPPOSEE } from '../engine/agencement';
import { nouvelId } from '../store/projets';
import type { Bibliotheque, Dimensionnement, FacadeId, LigneProjet, Machine, Particularite, Projet, RoleLocal, Usage } from '../schema/projet';
import { Bouton, Champ, NumField, Select, Statut, TextField, fmt } from './ui';

export interface SectionProps { projet: Projet; set: (p: Projet) => void; bib?: Bibliotheque }

const FACADES: FacadeId[] = ['nord', 'sud', 'est', 'ouest'];
const USAGES: Usage[] = ['reception', 'expedition', 'entreePersonnel', 'sortieDechets', 'maintenance'];

/** Compresse une image importée (logo) pour limiter l'occupation du stockage. */
export async function compresserImage(file: File, max = 240): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const webp = c.toDataURL('image/webp', 0.85);
    return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------------------------------------------------------------------
export function FicheSection({ projet: p, set }: SectionProps) {
  const f = p.fiche;
  const setF = (patch: Partial<Projet['fiche']>) => set({ ...p, fiche: { ...f, ...patch } });
  return (
    <div className="space-y-3">
      <TextField label="Nom du projet" value={p.nom} onChange={(v) => set({ ...p, nom: v })} />
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-1 text-xs font-bold uppercase tracking-wider text-stone-500">Cabinet</legend>
        <TextField label="Nom" value={f.cabinet.nom} onChange={(v) => setF({ cabinet: { ...f.cabinet, nom: v } })} />
        <Champ label="Couleur d’accent">
          <input type="color" className="h-9 w-full cursor-pointer rounded-md border border-stone-300" value={f.cabinet.couleur}
            onChange={(e) => setF({ cabinet: { ...f.cabinet, couleur: e.target.value } })} />
        </Champ>
        <Champ label="Logo (compressé automatiquement)">
          <div className="flex items-center gap-2">
            {f.cabinet.logo && <img src={f.cabinet.logo} alt="Logo du cabinet" className="h-9 w-9 rounded object-contain ring-1 ring-stone-200" />}
            <input type="file" accept="image/*" className="w-full text-xs"
              onChange={async (e) => { const fi = e.target.files?.[0]; if (fi) setF({ cabinet: { ...f.cabinet, logo: await compresserImage(fi) } }); }} />
            {f.cabinet.logo && <Bouton variante="lien" onClick={() => setF({ cabinet: { ...f.cabinet, logo: '' } })}>retirer</Bouton>}
          </div>
        </Champ>
      </fieldset>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-1 text-xs font-bold uppercase tracking-wider text-stone-500">Consultant ou interlocuteur du cabinet</legend>
        <TextField label="Nom" value={f.consultant.nom} onChange={(v) => setF({ consultant: { ...f.consultant, nom: v } })} />
        <TextField label="Fonction" value={f.consultant.fonction} onChange={(v) => setF({ consultant: { ...f.consultant, fonction: v } })} />
      </fieldset>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-1 text-xs font-bold uppercase tracking-wider text-stone-500">Client</legend>
        <div className="col-span-2"><TextField label="Société" value={f.client.societe} onChange={(v) => setF({ client: { ...f.client, societe: v } })} /></div>
        <TextField label="Représentant" value={f.client.representant} onChange={(v) => setF({ client: { ...f.client, representant: v } })} />
        <TextField label="Fonction" value={f.client.fonction} onChange={(v) => setF({ client: { ...f.client, fonction: v } })} />
      </fieldset>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-1 text-xs font-bold uppercase tracking-wider text-stone-500">Site</legend>
        <div className="col-span-2"><TextField label="Adresse" value={f.site.adresse} onChange={(v) => setF({ site: { ...f.site, adresse: v } })} /></div>
        <TextField label="Ville" value={f.site.ville} onChange={(v) => setF({ site: { ...f.site, ville: v } })} />
        <TextField label="Pays" value={f.site.pays} onChange={(v) => setF({ site: { ...f.site, pays: v } })} />
        <TextField label="Date de visite" type="date" value={f.dateVisite} onChange={(v) => setF({ dateVisite: v })} />
        <TextField label="Démarrage visé" type="date" value={f.dateDemarrage} onChange={(v) => setF({ dateDemarrage: v })} />
      </fieldset>
      <TextField label="Description du projet" multiline value={f.description} onChange={(v) => setF({ description: v })} />
      <TextField label="Lots techniques (un par ligne)" multiline value={f.lotsTechniques.join('\n')}
        onChange={(v) => setF({ lotsTechniques: v.split('\n').map((x) => x.trim()).filter(Boolean) })} />
    </div>
  );
}

// ---------------------------------------------------------------------------
export function ReglementaireSection({ projet: p, set }: SectionProps) {
  const r = p.reglementaire;
  const setR = (patch: Partial<Projet['reglementaire']>) => set({ ...p, reglementaire: { ...r, ...patch } });
  return (
    <div className="space-y-3">
      <Select label="Préréglage" value={r.preset}
        options={(Object.keys(PRESETS_PAYS) as PresetPays[]).map((k) => ({ v: k, l: PRESETS_PAYS[k].libelle }))}
        onChange={(v) => set({ ...p, reglementaire: reglementaireDepuisPreset(v), statuts: { ...p.statuts, reglementaire: 'hypothese' } })}
        badge={<Statut projet={p} cle="reglementaire" onChange={set} />} />
      <p className="rounded-md border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
        Préréglages fournis à titre indicatif : <strong>à vérifier auprès de l’autorité compétente</strong>.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <TextField label="Pays" value={r.pays} onChange={(v) => setR({ pays: v })} />
        <TextField label="Autorité compétente" value={r.autorite} onChange={(v) => setR({ autorite: v })} />
      </div>
      <TextField label="Démarche administrative" value={r.demarche} onChange={(v) => setR({ demarche: v })} />
      <TextField label="Pièces graphiques attendues (une par ligne)" multiline value={r.pieces} onChange={(v) => setR({ pieces: v })} />
      <div className="rounded-md bg-stone-50 p-2 text-xs text-stone-600">
        <p className="font-semibold">La plateforme ne génère pas le dossier administratif. Elle peut fournir :</p>
        <ul className="ml-4 list-disc">{PIECES_FOURNIES.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
export function BatimentSection({ projet: p, set }: SectionProps) {
  const b = p.batiment;
  const setB = (patch: Partial<Projet['batiment']>) => set({ ...p, batiment: { ...b, ...patch } });
  const setFacade = (f: FacadeId, patch: Partial<Projet['batiment']['facades']['nord']>) =>
    setB({ facades: { ...b.facades, [f]: { ...b.facades[f], ...patch } } });
  const mode = OPPOSEE[b.facadeReception] === b.facadeExpedition ? 'linéaire' : 'en U';
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs text-stone-600">Dimensions <Statut projet={p} cle="batiment.dimensions" onChange={set} /></div>
      <p className="rounded-md border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] text-sky-900"><b>Limite actuelle :</b> bâtiment rectangulaire sur un seul niveau. Les bâtiments en L, polygonaux ou à mezzanine ne sont pas encore pris en charge.</p>
      <div className="grid grid-cols-2 gap-2">
        <NumField label="Longueur (Ouest → Est)" suffix="m" value={b.longueur} onChange={(v) => setB({ longueur: v })} />
        <NumField label="Largeur (Sud → Nord)" suffix="m" value={b.largeur} onChange={(v) => setB({ largeur: v })} />
        <NumField label="Hauteur sous plafond" suffix="m" value={b.hauteur} onChange={(v) => setB({ hauteur: v })} />
        <NumField label="Faux plafond technique" suffix="m" value={b.fauxPlafond} onChange={(v) => setB({ fauxPlafond: v })}
          badge={<Statut projet={p} cle="batiment.fauxPlafond" onChange={set} />} aide="Hauteur sous faux plafond ; sert de hauteur de cloisons." />
        <NumField label="Angle du nord / haut du plan" suffix="°" step={5} value={b.angleNord} onChange={(v) => setB({ angleNord: v })} />
        <div className="text-xs text-stone-600">
          Surface : <strong className="text-stone-900">{fmt((b.longueur || 0) * (b.largeur || 0))} m²</strong>
          <div className="mt-1">Marche en avant : <strong>{mode}</strong></div>
        </div>
      </div>
      <div>
        <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-500">Façades <Statut projet={p} cle="batiment.facades" onChange={set} /></div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead><tr className="text-stone-500"><th className="text-left">Façade</th><th>Accessible</th>{USAGES.map((u) => <th key={u} className="px-1">{T.usages[u]}</th>)}</tr></thead>
            <tbody>
              {FACADES.map((f) => (
                <tr key={f} className="border-t border-stone-100">
                  <td className="py-1 font-medium">{T.facades[f]}</td>
                  <td className="text-center"><input type="checkbox" checked={b.facades[f].accessible} onChange={(e) => setFacade(f, { accessible: e.target.checked })} aria-label={`${T.facades[f]} accessible`} /></td>
                  {USAGES.map((u) => (
                    <td key={u} className="text-center">
                      <input type="checkbox" disabled={!b.facades[f].accessible} checked={b.facades[f].usages.includes(u)} aria-label={`${T.facades[f]} : ${T.usages[u]}`}
                        onChange={(e) => setFacade(f, { usages: e.target.checked ? [...b.facades[f].usages, u] : b.facades[f].usages.filter((x) => x !== u) })} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-[11px] text-stone-400">Une façade non accessible est mitoyenne (hachurée sur le plan).</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Select label="Façade de réception" value={b.facadeReception} options={FACADES.map((f) => ({ v: f, l: T.facades[f] }))} onChange={(v) => setB({ facadeReception: v })} />
        <Select label="Façade d’expédition" value={b.facadeExpedition} options={FACADES.map((f) => ({ v: f, l: T.facades[f] }))} onChange={(v) => setB({ facadeExpedition: v })} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
export function PersonnelSection({ projet: p, set }: SectionProps) {
  const e = p.personnel;
  const setE = (patch: Partial<Projet['personnel']>) => set({ ...p, personnel: { ...e, ...patch } });
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs text-stone-500">Ensemble du personnel <Statut projet={p} cle="personnel" enfants={['personnel.repartition', 'personnel.postesAdmin']} onChange={set} /></div>
      <div className="grid grid-cols-2 gap-2">
        <NumField label="Effectif total" step={1} value={e.effectif} onChange={(v) => setE({ effectif: v })} />
        <NumField label="Équipe la plus nombreuse" step={1} value={e.equipeMax} onChange={(v) => setE({ equipeMax: v })} />
        <NumField label="Hommes" step={1} value={e.hommes} onChange={(v) => setE({ hommes: v })} badge={<Statut projet={p} cle="personnel.repartition" onChange={set} />} />
        <NumField label="Femmes" step={1} value={e.femmes} onChange={(v) => setE({ femmes: v })} />
        <NumField label="Nombre d’équipes" step={1} value={e.equipes} onChange={(v) => setE({ equipes: v })} />
        <NumField label="Postes administratifs" step={1} value={e.postesAdmin} onChange={(v) => setE({ postesAdmin: v })} badge={<Statut projet={p} cle="personnel.postesAdmin" onChange={set} />} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
const ROLES_LIGNE: RoleLocal[] = ['fabrication', 'stockageVrac', 'condPrimaire', 'cure', 'poudres', 'dangereux'];
const PARTICULARITES: Particularite[] = ['eau', 'confinement', 'depression', 'humidite', 'cure', 'incendie', 'vapeur', 'corrosif', 'poussieres'];

export function LignesSection({ projet: p, set, bib }: SectionProps) {
  const [nom, setNom] = useState('');
  const [zone, setZone] = useState<'blanche' | 'seche'>('blanche');
  const absentes = (bib?.lignes ?? []).filter((t) => !p.lignes.some((l) => l.typeId === t.id));
  const actAbsentes = (bib?.activites ?? []).filter((t) => !p.activites.some((a) => a.typeId === t.id));
  const majLigne = (id: string, patch: Partial<LigneProjet>) => set({ ...p, lignes: p.lignes.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  return (
    <div className="space-y-3">
      <ul className="space-y-1.5">
        {p.lignes.map((l) => (
          <li key={l.id} className={`rounded-md border px-2.5 py-2 ${l.active ? 'border-stone-200 bg-white' : 'border-dashed border-stone-300 bg-stone-50'}`}>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={l.active} onChange={(e) => majLigne(l.id, { active: e.target.checked })} />
              <span className="flex-1">
                <span className={`block text-sm ${l.active ? '' : 'text-stone-400'}`}>{l.nom}</span>
                <span className="text-[11px] text-stone-500">
                  {T.zones[l.zone]} · risque {T.risques[l.risque]}{l.particularites.length ? ` · ${l.particularites.map((x) => T.particularites[x]).join(', ')}` : ''}
                </span>
              </span>
              {l.typeId.startsWith('perso') && <Bouton variante="lien" onClick={() => set({ ...p, lignes: p.lignes.filter((x) => x.id !== l.id) })}>supprimer</Bouton>}
            </label>
          </li>
        ))}
      </ul>
      {absentes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {absentes.map((t) => <Bouton key={t.id} onClick={() => set({ ...p, lignes: [...p.lignes, ligneDepuisType(t)] })}>+ {t.nom}</Bouton>)}
        </div>
      )}
      <div className="rounded-md border border-stone-200 p-2">
        <p className="mb-1 text-xs font-semibold">Ligne personnalisée</p>
        <div className="flex flex-wrap gap-2">
          <input className="min-w-0 flex-1 rounded-md border border-stone-300 px-2 py-1 text-sm" placeholder="Nom de la ligne" value={nom} onChange={(e) => setNom(e.target.value)} />
          <select className="rounded-md border border-stone-300 px-1 text-sm" value={zone} onChange={(e) => setZone(e.target.value as 'blanche' | 'seche')}>
            <option value="blanche">Blanche</option><option value="seche">Sèche</option>
          </select>
          <Bouton variante="primaire" disabled={!nom.trim()} onClick={() => {
            const id = nouvelId('perso');
            set({ ...p, lignes: [...p.lignes, {
              id, typeId: id, active: true, nom: nom.trim(), description: '', zone, risque: zone === 'blanche' ? 'eleve' : 'faible', particularites: [],
              locaux: [{ role: 'fabrication', nom: `Fabrication ${nom.trim()}` }, { role: 'condPrimaire', nom: 'Conditionnement primaire' }],
              machines: [{ id: nouvelId('m'), nom: 'Cuve', surface: 2, quantite: 1, hauteur: 1.8, local: 'fabrication' }],
            }] });
            setNom('');
          }}>Ajouter</Bouton>
        </div>
      </div>
      <div>
        <p className="mb-1 text-xs font-bold uppercase tracking-wider text-stone-500">Activités amont (zone Grise)</p>
        <ul className="space-y-1">
          {p.activites.map((a) => (
            <li key={a.id}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={a.active}
                  onChange={(e) => set({ ...p, activites: p.activites.map((x) => (x.id === a.id ? { ...x, active: e.target.checked } : x)) })} />
                {a.nom}
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {actAbsentes.map((t) => <Bouton key={t.id} onClick={() => set({ ...p, activites: [...p.activites, activiteDepuisType(t)] })}>+ {t.nom}</Bouton>)}
          <Bouton onClick={() => {
            const n = window.prompt('Nom de l’activité amont personnalisée');
            if (n?.trim()) {
              const id = nouvelId('perso');
              set({ ...p, activites: [...p.activites, { id, typeId: id, active: true, nom: n.trim(), description: '', particularites: [], machines: [] }] });
            }
          }}>+ Activité personnalisée</Bouton>
        </div>
      </div>
    </div>
  );
}

/** Éditeur des particularités et des locaux d'une ligne (bibliothèque ou projet). */
export function EditeurTypeLigne({ ligne, onChange }: { ligne: Pick<LigneProjet, 'particularites' | 'locaux' | 'zone' | 'risque'>; onChange: (patch: Partial<LigneProjet>) => void }) {
  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex flex-wrap gap-2">
        <select className="rounded border border-stone-300 px-1 py-0.5" value={ligne.zone} onChange={(e) => onChange({ zone: e.target.value as 'blanche' | 'seche' })}>
          <option value="blanche">Zone Blanche</option><option value="seche">Zone Sèche</option>
        </select>
        <select className="rounded border border-stone-300 px-1 py-0.5" value={ligne.risque} onChange={(e) => onChange({ risque: e.target.value as LigneProjet['risque'] })}>
          {(['eleve', 'modere', 'faible'] as const).map((r) => <option key={r} value={r}>risque {T.risques[r]}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {PARTICULARITES.map((x) => (
          <label key={x} className="flex items-center gap-1">
            <input type="checkbox" checked={ligne.particularites.includes(x)}
              onChange={(e) => onChange({ particularites: e.target.checked ? [...ligne.particularites, x] : ligne.particularites.filter((y) => y !== x) })} />
            {T.particularites[x]}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <span className="font-semibold text-stone-500">Locaux générés :</span>
        {ROLES_LIGNE.map((r) => (
          <label key={r} className="flex items-center gap-1">
            <input type="checkbox" checked={ligne.locaux.some((l) => l.role === r)}
              onChange={(e) => onChange({ locaux: e.target.checked ? [...ligne.locaux, { role: r, nom: T.roles[r] }] : ligne.locaux.filter((l) => l.role !== r) })} />
            {T.roles[r]}
          </label>
        ))}
      </div>
    </div>
  );
}

/** Tableau éditable de machines. */
export function TableMachines({ machines, roles, onChange }: { machines: Machine[]; roles: RoleLocal[]; onChange: (m: Machine[]) => void }) {
  const maj = (id: string, patch: Partial<Machine>) => onChange(machines.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  return (
    <div>
      <table className="w-full text-xs">
        <thead><tr className="text-stone-500"><th className="text-left font-medium">Machine</th><th className="w-14 font-medium">m² / u.</th><th className="w-11 font-medium">Qté</th><th className="w-14 font-medium">haut. m</th><th className="font-medium">Local</th><th className="w-5" /></tr></thead>
        <tbody>
          {machines.map((m) => (
            <tr key={m.id}>
              <td className="py-0.5 pr-1"><input className="w-full rounded border border-stone-200 px-1.5 py-1" value={m.nom} aria-label="Nom" onChange={(e) => maj(m.id, { nom: e.target.value })} /></td>
              <td className="py-0.5 pr-1"><input type="number" step={0.5} min={0} className="w-full rounded border border-stone-200 px-1 py-1 text-right" aria-label="Encombrement m²" value={Number.isFinite(m.surface) ? m.surface : ''} onChange={(e) => maj(m.id, { surface: parseFloat(e.target.value) })} /></td>
              <td className="py-0.5 pr-1"><input type="number" step={1} min={1} className="w-full rounded border border-stone-200 px-1 py-1 text-right" aria-label="Quantité" value={m.quantite ?? 1} onChange={(e) => { const q = parseInt(e.target.value, 10); maj(m.id, { quantite: Number.isFinite(q) && q >= 1 ? q : 1 }); }} /></td>
              <td className="py-0.5 pr-1"><input type="number" step={0.1} min={0} className="w-full rounded border border-stone-200 px-1 py-1 text-right" aria-label="Hauteur" value={Number.isFinite(m.hauteur) ? m.hauteur : ''} onChange={(e) => maj(m.id, { hauteur: parseFloat(e.target.value) })} /></td>
              <td className="py-0.5 pr-1">
                <select className="w-full rounded border border-stone-200 px-1 py-1" value={m.local} onChange={(e) => maj(m.id, { local: e.target.value as RoleLocal })}>
                  {[...new Set([...roles, m.local])].map((r) => <option key={r} value={r}>{T.roles[r]}</option>)}
                </select>
              </td>
              <td><button title="Supprimer" className="px-1 text-stone-400 hover:text-red-600" onClick={() => onChange(machines.filter((x) => x.id !== m.id))}>✕</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <Bouton variante="lien" onClick={() => onChange([...machines, { id: nouvelId('m'), nom: 'Nouvelle machine', surface: 1, quantite: 1, hauteur: 1.5, local: roles[0] ?? 'fabrication' }])}>+ Ajouter une machine</Bouton>
    </div>
  );
}

export function MachinesSection({ projet: p, set }: SectionProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs text-stone-500">Listes préremplies depuis la bibliothèque <Statut projet={p} cle="lignes.machines" onChange={set} /></div>
      {p.lignes.filter((l) => l.active).map((l) => (
        <details key={l.id} className="rounded-md border border-stone-200 px-2.5 py-1.5" open={p.lignes.filter((x) => x.active).length <= 2}>
          <summary className="cursor-pointer text-sm font-medium">{l.nom} <span className="text-xs text-stone-500">({fmt(l.machines.reduce((s, m) => s + (m.surface || 0) * (m.quantite ?? 1), 0))} m²)</span></summary>
          <div className="mt-2 space-y-2">
            <EditeurTypeLigne ligne={l} onChange={(patch) => set({ ...p, lignes: p.lignes.map((x) => (x.id === l.id ? { ...x, ...patch } : x)) })} />
            <TableMachines machines={l.machines} roles={[...l.locaux.map((x) => x.role).filter((r) => r !== 'dangereux'), 'condSecondaire']}
              onChange={(machines) => set({ ...p, lignes: p.lignes.map((x) => (x.id === l.id ? { ...x, machines } : x)) })} />
          </div>
        </details>
      ))}
      {p.activites.filter((a) => a.active).map((a) => (
        <details key={a.id} className="rounded-md border border-stone-200 px-2.5 py-1.5">
          <summary className="cursor-pointer text-sm font-medium">{a.nom}</summary>
          <TableMachines machines={a.machines} roles={['activite']}
            onChange={(machines) => set({ ...p, activites: p.activites.map((x) => (x.id === a.id ? { ...x, machines } : x)) })} />
        </details>
      ))}
    </div>
  );
}

export function StockageSection({ projet: p, set }: SectionProps) {
  const lib = { mp: 'Matières premières', ac: 'Articles de conditionnement', pf: 'Produits finis', quarantaine: 'Quarantaine' } as const;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2"><Statut projet={p} cle="stockage" onChange={set} /></div>
      {(Object.keys(lib) as (keyof typeof lib)[]).map((k) => {
        const s = p.stockage[k];
        const setS = (patch: Partial<typeof s>) => set({ ...p, stockage: { ...p.stockage, [k]: { ...s, ...patch } } });
        return (
          <div key={k} className="grid grid-cols-2 gap-2">
            <NumField label={`${lib[k]} : palettes`} step={1} value={s.palettes} onChange={(v) => setS({ palettes: v })} />
            <NumField label="ou surface imposée" suffix="m²" step={1} value={s.surfaceImposee ?? NaN}
              onChange={(v) => setS({ surfaceImposee: Number.isFinite(v) && v > 0 ? v : null })} aide={s.surfaceImposee ? '' : `${fmt(s.palettes * p.hypotheses.m2Palette)} m² calculés`} />
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
const GROUPES: [string, (keyof Omit<Dimensionnement, 'base'>)[]][] = [
  ['hypotheses.coefMachines', ['coefMachines', 'ratioDegagement']],
  ['hypotheses.minProduction', ['minProduction']],
  ['hypotheses.m2Palette', ['m2Palette']],
  ['hypotheses.vestiaires', ['vestiaireParPersonne', 'vestiaireMin']],
  ['hypotheses.sanitaires', ['sanitaireParCabinet', 'personnesParCabinet']],
  ['hypotheses.bureaux', ['bureauParPoste']],
  ['hypotheses.pause', ['pauseParPersonne', 'pauseMin']],
  ['hypotheses.sas', ['sasPersonnel', 'sasMatieres']],
  ['hypotheses.circulations', ['reserveCirculation', 'largeurCircPersonnel', 'largeurCircMatieres']],
  ['hypotheses.geometrie', ['largeurMinLocal', 'ratioMax']],
  ['hypotheses.pressions', ['pressionBlanche', 'pressionPoudres', 'hrPoudres']],
];

export function HypothesesSection({ projet: p, set }: SectionProps) {
  const h = p.hypotheses;
  const setH = (patch: Partial<Dimensionnement>) => set({ ...p, hypotheses: { ...h, ...patch } });
  return (
    <div className="space-y-3">
      {GROUPES.map(([cle, champs]) => (
        <div key={cle} className="rounded-md border border-stone-100 p-2">
          <div className="mb-1"><Statut projet={p} cle={cle} onChange={set} /></div>
          <div className="grid grid-cols-2 gap-2">
            {champs.map((c) => (
              <NumField key={c} label={LIBELLES_DIMENSIONNEMENT[c][0]} suffix={LIBELLES_DIMENSIONNEMENT[c][1]} value={h[c]} step={c === 'reserveCirculation' ? 0.01 : 0.1}
                onChange={(v) => setH({ [c]: v } as Partial<Dimensionnement>)} />
            ))}
          </div>
          {cle === 'hypotheses.sanitaires' && <p className="mt-1 text-[11px] text-rose-700">À vérifier selon le droit du travail local.</p>}
          {cle === 'hypotheses.pressions' && <p className="mt-1 text-[11px] text-teal-700">Recommandations d’ingénierie : l’ISO 22716 ne fixe ni pression ni classe d’air (§ 4.8).</p>}
        </div>
      ))}
      <div className="rounded-md border border-stone-100 p-2">
        <div className="mb-1 flex items-center gap-2 text-xs font-semibold">Surfaces de base <Statut projet={p} cle="hypotheses.base" onChange={set} /></div>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(LIBELLES_BASE) as (keyof Dimensionnement['base'])[]).map((k) => (
            <NumField key={k} label={LIBELLES_BASE[k]} suffix="m²" step={1} value={h.base[k]} onChange={(v) => setH({ base: { ...h.base, [k]: v } })} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
export function SurchargesSection({ projet: p, set }: SectionProps) {
  const sansSurcharge = { ...p, surcharges: {} };
  const locaux = genererProgramme(sansSurcharge).locaux.filter((l) => l.type !== 'ajoute');
  const setS = (id: string, patch: Partial<Projet['surcharges'][string]>) => {
    const s = { ...(p.surcharges[id] ?? {}), ...patch };
    const vide = !s.supprime && !s.nom && (s.surface == null) && !s.justification;
    const surcharges = { ...p.surcharges };
    if (vide) delete surcharges[id]; else surcharges[id] = s;
    set({ ...p, surcharges });
  };
  const [nouveau, setNouveau] = useState({ nom: '', bande: 'aval' as const as Projet['locauxAjoutes'][number]['bande'], zone: 'grise' as Projet['locauxAjoutes'][number]['zone'], surface: 10 });
  return (
    <div className="space-y-2">
      <p className="text-[11px] text-stone-500">Une surface imposée prime sur la formule. La suppression d’un local exigé par la check-list exige une justification et fait passer le point correspondant à « À corriger ».</p>
      <div className="max-h-[420px] overflow-y-auto">
        <table className="w-full text-xs">
          <thead><tr className="text-stone-500"><th className="text-left font-medium">Local</th><th className="w-16 font-medium">m² imposés</th><th className="w-10 font-medium">Suppr.</th></tr></thead>
          <tbody>
            {locaux.map((l) => {
              const s = p.surcharges[l.id] ?? {};
              return (
                <tr key={l.id} className="border-t border-stone-100 align-top">
                  <td className="py-1 pr-1">
                    <input className="w-full rounded border border-stone-200 px-1.5 py-0.5" value={s.nom ?? ''} placeholder={l.nom} aria-label={`Nom personnalisé pour ${l.nom}`}
                      onChange={(e) => setS(l.id, { nom: e.target.value || undefined })} />
                    {s.supprime && (
                      <input className={`mt-1 w-full rounded border px-1.5 py-0.5 ${s.justification?.trim() ? 'border-stone-200' : 'border-red-400 bg-red-50'}`}
                        placeholder="Justification obligatoire" value={s.justification ?? ''} onChange={(e) => setS(l.id, { justification: e.target.value })} />
                    )}
                  </td>
                  <td className="py-1 pr-1"><input type="number" min={0} className="w-full rounded border border-stone-200 px-1 py-0.5 text-right" placeholder={fmt(l.requis)}
                    value={s.surface ?? ''} onChange={(e) => { const v = parseFloat(e.target.value); setS(l.id, { surface: Number.isFinite(v) && v > 0 ? v : null }); }} /></td>
                  <td className="py-1 text-center"><input type="checkbox" checked={!!s.supprime} aria-label={`Supprimer ${l.nom}`} onChange={(e) => setS(l.id, { supprime: e.target.checked })} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="rounded-md border border-stone-200 p-2">
        <p className="mb-1 text-xs font-semibold">Ajouter un local</p>
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <input className="col-span-2 rounded border border-stone-300 px-2 py-1" placeholder="Nom du local" value={nouveau.nom} onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })} />
          <select className="rounded border border-stone-300 px-1 py-1" value={nouveau.bande} onChange={(e) => setNouveau({ ...nouveau, bande: e.target.value as typeof nouveau.bande })}>
            {(['amont', 'interface', 'production', 'aval'] as const).map((b) => <option key={b} value={b}>{T.bandes[b]}</option>)}
          </select>
          <select className="rounded border border-stone-300 px-1 py-1" value={nouveau.zone} onChange={(e) => setNouveau({ ...nouveau, zone: e.target.value as typeof nouveau.zone })}>
            {(['grise', 'interface', 'blanche', 'seche'] as const).map((z) => <option key={z} value={z}>{T.zones[z]}</option>)}
          </select>
          <input type="number" className="rounded border border-stone-300 px-2 py-1" value={nouveau.surface} onChange={(e) => setNouveau({ ...nouveau, surface: parseFloat(e.target.value) })} />
          <Bouton variante="primaire" disabled={!nouveau.nom.trim() || !(nouveau.surface > 0)}
            onClick={() => { set({ ...p, locauxAjoutes: [...p.locauxAjoutes, { id: nouvelId('ajout'), ...nouveau, nom: nouveau.nom.trim(), zone: nouveau.bande === 'production' ? (nouveau.zone === 'grise' ? 'blanche' : nouveau.zone) : nouveau.zone }] }); setNouveau({ ...nouveau, nom: '' }); }}>
            Ajouter
          </Bouton>
        </div>
        {p.locauxAjoutes.map((a) => (
          <div key={a.id} className="mt-1 flex items-center justify-between text-xs">
            <span>{a.nom} · {T.bandes[a.bande]} · {fmt(a.surface)} m²</span>
            <Bouton variante="lien" onClick={() => set({ ...p, locauxAjoutes: p.locauxAjoutes.filter((x) => x.id !== a.id) })}>retirer</Bouton>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Validation d'une étape de l'assistant : liste des messages bloquants. */
export function validerEtape(i: number, p: Projet): string[] {
  const e: string[] = [];
  const b = p.batiment, pe = p.personnel;
  switch (i) {
    case 0:
      if (!p.nom.trim()) e.push('Donnez un nom au projet.');
      if (!p.fiche.cabinet.nom.trim()) e.push('Indiquez le nom du cabinet.');
      if (!p.fiche.client.societe.trim() && !p.fiche.client.representant.trim()) e.push('Indiquez la société cliente ou son représentant.');
      break;
    case 1:
      if (!p.reglementaire.pays.trim()) e.push('Indiquez le pays (ou choisissez un préréglage).');
      break;
    case 2:
      if (!(b.longueur >= 3) || !(b.largeur >= 3)) e.push('Longueur et largeur doivent être d’au moins 3 m.');
      if (!(b.hauteur > 0) || !(b.fauxPlafond > 0) || b.fauxPlafond >= b.hauteur) e.push('Le faux plafond doit être plus bas que la hauteur sous plafond.');
      if (!b.facades[b.facadeReception].accessible) e.push('La façade de réception doit être accessible.');
      if (!b.facades[b.facadeExpedition].accessible) e.push('La façade d’expédition doit être accessible.');
      if (!b.facades[b.facadeReception].usages.includes('reception')) e.push('La façade de réception doit autoriser l’usage « Réception ».');
      if (!b.facades[b.facadeExpedition].usages.includes('expedition')) e.push('La façade d’expédition doit autoriser l’usage « Expédition ».');
      break;
    case 3:
      if (!(pe.effectif >= 1)) e.push('L’effectif doit être d’au moins 1 personne.');
      if (Math.round(pe.hommes + pe.femmes) !== Math.round(pe.effectif)) e.push('Hommes + femmes doit être égal à l’effectif total.');
      if (!(pe.equipeMax >= 1) || pe.equipeMax > pe.effectif) e.push('L’équipe la plus nombreuse doit être comprise entre 1 et l’effectif.');
      if (!(pe.equipes >= 1)) e.push('Au moins une équipe.');
      break;
    case 4:
      if (!p.lignes.some((l) => l.active)) e.push('Activez au moins une ligne de production.');
      break;
    case 5:
      for (const l of p.lignes.filter((x) => x.active))
        if (l.machines.some((m) => !m.nom.trim() || !(m.surface >= 0))) e.push(`Machines incomplètes : ${l.nom}.`);
      for (const k of ['mp', 'ac', 'pf', 'quarantaine'] as const) if (!(p.stockage[k].palettes >= 0)) e.push('Nombre de palettes invalide.');
      break;
    case 6:
      if (!(p.hypotheses.reserveCirculation >= 0 && p.hypotheses.reserveCirculation <= 0.5)) e.push('La réserve de circulation doit être comprise entre 0 et 0,5.');
      if (!(p.hypotheses.coefMachines >= 1)) e.push('Le coefficient d’emprise doit être ≥ 1.');
      break;
  }
  return e;
}
