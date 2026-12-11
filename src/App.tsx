import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { T } from './config/textes';
import { projetDemo, projetVierge } from './demo/demo';
import { checklist, genererPlan } from './engine';
import { resumeConformite } from './engine/checklist';
import type { Projet } from './schema/projet';
import { lienDePartage, lireFragment } from './store/partage';
import { charger, dupliquer, exporterProjetJSON, importerProjetJSON, nouvelId, sauver, SEUIL_ALERTE, type Donnees } from './store/projets';
import Editeur from './components/Editeur';
import { Footer, Header } from './components/Header';
import LibraryEditor, { telecharger } from './components/LibraryEditor';
import ProjectList from './components/ProjectList';
import Wizard from './components/Wizard';
import { FicheSection } from './components/Sections';
import { Bouton } from './components/ui';

type Vue = 'projets' | 'assistant' | 'editeur' | 'bibliotheque';

export default function App() {
  const [init] = useState(() => charger());
  const [donnees, setDonnees] = useState<Donnees>(init.donnees);
  const [vue, setVue] = useState<Vue>(init.donnees.courant ? 'editeur' : 'projets');
  const [messages, setMessages] = useState<{ t: 'info' | 'erreur'; m: string }[]>(init.avertissements.map((m) => ({ t: 'erreur' as const, m })));
  const [stockage, setStockage] = useState<{ ratio: number; erreur?: string }>({ ratio: 0 });
  const [pdfEnCours, setPdfEnCours] = useState(false);
  const [impression, setImpression] = useState(false);
  const [ficheOuverte, setFicheOuverte] = useState(false);

  // Impression : le rapport n'est construit que le temps de l'impression.
  useEffect(() => {
    const fin = () => setImpression(false);
    window.addEventListener('afterprint', fin);
    return () => window.removeEventListener('afterprint', fin);
  }, []);
  useEffect(() => {
    if (!impression) return;
    const t = setTimeout(() => window.print(), 250);
    return () => clearTimeout(t);
  }, [impression]);

  const notifier = (m: string, t: 'info' | 'erreur' = 'info') => setMessages((x) => [...x.slice(-3), { t, m }]);

  // Projet partagé dans l'URL : ouvert comme nouveau projet importé, sans écraser les projets locaux.
  useEffect(() => {
    const r = lireFragment(window.location.hash);
    if (!r) return;
    history.replaceState(null, '', window.location.pathname + window.location.search);
    if (!r.ok) { r.erreurs.forEach((e) => notifier(e, 'erreur')); return; }
    const p = donnees.projets.some((x) => x.id === r.valeur.id) ? { ...r.valeur, id: nouvelId() } : r.valeur;
    setDonnees((d) => ({ ...d, projets: [...d.projets, p], courant: p.id }));
    setVue('editeur');
    notifier(T.projets.partageOuvert(p.nom));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sauvegarde automatique (légèrement différée)
  useEffect(() => {
    const t = setTimeout(() => setStockage(sauver(donnees)), 300);
    return () => clearTimeout(t);
  }, [donnees]);

  const projet = donnees.projets.find((p) => p.id === donnees.courant);
  const plan = useMemo(() => (projet ? genererPlan(projet) : null), [projet]);
  const conformite = useMemo(() => (plan && projet && plan.mode !== 'vide' ? resumeConformite(checklist(plan), projet) : undefined), [plan, projet]);

  const majProjet = (p: Projet) =>
    setDonnees((d) => ({ ...d, projets: d.projets.map((x) => (x.id === p.id ? { ...p, majLe: new Date().toISOString() } : x)) }));
  const ajouter = (p: Projet, ouvrir: Vue = 'editeur') => {
    setDonnees((d) => ({ ...d, projets: [...d.projets, p], courant: p.id }));
    setVue(ouvrir);
  };
  const importer = (texte: string) => {
    const r = importerProjetJSON(texte);
    if (!r.ok) { notifier(r.erreurs.join('\n'), 'erreur'); return; }
    const p = donnees.projets.some((x) => x.id === r.valeur.id) ? { ...r.valeur, id: nouvelId() } : r.valeur;
    ajouter(p);
    notifier(T.projets.importOk(p.nom));
  };
  const exporter = (p: Projet) => {
    try {
      const nom = `${p.nom.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.json`;
      const contenu = exporterProjetJSON(p);
      telecharger(nom, contenu);
      notifier(`Projet exporté : ${nom} (${Math.max(1, Math.round(contenu.length / 1024))} Ko).`);
    } catch (e) {
      notifier(`Échec de l’export JSON : ${(e as Error).message}`, 'erreur');
    }
  };
  const genererPdf = async () => {
    if (!plan || pdfEnCours) return;
    setPdfEnCours(true);
    try {
      const { genererRapportPdf } = await import('./export/pdf');
      const r = await genererRapportPdf(plan);
      notifier(`Rapport PDF téléchargé : ${r.nom} (${r.pages} pages, ${Math.round(r.octets / 1024)} Ko).`);
    } catch (e) {
      notifier(`Échec de la génération du rapport PDF : ${(e as Error).message}. Utilisez « Imprimer » puis « Enregistrer au format PDF » en secours.`, 'erreur');
    } finally {
      setPdfEnCours(false);
    }
  };
  const partager = async (p: Projet) => {
    const url = lienDePartage(p, window.location.href);
    try { await navigator.clipboard.writeText(url); notifier(T.nav.lienCopie); }
    catch { window.prompt(T.nav.partager, url); }
  };

  const accent = projet?.fiche.cabinet.couleur || '#C1272D';
  const nav = (
    <>
      <Bouton variante={vue === 'projets' ? 'primaire' : 'secondaire'} onClick={() => setVue('projets')}>{T.nav.projets}</Bouton>
      {projet && <Bouton variante={vue === 'assistant' ? 'primaire' : 'secondaire'} onClick={() => setVue('assistant')}>{T.nav.assistant}</Bouton>}
      {projet && <Bouton variante={vue === 'editeur' ? 'primaire' : 'secondaire'} onClick={() => setVue('editeur')}>{T.nav.plan}</Bouton>}
      <Bouton variante={vue === 'bibliotheque' ? 'primaire' : 'secondaire'} onClick={() => setVue('bibliotheque')}>{T.nav.bibliotheque}</Bouton>
      {projet && vue === 'editeur' && (
        <>
          <Bouton variante="primaire" onClick={genererPdf} disabled={pdfEnCours} title="Télécharger le rapport PDF">
            {pdfEnCours ? <><span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden /> Génération du PDF…</> : T.nav.imprimer}
          </Bouton>
          <Bouton onClick={() => setImpression(true)} title="Imprimer ou enregistrer au format PDF depuis le navigateur">Imprimer</Bouton>
          <Bouton onClick={() => exporter(projet)}>{T.nav.exporter}</Bouton>
          <Bouton onClick={() => partager(projet)}>{T.nav.partager}</Bouton>
        </>
      )}
    </>
  );

  return (
    <div className="min-h-screen pb-8" style={{ '--accent': accent } as CSSProperties}>
      <Header projet={vue === 'projets' || vue === 'bibliotheque' ? undefined : projet} nav={nav} conformite={conformite} onFiche={projet ? () => setFicheOuverte(true) : undefined} />
      {ficheOuverte && projet && (
        <div className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-label="Fiche projet" onClick={() => setFicheOuverte(false)}>
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-4 py-2"><h2 className="font-semibold">Fiche projet</h2><Bouton variante="primaire" onClick={() => setFicheOuverte(false)}>Fermer</Bouton></div>
            <div className="p-4"><FicheSection projet={projet} set={majProjet} /></div>
          </div>
        </div>
      )}
      {(messages.length > 0 || stockage.ratio > SEUIL_ALERTE || stockage.erreur) && (
        <div className="no-print space-y-1 px-3 pt-2">
          {stockage.erreur && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs text-red-800">{stockage.erreur}</p>}
          {!stockage.erreur && stockage.ratio > SEUIL_ALERTE && <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">{T.projets.stockage(Math.round(stockage.ratio * 100))}</p>}
          {messages.map((m, i) => (
            <div key={i} role={m.t === 'erreur' ? 'alert' : 'status'} className={`flex items-start justify-between gap-2 whitespace-pre-line rounded-md border px-3 py-1.5 text-xs ${m.t === 'erreur' ? 'border-red-300 bg-red-50 text-red-800' : 'border-emerald-300 bg-emerald-50 text-emerald-900'}`}>
              <span>{m.m}</span>
              <button aria-label="Fermer" onClick={() => setMessages((x) => x.filter((_, k) => k !== i))}>✕</button>
            </div>
          ))}
        </div>
      )}
      {vue === 'projets' && (
        <ProjectList
          projets={donnees.projets}
          courant={donnees.courant}
          onOuvrir={(id) => { setDonnees((d) => ({ ...d, courant: id })); setVue('editeur'); }}
          onNouveauVierge={() => ajouter(projetVierge(donnees.bibliotheque, nouvelId()), 'assistant')}
          onDepuisDemo={() => ajouter({ ...projetDemo(donnees.bibliotheque, nouvelId(), new Date().toISOString()) }, 'assistant')}
          onDupliquer={(id) => { const p = donnees.projets.find((x) => x.id === id); if (p) ajouter(dupliquer(p), 'projets'); }}
          onRenommer={(id, nom) => { const p = donnees.projets.find((x) => x.id === id); if (p) majProjet({ ...p, nom }); }}
          onSupprimer={(id) => setDonnees((d) => {
            const projets = d.projets.filter((x) => x.id !== id);
            return { ...d, projets, courant: d.courant === id ? projets[0]?.id ?? null : d.courant };
          })}
          onExporter={(id) => { const p = donnees.projets.find((x) => x.id === id); if (p) exporter(p); }}
          onImporter={importer}
        />
      )}
      {vue === 'assistant' && projet && <Wizard projet={projet} set={majProjet} bib={donnees.bibliotheque} onTerminer={() => setVue('editeur')} />}
      {vue === 'bibliotheque' && <LibraryEditor bib={donnees.bibliotheque} set={(b) => setDonnees((d) => ({ ...d, bibliotheque: b }))} />}
      {vue === 'editeur' && projet && plan && <Editeur projet={projet} plan={plan} set={majProjet} bib={donnees.bibliotheque} impression={impression} notifier={notifier} />}
      <Footer />
    </div>
  );
}
