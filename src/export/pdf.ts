// Génération du rapport PDF (téléchargé directement, sans boîte d'impression).
// Chargé à la demande : jsPDF, svg2pdf (plan vectoriel) et autotable.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { svg2pdf } from 'svg2pdf.js';
import { FLUX_TYPES, type FluxType } from '../config/compatibilite';
import { CHAPITRES, chapitreDe, libelleOrigine } from '../config/origines';
import { PIECES_FOURNIES } from '../config/pays';
import { T } from '../config/textes';
import { checklist, resumeConformite } from '../engine/checklist';
import type { Plan } from '../engine/types';
import { exigencesDuLocal, trierExigences } from '../library/exigences';
import Plan2D from '../components/Plan2D';
import { LIBELLES_STATUTS } from '../components/libelles';

/** Police standard du PDF (WinAnsi) : remplace les caractères non pris en charge. */
export function txt(s: string): string {
  return s
    .replace(/[  ]/g, ' ')
    .replace(/[→]/g, '->').replace(/−/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...')
    .replace(/[⚠⛔✓✔⏱]/g, '').replace(/≈/g, '~').replace(/±/g, '+/-')
    .replace(/[^\x00-\xFF€–—•Œœ]/g, '');
}

const fmt = (v: number, d = 1) => txt(v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
const dateFr = (iso: string) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('fr-FR') : '-');
const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

async function enPng(dataUrl: string): Promise<string | null> {
  if (!dataUrl) return null;
  if (dataUrl.startsWith('data:image/png') || dataUrl.startsWith('data:image/jpeg')) return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = dataUrl; });
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    c.getContext('2d')!.drawImage(img, 0, 0);
    return c.toDataURL('image/png');
  } catch { return null; }
}

/** SVG du plan 2D, rendu hors écran à partir du même composant que l'interface. */
function svgDuPlan(plan: Plan, flux: Record<FluxType, boolean>, accent: string): SVGSVGElement {
  let html = renderToStaticMarkup(createElement(Plan2D, { plan, selection: null, onSelect: () => {}, flux, portes: !FLUX_TYPES.some((t) => flux[t]), interactif: false, cotes: !FLUX_TYPES.some((t) => flux[t]), halo: false, accesToujours: true }));
  html = html.replace(/var\(--accent\)/g, accent);
  const hote = document.createElement('div');
  hote.style.cssText = 'position:fixed;left:-10000px;top:0;width:1600px;height:1100px';
  hote.innerHTML = html;
  document.body.appendChild(hote);
  const svg = hote.querySelector('svg') as SVGSVGElement;
  svg.setAttribute('width', '1600'); svg.setAttribute('height', '1100');
  return svg;
}

export interface ResultatPdf { nom: string; pages: number; octets: number; blob: Blob }

export async function genererRapportPdf(plan: Plan, options: { telecharger?: boolean } = {}): Promise<ResultatPdf> {
  const p = plan.projet, f = p.fiche;
  const accent = /^#[0-9a-f]{6}$/i.test(f.cabinet.couleur) ? f.cabinet.couleur : '#C1272D';
  const A = hex(accent);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  doc.setProperties({ title: txt(`${p.nom} - rapport ISO 22716`), author: txt(f.cabinet.nom), subject: 'Programme et plan des locaux' });
  const points = checklist(plan);
  const resume = resumeConformite(points, p);

  const entete = (titre: string) => {
    const w = doc.internal.pageSize.getWidth();
    doc.setDrawColor(...A); doc.setLineWidth(0.6); doc.line(12, 16, w - 12, 16);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(20); doc.text(txt(titre), 12, 13);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(110);
    doc.text(txt(`${f.cabinet.nom} - ${p.nom}`), w - 12, 13, { align: 'right' });
    doc.setTextColor(20);
  };
  const paragraphe = (t: string, y: number, taille = 9.5, largeur = 186) => {
    doc.setFontSize(taille);
    const lignes = doc.splitTextToSize(txt(t), largeur);
    doc.text(lignes, 12, y);
    return y + lignes.length * taille * 0.42 + 1.5;
  };

  // ---------- Page de garde ----------
  const logo = await enPng(f.cabinet.logo);
  if (logo) doc.addImage(logo, 'PNG', 12, 14, 22, 22);
  else { doc.setFillColor(...A); doc.roundedRect(12, 14, 22, 22, 2, 2, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text(txt((f.cabinet.nom || 'C')[0]), 23, 29, { align: 'center' }); }
  doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(txt(f.cabinet.nom), 40, 23);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(100); doc.text(txt([f.consultant.nom, f.consultant.fonction].filter(Boolean).join(', ')), 40, 30);
  doc.setTextColor(...A); doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.text('PROGRAMME ET PLAN DES LOCAUX - ISO 22716', 12, 110);
  doc.setTextColor(20); doc.setFontSize(22); doc.text(doc.splitTextToSize(txt(p.nom), 186), 12, 122);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(12);
  let y = 142;
  for (const l of [f.client.societe, [f.client.representant, f.client.fonction].filter(Boolean).join(', '), [f.site.adresse, f.site.ville, f.site.pays].filter(Boolean).join(', ')].filter(Boolean)) { doc.text(txt(l), 12, y); y += 7; }
  y += 6; doc.setFontSize(10);
  for (const [k, v] of [['Date de visite', dateFr(f.dateVisite)], ['Démarrage visé', dateFr(f.dateDemarrage)], ['Surface du bâtiment', `${fmt(plan.surface)} m² (${fmt(plan.L, 2)} x ${fmt(plan.W, 2)} m)`], ['Conformité du plan', resume.libelle], ['Rapport édité le', new Date().toLocaleDateString('fr-FR')]]) {
    doc.setTextColor(110); doc.text(txt(k), 12, y); doc.setTextColor(20); doc.text(txt(v), 62, y); y += 6.5;
  }

  // ---------- Fiche projet ----------
  doc.addPage('a4', 'portrait'); entete('Fiche projet');
  y = 24;
  if (f.description) y = paragraphe(f.description, y);
  const fiche: [string, string][] = [
    ['Bâtiment', `${fmt(plan.L, 2)} x ${fmt(plan.W, 2)} m (${fmt(plan.surface)} m²), hauteur ${fmt(p.batiment.hauteur)} m, faux plafond ${fmt(p.batiment.fauxPlafond)} m - forme rectangulaire (limite de la version actuelle)`],
    ['Marche en avant', `${plan.mode === 'U' ? 'en U' : 'linéaire'} : réception ${T.facades[p.batiment.facadeReception]}, expédition ${T.facades[p.batiment.facadeExpedition]}`],
    ['Façades', (['nord', 'sud', 'est', 'ouest'] as const).map((x) => `${T.facades[x]} : ${p.batiment.facades[x].accessible ? p.batiment.facades[x].usages.map((u) => T.usages[u]).join(', ') || 'accessible' : 'mitoyenne'}`).join(' ; ')],
    ['Personnel', `${p.personnel.effectif} pers. (${p.personnel.hommes} H / ${p.personnel.femmes} F), ${p.personnel.equipes} équipe(s), ${p.personnel.postesAdmin} poste(s) administratif(s)`],
    ['Lignes actives', p.lignes.filter((l) => l.active).map((l) => `${l.nom} (${T.zones[l.zone]})`).join(' ; ')],
    ['Activités amont', p.activites.filter((a) => a.active).map((a) => a.nom).join(' ; ') || '-'],
    ['Lots techniques', f.lotsTechniques.join(' ; ') || '-'],
    ['Cadre réglementaire', `${p.reglementaire.pays} - ${p.reglementaire.autorite} - ${p.reglementaire.demarche} (à vérifier auprès de l'autorité)`],
  ];
  autoTable(doc, { startY: y + 2, body: fiche.map(([k, v]) => [txt(k), txt(v)]), theme: 'plain', styles: { fontSize: 9, cellPadding: 1.2 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 38 } } });
  const hyp = Object.entries(p.statuts).filter(([, s]) => s === 'hypothese').map(([k]) => LIBELLES_STATUTS[k] ?? k);
  autoTable(doc, { head: [[txt(`Hypothèses ouvertes (${hyp.length}) - à confirmer`)]], body: hyp.map((h) => [txt(h)]), styles: { fontSize: 8.5 }, headStyles: { fillColor: [245, 158, 11] } });

  // ---------- Plans A3 ----------
  if (plan.faisabilite.possible) {
    for (const [titre, flux] of [['Plan coté', Object.fromEntries(FLUX_TYPES.map((t) => [t, false]))], ['Plan des flux', Object.fromEntries(FLUX_TYPES.map((t) => [t, true]))]] as [string, Record<FluxType, boolean>][]) {
      doc.addPage('a3', 'landscape'); entete(titre);
      const svg = svgDuPlan(plan, flux, accent);
      try { await svg2pdf(svg, doc, { x: 10, y: 20, width: 400, height: 270 }); } finally { svg.parentElement?.remove(); }
      if (titre === 'Plan des flux') {
        doc.setFontSize(8);
        let x = 12;
        for (const t of FLUX_TYPES) { doc.setDrawColor(...hex({ personnel: '#2563EB', matieres: '#16A34A', articles: '#9333EA', produitsFinis: '#EA580C', dechets: '#57534E', materielSale: '#B91C1C', materielPropre: '#0891B2', matieresSite: '#65A30D' }[t])); doc.setLineWidth(1); doc.line(x, 292, x + 8, 292); doc.text(txt(T.flux[t]), x + 10, 293); x += 48; }
      }
    }
  } else {
    doc.addPage('a4', 'portrait'); entete('Plan impossible');
    y = paragraphe(`Le programme ne tient pas dans ce bâtiment : aucun plan n'est dessiné. Surface minimale nécessaire : ${fmt(plan.faisabilite.surfaceMinimale, 0)} m².`, 24, 10);
    autoTable(doc, { startY: y + 2, head: [['Référence', 'Contrainte', 'Détail']], body: plan.faisabilite.contraintes.map((c) => [txt(libelleOrigine(c.origine)), txt(c.libelle), txt(c.detail)]), styles: { fontSize: 8.5 }, headStyles: { fillColor: [220, 38, 38] } });
    autoTable(doc, { head: [['Leviers possibles']], body: plan.faisabilite.leviers.map((l) => [txt(l)]), styles: { fontSize: 8.5 }, headStyles: { fillColor: A } });
  }

  // ---------- Surfaces ----------
  doc.addPage('a4', 'portrait'); entete('Tableau des surfaces');
  const valide = plan.faisabilite.possible;
  const lignesSurf: string[][] = [];
  for (const b of ['amont', 'interface', 'production', 'aval'] as const) {
    const ls = plan.locaux.filter((l) => l.bande === b);
    if (!ls.length) continue;
    lignesSurf.push([txt(`Bande ${T.bandes[b]}`), '', '', '', '', '']);
    for (const l of ls) lignesSurf.push([txt(l.nom), txt(T.zones[l.zone]), txt(l.impose ? `${l.formule} (surface imposée)` : l.formule), fmt(l.requis), valide ? fmt(l.alloue) : '-', valide ? txt(`${fmt(Math.min(l.w, l.h), 2)} x ${fmt(Math.max(l.w, l.h), 2)}`) : '-']);
  }
  for (const c of plan.couloirs) lignesSurf.push([txt(c.nom), 'Circulation', '', '', valide ? fmt(c.alloue) : '-', '']);
  const zones = ['blanche', 'seche', 'interface', 'grise'] as const;
  autoTable(doc, {
    startY: 20, head: [['Local', 'Zone', 'Formule', 'Requis m²', 'Alloué m²', 'Dim. m']], body: lignesSurf,
    foot: [
      ...zones.map((z) => [txt(`Total ${T.zones[z]}`), '', '', fmt(plan.locaux.filter((l) => l.zone === z).reduce((s, l) => s + l.requis, 0)), valide ? fmt(plan.locaux.filter((l) => l.zone === z).reduce((s, l) => s + l.alloue, 0)) : '-', '']),
      [txt(`Réserve de circulation (min. ${fmt(p.hypotheses.reserveCirculation * 100, 0)} %)`), '', '', fmt(plan.reserveRequise), valide ? `${fmt(plan.circulationAllouee)} (${fmt((plan.circulationAllouee / plan.surface) * 100)} %)` : '-', ''],
      [txt('Locaux + réserve / bâtiment'), '', '', fmt(plan.totalRequis + plan.reserveRequise), fmt(plan.surface), plan.depassement ? txt(`déficit ${fmt(plan.deficit)} m²`) : 'OK'],
    ],
    styles: { fontSize: 7.5, cellPadding: 1 }, headStyles: { fillColor: A }, footStyles: { fillColor: [245, 245, 244], textColor: 20 },
    didParseCell: (d) => { if (d.section === 'body' && String(d.row.raw && (d.row.raw as string[])[0]).startsWith('Bande ')) { d.cell.styles.fontStyle = 'bold'; d.cell.styles.fillColor = [240, 240, 240]; } },
  });

  // ---------- Check-list ----------
  doc.addPage('a4', 'portrait'); entete('Check-list de conformité du plan');
  y = paragraphe(`État global : ${resume.libelle}`, 24, 10);
  autoTable(doc, {
    startY: y, head: [['N°', 'Point de contrôle', 'Origine', 'Statut', 'Détail et causes']],
    body: points.map((x) => [String(x.num), txt(x.titre), txt(libelleOrigine(x.origine)), txt(T.statut[x.statut]), txt([x.detail, ...x.causes].join('\n'))]),
    styles: { fontSize: 7.5, cellPadding: 1.1, valign: 'top' }, headStyles: { fillColor: A }, columnStyles: { 0: { cellWidth: 8 }, 1: { cellWidth: 52 }, 2: { cellWidth: 30 }, 3: { cellWidth: 18 } },
    didParseCell: (d) => {
      if (d.section !== 'body' || d.column.index !== 3) return;
      const s = points[d.row.index].statut;
      d.cell.styles.textColor = s === 'conforme' ? [4, 120, 87] : s === 'aCorriger' ? [185, 28, 28] : s === 'aVerifier' ? [180, 83, 9] : [100, 100, 100];
      d.cell.styles.fontStyle = 'bold';
    },
  });

  // ---------- Exigences par local ----------
  doc.addPage('a4', 'portrait'); entete('Exigences par local');
  const lignesEx: string[][] = [];
  for (const l of plan.locaux) {
    lignesEx.push([txt(`${l.nom} - ${T.zones[l.zone]}, ${fmt(l.requis)} m² requis`), '', '']);
    for (const e of trierExigences(exigencesDuLocal(l))) {
      const chap = e.origine.type === 'iso' ? ` (${chapitreDe(e.origine.paragraphes[0])}. ${CHAPITRES[chapitreDe(e.origine.paragraphes[0])]})` : '';
      lignesEx.push(['', txt(libelleOrigine(e.origine) + chap), txt(e.texte + (e.exploitation ? ' [à vérifier en exploitation]' : ''))]);
    }
  }
  autoTable(doc, {
    startY: 20, head: [['Local', 'Origine', 'Exigence (rédigée avec nos mots)']], body: lignesEx,
    styles: { fontSize: 7, cellPadding: 0.9, valign: 'top' }, headStyles: { fillColor: A }, columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 42 } },
    didParseCell: (d) => { if (d.section === 'body' && (d.row.raw as string[])[1] === '') { d.cell.styles.fontStyle = 'bold'; d.cell.styles.fillColor = [240, 240, 240]; } },
  });

  // ---------- Pièces pour l'autorité ----------
  doc.addPage('a4', 'portrait'); entete("Pièces pour l'autorité nationale");
  y = paragraphe(`La plateforme ne génère pas le dossier administratif (${p.reglementaire.demarche || 'démarche à préciser'}, ${p.reglementaire.autorite || 'autorité à préciser'}).`, 24);
  const pieces = p.reglementaire.pieces.split('\n').map((x) => x.trim()).filter(Boolean);
  autoTable(doc, {
    startY: y, head: [["Pièce attendue (à vérifier auprès de l'autorité)", 'Fournie par ce rapport']],
    body: (pieces.length ? pieces : ['-']).map((x) => {
      const n = x.toLowerCase();
      const pf = PIECES_FOURNIES.find((q) => (n.includes('flux') ? q.includes('flux') : n.includes('surface') ? q.includes('surfaces') : n.includes('plan') ? q.startsWith('Plan coté') : false));
      return [txt(x), txt(pf ? `Oui : ${pf}` : 'Non (à constituer)')];
    }),
    styles: { fontSize: 9 }, headStyles: { fillColor: A },
  });

  // ---------- Pied de page ----------
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    const w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(120);
    doc.text(txt(T.piedDePage), 12, h - 5);
    doc.text(`${i} / ${n}`, w - 12, h - 5, { align: 'right' });
  }
  const nom = `${txt(p.nom).replace(/[^A-Za-z0-9À-ÿ]+/g, '-').replace(/^-|-$/g, '').toLowerCase()}-rapport-iso22716.pdf`;
  const blob = doc.output('blob');
  if (options.telecharger !== false) doc.save(nom);
  return { nom, pages: n, octets: blob.size, blob };
}
