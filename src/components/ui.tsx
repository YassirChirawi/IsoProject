import { useId, type ReactNode } from 'react';
import { libelleOrigine, type Origine } from '../config/origines';
import { T } from '../config/textes';
import type { Projet } from '../schema/projet';

export const fmt = (v: number, d = 1) =>
  Number.isFinite(v) ? v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–';

export const dateFr = (iso: string) => {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR');
};

export const nbHypotheses = (p: Projet) => Object.values(p.statuts).filter((s) => s === 'hypothese').length;

/** Badge de statut d'une donnée ; cliquable pour basculer le statut. */
export function Statut({ projet, cle, enfants = [], onChange }: { projet: Projet; cle: string; enfants?: string[]; onChange?: (p: Projet) => void }) {
  // Un groupe est « hypothèse » dès qu'un de ses éléments l'est.
  const cles = [cle, ...enfants];
  const hyp = cles.some((k) => projet.statuts[k] === 'hypothese');
  const basculer = () => onChange?.({ ...projet, statuts: { ...projet.statuts, ...Object.fromEntries(cles.map((k) => [k, hyp ? 'confirme' : 'hypothese'])) } });
  return (
    <button type="button" onClick={basculer} title={T.basculerStatut} disabled={!onChange}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
        hyp ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>
      <span aria-hidden>{hyp ? '⚠' : '✓'}</span>{hyp ? T.hypothese : T.confirme}
    </button>
  );
}

const STYLE_ORIGINE: Record<Origine['type'], string> = {
  iso: 'border-sky-400 bg-sky-50 text-sky-800',
  conception: 'border-violet-300 bg-violet-50 text-violet-800',
  ingenierie: 'border-teal-300 bg-teal-50 text-teal-800',
  securite: 'border-orange-300 bg-orange-50 text-orange-800',
  national: 'border-rose-300 bg-rose-50 text-rose-800',
  client: 'border-stone-400 bg-stone-100 text-stone-700',
};

export function BadgeOrigine({ o }: { o: Origine }) {
  return <span className={`inline-block whitespace-nowrap rounded border px-1.5 py-px text-[10px] font-semibold ${STYLE_ORIGINE[o.type]}`}>{libelleOrigine(o)}</span>;
}

export function Card({ title, right, children, className = '', pad = true }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`rounded-lg border border-stone-200 bg-white shadow-sm ${className}`}>
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-3 py-2">
          <h2 className="text-sm font-semibold text-stone-800">{title}</h2>
          {right}
        </header>
      )}
      <div className={pad ? 'p-3' : ''}>{children}</div>
    </section>
  );
}

export function Champ({ label, children, badge, aide, htmlFor }: { label: string; children: ReactNode; badge?: ReactNode; aide?: string; htmlFor?: string }) {
  return (
    <div className="block">
      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-stone-600">
        <label htmlFor={htmlFor}>{label}</label> {badge}
      </div>
      {children}
      {aide && <span className="mt-0.5 block text-[11px] text-stone-400">{aide}</span>}
    </div>
  );
}

const inputCls = 'w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]';

export function NumField({ label, value, onChange, step = 0.1, min, suffix, badge, aide }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; suffix?: string; badge?: ReactNode; aide?: string;
}) {
  const id = useId();
  return (
    <Champ label={label} badge={badge} aide={aide} htmlFor={id}>
      <span className="relative block">
        <input id={id} type="number" inputMode="decimal" step={step} min={min} className={`${inputCls} ${suffix ? 'pr-10' : ''}`}
          value={Number.isFinite(value) ? value : ''} onChange={(e) => onChange(parseFloat(e.target.value.replace(',', '.')))} />
        {suffix && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-stone-500">{suffix}</span>}
      </span>
    </Champ>
  );
}

export function TextField({ label, value, onChange, badge, type = 'text', multiline, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; badge?: ReactNode; type?: string; multiline?: boolean; placeholder?: string;
}) {
  const id = useId();
  return (
    <Champ label={label} badge={badge} htmlFor={id}>
      {multiline
        ? <textarea id={id} rows={3} className={inputCls} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} type={type} className={inputCls} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </Champ>
  );
}

export function Select<V extends string>({ label, value, options, onChange, badge }: {
  label: string; value: V; options: { v: V; l: string }[]; onChange: (v: V) => void; badge?: ReactNode;
}) {
  const id = useId();
  return (
    <Champ label={label} badge={badge} htmlFor={id}>
      <select id={id} className={inputCls} value={value} onChange={(e) => onChange(e.target.value as V)}>
        {options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
    </Champ>
  );
}

export function Bouton({ children, onClick, variante = 'secondaire', title, type = 'button', disabled, className = '' }: {
  children: ReactNode; onClick?: () => void; variante?: 'primaire' | 'secondaire' | 'danger' | 'lien'; title?: string; type?: 'button' | 'submit'; disabled?: boolean; className?: string;
}) {
  const c = {
    primaire: 'bg-[var(--accent)] text-white hover:brightness-95 border-transparent',
    secondaire: 'bg-white text-stone-700 hover:bg-stone-50 border-stone-300',
    danger: 'bg-white text-red-700 hover:bg-red-50 border-red-300',
    lien: 'border-transparent bg-transparent text-[var(--accent)] hover:underline px-1',
  }[variante];
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-40 ${c} ${className}`}>
      {children}
    </button>
  );
}

export function PillStatut({ s }: { s: 'conforme' | 'aCorriger' | 'aVerifier' | 'nonApplicable' }) {
  const c = { conforme: 'bg-emerald-50 text-emerald-800 border-emerald-300', aCorriger: 'bg-red-50 text-red-800 border-red-300', aVerifier: 'bg-amber-50 text-amber-900 border-amber-400', nonApplicable: 'bg-stone-100 text-stone-600 border-stone-300' }[s];
  return <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${c}`}>{T.statut[s]}</span>;
}

export function Onglets<K extends string>({ onglets, actif, onChange }: { onglets: { k: K; l: ReactNode }[]; actif: K; onChange: (k: K) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-stone-200">
      {onglets.map((o) => (
        <button key={o.k} role="tab" aria-selected={actif === o.k} onClick={() => onChange(o.k)}
          className={`whitespace-nowrap border-b-2 px-3 py-2 text-xs font-semibold ${actif === o.k ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-transparent text-stone-500 hover:text-stone-800'}`}>
          {o.l}
        </button>
      ))}
    </div>
  );
}
