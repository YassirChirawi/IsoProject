// Plan 2D SVG à l'échelle (1 unité = 1 m), haut du plan = façade Nord.
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { COULEURS_FLUX, FLUX_SALES, FLUX_TYPES, type FluxType } from '../config/compatibilite';
import { T } from '../config/textes';
import { etiquette, INTERLIGNE } from '../engine/etiquettes';
import type { Local, Plan } from '../engine/types';
import type { FacadeId } from '../schema/projet';
import { fmt } from './ui';

export const COULEURS_ACCES: Record<string, string> = {
  reception: COULEURS_FLUX.matieres, expedition: COULEURS_FLUX.produitsFinis, entreePersonnel: COULEURS_FLUX.personnel,
  sortieDechets: COULEURS_FLUX.dechets, maintenance: '#0f766e',
};

export const COULEURS_ZONES = {
  blanche: { fond: '#E3EEFA', trait: '#4F7FAF', motif: 'motif-blanche' },
  seche: { fond: '#FAEBC8', trait: '#B07A12', motif: 'motif-seche' },
  interface: { fond: '#DDF1EC', trait: '#2F7D6D', motif: 'motif-interface' },
  grise: { fond: '#E4E4E7', trait: '#71717A', motif: 'motif-grise' },
} as const;

interface Props {
  plan: Plan;
  selection: string | null;
  onSelect: (id: string | null) => void;
  flux: Record<FluxType, boolean>;
  portes?: boolean;
  interactif?: boolean;
  titre?: string;
  cotes?: boolean;
  halo?: boolean;
  /** Un seul flux en surbrillance, les autres estompés. */
  focus?: FluxType | null;
  /** Toujours annoter les entrées et sorties (plan coté sans flux). */
  accesToujours?: boolean;
}

export const FS_MIN = 0.3;

export default function Plan2D({ plan, selection, onSelect, flux, portes = true, interactif = true, titre, cotes = false, halo = true, focus = null, accesToujours = false }: Props) {
  const { L, W } = plan;
  const M = 4.2;
  const Y = (y: number) => W - y;
  const fsMax = Math.max(0.32, Math.min(0.5, Math.min(L, W) / 36));
  const numero = new Map(plan.locaux.map((l, i) => [l.id, i + 1]));
  const etiquettes = new Map(plan.locaux.map((l) => [l.id, etiquette(l,
    `${fmt(l.alloue)} m²${l.impose ? ' *' : ''}`,
    cotes ? `${fmt(l.w, 2)} × ${fmt(l.h, 2)} m` : null, fsMax, FS_MIN)]));
  const numerotes = plan.locaux.filter((l) => etiquettes.get(l.id)!.mode === 'numero');

  const bas = numerotes.length ? Math.ceil(numerotes.length / 3) * 0.55 + 0.8 : 0;
  const vbBase = { x: -M, y: -M, w: L + 2 * M, h: W + 2 * M + bas };
  const [vb, setVb] = useState(vbBase);
  const svgRef = useRef<SVGSVGElement>(null);
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const deplace = useRef(false);

  useEffect(() => { setVb({ x: -M, y: -M, w: L + 2 * M, h: W + 2 * M + bas }); }, [L, W, bas]);

  // ---- zoom / déplacement ----
  const versPlan = (cx: number, cy: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    const k = Math.max(vb.w / r.width, vb.h / r.height);
    const ox = vb.x - (r.width * k - vb.w) / 2, oy = vb.y - (r.height * k - vb.h) / 2;
    return { x: ox + (cx - r.left) * k, y: oy + (cy - r.top) * k, k };
  };
  const zoomer = (f: number, cx?: number, cy?: number) => {
    setVb((v) => {
      const r = svgRef.current?.getBoundingClientRect();
      const p = r && cx !== undefined && cy !== undefined ? versPlan(cx, cy) : { x: v.x + v.w / 2, y: v.y + v.h / 2 };
      const w = Math.min(vbBase.w * 3, Math.max(3, v.w * f)), h = (v.h * w) / v.w;
      return { x: p.x - ((p.x - v.x) * w) / v.w, y: p.y - ((p.y - v.y) * h) / v.h, w, h };
    });
  };
  useEffect(() => {
    const el = svgRef.current;
    if (!el || !interactif) return;
    const roue = (e: WheelEvent) => { e.preventDefault(); zoomer(e.deltaY > 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); };
    el.addEventListener('wheel', roue, { passive: false });
    return () => el.removeEventListener('wheel', roue);
  });
  const down = (e: RPointerEvent) => { if (!interactif) return; pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); deplace.current = false; };
  const move = (e: RPointerEvent) => {
    const pts = pointeurs.current;
    const prev = pts.get(e.pointerId);
    if (!prev) return;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const avant = Math.hypot(a.x - b.x, a.y - b.y);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [c, d] = [...pts.values()];
      const apres = Math.hypot(c.x - d.x, c.y - d.y);
      if (avant > 0 && apres > 0) zoomer(avant / apres, (c.x + d.x) / 2, (c.y + d.y) / 2);
      deplace.current = true;
      return;
    }
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) {
      if (!deplace.current) (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      deplace.current = true;
    }
    if (!deplace.current) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const k = versPlan(0, 0).k;
    setVb((v) => ({ ...v, x: v.x - dx * k, y: v.y - dy * k }));
  };
  const up = (e: RPointerEvent) => { pointeurs.current.delete(e.pointerId); };

  // ---- rendu ----
  const types = FLUX_TYPES.filter((t) => flux[t]);

  const rendreLocal = (l: Local) => {
    const z = COULEURS_ZONES[l.zone];
    const sel = selection === l.id;
    const ko = l.alloue < l.requis * 0.99;
    return (
      <g key={l.id} data-local={l.id} className={interactif ? 'cursor-pointer' : ''} onClick={(ev) => { ev.stopPropagation(); if (!deplace.current) onSelect(l.id); }}>
        <rect x={l.x} y={Y(l.y + l.h)} width={l.w} height={l.h} fill={z.fond} />
        <rect x={l.x} y={Y(l.y + l.h)} width={l.w} height={l.h} fill={`url(#${z.motif})`}
          stroke={sel ? 'var(--accent)' : ko ? '#DC2626' : z.trait} strokeWidth={sel ? 0.2 : ko ? 0.12 : 0.06} strokeDasharray={ko && !sel ? '0.3 0.15' : undefined}>
          <title>{`${numero.get(l.id)}. ${l.nom} — ${fmt(l.alloue)} m² alloués / ${fmt(l.requis)} m² requis — ${fmt(l.w, 2)} × ${fmt(l.h, 2)} m`}</title>
        </rect>
      </g>
    );
  };

  const rendreEtiquette = (l: Local) => {
    const z = COULEURS_ZONES[l.zone];
    const ko = l.alloue < l.requis * 0.99;
    const e = etiquettes.get(l.id)!;
    const cx = l.x + l.w / 2, cy = Y(l.y + l.h / 2);
    const fsD = e.fs * 0.9;
    const ht = e.lignes.length * e.fs * INTERLIGNE + e.details.length * fsD * INTERLIGNE;
    let yb = cy - ht / 2 + e.fs * 0.85;
    const pression = l.pression === 'surpression' ? 'P+' : l.pression === 'depression' ? 'P−' : l.pression === 'intermediaire' ? 'P±' : '';
    const placeBadge = e.mode !== 'numero' && (l.h - ht) / 2 >= 0.38 && l.w >= 1.4;
    return (
        <g key={l.id} pointerEvents="none" data-etiquette={l.id}>
          {e.mode === 'numero' ? (
            <>
              <circle cx={cx} cy={cy} r={e.fs * 0.85} fill="white" stroke={z.trait} strokeWidth={0.03} />
              <text x={cx} y={cy + e.fs * 0.33} fontSize={e.fs * 0.85} textAnchor="middle" fontWeight={700} fill="#1c1917">{numero.get(l.id)}</text>
            </>
          ) : (
            <>
              {e.lignes.map((t, i) => { const y = yb; yb += e.fs * INTERLIGNE; return <text key={`n${i}`} x={cx} y={y} fontSize={e.fs} stroke={halo ? "white" : undefined} strokeWidth={halo ? e.fs * 0.22 : undefined} paintOrder={halo ? "stroke" : undefined} textAnchor="middle" fontWeight="bold" fill="#1c1917">{t}</text>; })}
              {e.details.map((t, i) => { const y = yb - (e.fs - fsD) * 0.85; yb += fsD * INTERLIGNE; return <text key={`d${i}`} x={cx} y={y} fontSize={fsD} stroke={halo ? "white" : undefined} strokeWidth={halo ? e.fs * 0.22 : undefined} paintOrder={halo ? "stroke" : undefined} textAnchor="middle" fill={ko && i === 0 ? '#DC2626' : '#57534e'} fontWeight={ko && i === 0 ? 700 : 400}>{t}</text>; })}
            </>
          )}
          {pression && placeBadge && (
            <text x={l.x + l.w - 0.12} y={Y(l.y + l.h) + 0.32} fontSize={0.24} textAnchor="end" fontWeight={700} fill={l.pression === 'depression' ? '#b45309' : '#1d4ed8'}>{pression}</text>
          )}
        </g>
    );
  };



  // Façades : mitoyennes hachurées, accès annotés
  const facadeRect: Record<FacadeId, { x: number; y: number; w: number; h: number }> = {
    nord: { x: 0, y: -0.9, w: L, h: 0.9 }, sud: { x: 0, y: W, w: L, h: 0.9 },
    ouest: { x: -0.9, y: 0, w: 0.9, h: W }, est: { x: L, y: 0, w: 0.9, h: W },
  };
  const normale: Record<FacadeId, [number, number]> = { nord: [0, -1], sud: [0, 1], est: [1, 0], ouest: [-1, 0] };
  const couleurAcces = COULEURS_ACCES;
  const echelle = L > 40 ? 10 : 5;
  // Flèche d'entrée / sortie visible seulement si son flux l'est (l'accès maintenance n'a pas de flux).
  const FLUX_DE_L_ACCES: Record<string, FluxType[]> = { reception: ['matieres', 'articles'], expedition: ['produitsFinis'], entreePersonnel: ['personnel'], sortieDechets: ['dechets'], maintenance: [] };
  const accesVisible = (u: string) => {
    const fs = FLUX_DE_L_ACCES[u] ?? [];
    if (!fs.length) return !focus;
    return fs.some((t) => flux[t] && (!focus || focus === t));
  };

  return (
    <div className="relative h-full w-full">
      <svg ref={svgRef} className="plan-svg h-full w-full touch-none select-none" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet"
        onClick={() => { if (!deplace.current) onSelect(null); }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        role="img" aria-label={titre ?? 'Plan 2D coté'} fontFamily="Helvetica, Arial, sans-serif">
        <defs>
          <pattern id="motif-blanche" width="0.6" height="0.6" patternUnits="userSpaceOnUse"><circle cx="0.3" cy="0.3" r="0.05" fill="#4F7FAF" opacity="0.55" /></pattern>
          <pattern id="motif-seche" width="0.55" height="0.55" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.55" stroke="#B07A12" strokeWidth="0.05" opacity="0.6" /></pattern>
          <pattern id="motif-interface" width="0.6" height="0.6" patternUnits="userSpaceOnUse"><line x1="0" y1="0.3" x2="0.6" y2="0.3" stroke="#2F7D6D" strokeWidth="0.04" opacity="0.6" /></pattern>
          <pattern id="motif-grise" width="1" height="1" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="none" /></pattern>
          <pattern id="motif-circulation" width="0.8" height="0.8" patternUnits="userSpaceOnUse"><rect width="0.8" height="0.8" fill="#FAFAF9" /><line x1="0" y1="0.4" x2="0.3" y2="0.4" stroke="#d6d3d1" strokeWidth="0.05" /></pattern>
          <pattern id="motif-mitoyen" width="0.35" height="0.35" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="0.35" stroke="#44403c" strokeWidth="0.07" /></pattern>
          <marker id="cote" viewBox="-1 -1 2 2" markerWidth="4" markerHeight="4" orient="auto"><line x1="0" y1="-1" x2="0" y2="1" stroke="#44403c" strokeWidth="0.4" /></marker>
          {Object.entries(COULEURS_ACCES).map(([u, c]) => (
            <marker key={u} id={`acces-${u}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.5" markerHeight="3.5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill={c} /></marker>
          ))}
          {FLUX_TYPES.map((t) => (
            <marker key={t} id={`fl-${t}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={COULEURS_FLUX[t]} />
            </marker>
          ))}
        </defs>

        {/* façades mitoyennes */}
        {(Object.keys(facadeRect) as FacadeId[]).filter((f) => !plan.projet.batiment.facades[f].accessible).map((f) => {
          const r = facadeRect[f];
          const vert = f === 'est' || f === 'ouest';
          const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
          return (
            <g key={f} pointerEvents="none">
              <rect {...r} fill="url(#motif-mitoyen)" />
              <text x={cx} y={cy + 0.13} fontSize={0.36} textAnchor="middle" fill="#1c1917" fontWeight={700}
                transform={vert ? `rotate(-90 ${cx} ${cy})` : undefined} paintOrder="stroke" stroke="white" strokeWidth={0.12}>
                {T.facades[f]} — {T.plan.mitoyenne}
              </text>
            </g>
          );
        })}

        {/* circulations */}
        {plan.couloirs.map((c) => {
          const vert = c.h > c.w;
          const cx = c.x + c.w / 2, cy = Y(c.y + c.h / 2);
          return (
            <g key={c.id} pointerEvents="none">
              <rect x={c.x} y={Y(c.y + c.h)} width={c.w} height={c.h} fill="url(#motif-circulation)" stroke="#d6d3d1" strokeWidth={0.04} />
              <text x={cx} y={cy + 0.12} fontSize={Math.min(0.34, Math.min(c.w, c.h) * 0.3)} textAnchor="middle" fill="#78716c"
                transform={vert ? `rotate(-90 ${cx} ${cy})` : undefined}>{c.nom} · {fmt(c.alloue)} m²</text>
            </g>
          );
        })}

        {plan.locaux.map(rendreLocal)}

        {/* portes */}
        {portes && plan.portes.filter((p) => p.type !== 'exterieure').map((p) => {
          const len = p.type === 'ouverture' ? 0 : p.type === 'passePlat' ? 0.5 : 0.9;
          if (!len) return null;
          const h = p.mur === 'h';
          return (
            <line key={p.id} x1={h ? p.x - len / 2 : p.x} y1={h ? Y(p.y) : Y(p.y) - len / 2} x2={h ? p.x + len / 2 : p.x} y2={h ? Y(p.y) : Y(p.y) + len / 2}
              stroke={p.type === 'passePlat' ? '#7c3aed' : '#ffffff'} strokeWidth={p.type === 'passePlat' ? 0.16 : 0.2} strokeLinecap="butt" pointerEvents="none">
              <title>{p.type === 'passePlat' ? 'Passe-plat' : 'Porte'}</title>
            </line>
          );
        })}

        <rect x={0} y={0} width={L} height={W} fill="none" stroke="#1c1917" strokeWidth={0.25} pointerEvents="none" />

        {/* flux */}
        <g pointerEvents="none">
          {plan.trajets.filter((t) => flux[t.type]).sort((a, b) => Number(a.type === focus) - Number(b.type === focus)).map((t) => (
            <polyline key={t.id} data-flux={t.type} points={t.points.map((q) => `${q.x},${Y(q.y)}`).join(' ')} fill="none" stroke={COULEURS_FLUX[t.type]}
              strokeWidth={focus === t.type ? 0.16 : 0.09} strokeLinejoin="round" strokeDasharray={FLUX_SALES.includes(t.type) ? '0.35 0.2' : t.complet ? undefined : '0.1 0.15'}
              opacity={focus && focus !== t.type ? 0.1 : 0.9} markerEnd={`url(#fl-${t.type})`} />
          ))}
          {types.length > 0 && plan.croisements.map((c, i) => (
            <g key={`x${i}`} transform={`translate(${c.x} ${Y(c.y)})`}>
              <title>{`${T.plan.croisement} : ${c.lieu}`}</title>
              <circle r={0.42} fill="#DC2626" stroke="white" strokeWidth={0.08} />
              <text y={0.16} fontSize={0.5} textAnchor="middle" fill="white" fontWeight={800}>!</text>
            </g>
          ))}
        </g>

        {/* étiquettes des locaux, au-dessus des flux */}
        {plan.locaux.map(rendreEtiquette)}

        {/* accès */}
        {plan.acces.filter((a) => accesToujours || accesVisible(a.usage)).map((a, i) => {
          const [nx, ny] = normale[a.facade];
          const p = { x: a.x, y: Y(a.y) }, o = { x: p.x + nx * 1.5, y: p.y + ny * 1.5 };
          const entree = a.usage === 'reception' || a.usage === 'entreePersonnel' || a.usage === 'maintenance';
          const [d, f] = entree ? [o, p] : [p, o];
          const vert = nx !== 0;
          const lx = o.x + nx * 0.45, ly = o.y + ny * 0.45;
          return (
            <g key={i} pointerEvents="none">
              <line x1={d.x} y1={d.y} x2={f.x} y2={f.y} stroke={couleurAcces[a.usage]} strokeWidth={0.22} markerEnd={`url(#acces-${a.usage})`} />
              <text x={lx} y={vert ? ly : ly + 0.12} fontSize={0.34} fill={couleurAcces[a.usage]} fontWeight={700} textAnchor="middle"
                transform={vert ? `rotate(-90 ${lx} ${ly})` : undefined}>{a.libelle}</text>
            </g>
          );
        })}

        {/* cotes extérieures */}
        <g stroke="#44403c" strokeWidth={0.04} fill="#44403c" pointerEvents="none">
          <line x1={0} y1={W + 2.9} x2={L} y2={W + 2.9} markerStart="url(#cote)" markerEnd="url(#cote)" />
          <text x={L / 2} y={W + 2.65} fontSize={0.45} stroke="none" textAnchor="middle">{fmt(L, 2)} m</text>
          <line x1={-2.9} y1={0} x2={-2.9} y2={W} markerStart="url(#cote)" markerEnd="url(#cote)" />
          <text x={-3.15} y={W / 2} fontSize={0.45} stroke="none" textAnchor="middle" transform={`rotate(-90 -3.15 ${W / 2})`}>{fmt(W, 2)} m</text>
        </g>

        {/* nord */}
        <g transform={`translate(${L + 2.6} ${-2.4}) rotate(${-plan.projet.batiment.angleNord})`} pointerEvents="none">
          <circle r={0.85} fill="white" stroke="#1c1917" strokeWidth={0.05} />
          <path d="M0,-0.72 L0.32,0.4 L0,0.18 L-0.32,0.4 z" fill="var(--accent)" />
          <text y={-0.95} fontSize={0.48} textAnchor="middle" fontWeight={700}>{T.plan.nord}</text>
        </g>

        {/* échelle graphique */}
        <g transform={`translate(0 ${W + 3.45})`} pointerEvents="none">
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={(i * echelle) / 5} y={0} width={echelle / 5} height={0.22} fill={i % 2 ? 'white' : '#1c1917'} stroke="#1c1917" strokeWidth={0.03} />)}
          <text x={0} y={0.62} fontSize={0.3}>0</text>
          <text x={echelle} y={0.62} fontSize={0.3} textAnchor="middle">{echelle} m</text>
          <text x={echelle + 0.7} y={0.2} fontSize={0.3} fill="#57534e">
            {fmt(plan.surface)} m² · hauteur {fmt(plan.projet.batiment.hauteur)} m · faux plafond {fmt(plan.projet.batiment.fauxPlafond)} m · plan {plan.mode === 'U' ? 'en U' : 'linéaire'} · * surface imposée
          </text>
        </g>

        {/* légende des locaux numérotés */}
        {numerotes.length > 0 && (
          <g transform={`translate(0 ${W + 4.6})`} pointerEvents="none" data-legende="">
            {numerotes.map((l, i) => {
              const col = i % 3, row = Math.floor(i / 3);
              return <text key={l.id} x={col * (L / 3)} y={row * 0.55} fontSize={0.34} fill="#1c1917"><tspan fontWeight={700}>{numero.get(l.id)}.</tspan> {l.nom} ({fmt(l.alloue)} m²)</text>;
            })}
          </g>
        )}
      </svg>
      {interactif && (
        <div className="no-print absolute bottom-2 right-2 flex flex-col gap-1">
          {[[T.plan.zoomPlus, '+', () => zoomer(1 / 1.3)], [T.plan.zoomMoins, '−', () => zoomer(1.3)], [T.plan.recentrer, '⤢', () => setVb(vbBase)]].map(([t, l, f]) => (
            <button key={t as string} title={t as string} aria-label={t as string} onClick={f as () => void}
              className="h-8 w-8 rounded-md border border-stone-300 bg-white text-base font-bold text-stone-700 shadow-sm hover:bg-stone-50">{l as string}</button>
          ))}
        </div>
      )}
    </div>
  );
}
