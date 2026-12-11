// Vue 3D Three.js du même agencement : locaux extrudés, enveloppe filaire,
// étiquettes, flux, machines. Repère : x plan → x 3D, y plan (nord) → −z.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { COULEURS_FLUX, FLUX_SALES, FLUX_TYPES, type FluxType } from '../config/compatibilite';
import { T } from '../config/textes';
import type { Local, Plan } from '../engine/types';
import { COULEURS_ZONES } from './Plan2D';
import { nomCourt } from '../engine/etiquettes';
import { fmt } from './ui';

interface Props { plan: Plan; selection: string | null; onSelect: (id: string | null) => void; flux: Record<FluxType, boolean>; notifier?: (m: string, t?: 'info' | 'erreur') => void }

interface Moteur {
  renderer: THREE.WebGLRenderer;
  labels: CSS2DRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  contenu: THREE.Group;
  sols: THREE.Mesh[];
  decluttering: boolean;
  stop: () => void;
}

function vider(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose?.();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.();
    if (o instanceof CSS2DObject) o.element.remove();
  });
  g.clear();
}

export default function Plan3D({ plan, selection, onSelect, flux, notifier }: Props) {
  const accent = /^#[0-9a-f]{6}$/i.test(plan.projet.fiche.cabinet.couleur) ? plan.projet.fiche.cabinet.couleur : '#C1272D';
  const hote = useRef<HTMLDivElement>(null);
  const moteur = useRef<Moteur | null>(null);
  const [hCloisons, setHCloisons] = useState(plan.projet.batiment.fauxPlafond || 3);
  const [machines, setMachines] = useState(true);
  const [etiquettes, setEtiquettes] = useState(true);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  // ---------- initialisation (une fois) ----------
  useEffect(() => {
    const el = hote.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0xf6f5f3);
    el.appendChild(renderer.domElement);
    const labels = new CSS2DRenderer();
    labels.domElement.style.position = 'absolute';
    labels.domElement.style.inset = '0';
    labels.domElement.style.pointerEvents = 'none';
    el.appendChild(labels.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd6d3d1, 1.6));
    const soleil = new THREE.DirectionalLight(0xffffff, 1.4);
    soleil.position.set(20, 40, 25);
    scene.add(soleil);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    const contenu = new THREE.Group();
    scene.add(contenu);

    const taille = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      renderer.setSize(w, h);
      labels.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(taille);
    ro.observe(el);
    taille();

    let anim = 0;
    // Étiquettes : aucune superposition. Les plus prioritaires (sélection, grands locaux) restent visibles.
    const desencombrer = () => {
      const els = [...labels.domElement.querySelectorAll<HTMLElement>('.label3d')];
      els.forEach((e) => (e.style.visibility = ''));
      const boites = els.map((e) => ({ e, r: e.getBoundingClientRect(), p: Number(e.dataset.priorite ?? 0) })).sort((a, b) => b.p - a.p);
      const cadre = labels.domElement.getBoundingClientRect();
      const places: DOMRect[] = [];
      for (const { e, r } of boites) {
        if (e.style.display === 'none' || !r.width) continue;
        const dehors = r.left < cadre.left || r.right > cadre.right || r.top < cadre.top || r.bottom > cadre.bottom;
        if (dehors || places.some((q) => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top)) e.style.visibility = 'hidden';
        else places.push(r);
      }
    };
    controls.addEventListener('change', () => { if (moteur.current) moteur.current.decluttering = true; });
    const boucle = () => {
      anim = requestAnimationFrame(boucle);
      controls.update();
      renderer.render(scene, camera);
      labels.render(scene, camera);
      if (moteur.current?.decluttering) { moteur.current.decluttering = false; desencombrer(); }
    };
    boucle();

    // clic (sans glisser) → sélection par lancer de rayon
    let dep: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { dep = { x: e.clientX, y: e.clientY }; };
    const up = (e: PointerEvent) => {
      if (!dep || Math.hypot(e.clientX - dep.x, e.clientY - dep.y) > 5) { dep = null; return; }
      dep = null;
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(moteur.current?.sols ?? [], false)[0];
      selectRef.current((hit?.object.userData.id as string) ?? null);
    };
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointerup', up);

    moteur.current = {
      renderer, labels, scene, camera, controls, contenu, sols: [], decluttering: true,
      stop: () => {
        cancelAnimationFrame(anim);
        ro.disconnect();
        renderer.domElement.removeEventListener('pointerdown', down);
        renderer.domElement.removeEventListener('pointerup', up);
        vider(contenu);
        controls.dispose();
        renderer.dispose();
        el.innerHTML = '';
      },
    };
    return () => { moteur.current?.stop(); moteur.current = null; };
  }, []);

  // ---------- cadrage caméra quand le bâtiment change ----------
  useEffect(() => {
    const m = moteur.current;
    if (!m) return;
    const d = Math.max(plan.L, plan.W);
    m.camera.position.set(d * 0.55, d * 0.85, d * 0.95);
    m.controls.target.set(0, 0, 0);
    m.controls.minDistance = 3;
    m.controls.maxDistance = d * 4;
  }, [plan.L, plan.W]);

  // ---------- contenu de la scène ----------
  useEffect(() => {
    const m = moteur.current;
    if (!m) return;
    vider(m.contenu);
    m.sols = [];
    const { L, W } = plan;
    const X = (x: number) => x - L / 2;
    const Z = (y: number) => -(y - W / 2);
    const g = m.contenu;

    // dalle
    const dalle = new THREE.Mesh(new THREE.BoxGeometry(L + 2, 0.1, W + 2), new THREE.MeshStandardMaterial({ color: 0xe7e5e4 }));
    dalle.position.y = -0.06;
    g.add(dalle);

    // enveloppe filaire à la hauteur réelle
    const H = plan.projet.batiment.hauteur;
    const env = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L, H, W)), new THREE.LineBasicMaterial({ color: 0x44403c, transparent: true, opacity: 0.55 }));
    env.position.y = H / 2;
    g.add(env);
    const vitre = new THREE.Mesh(new THREE.BoxGeometry(L, H, W), new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.BackSide }));
    vitre.position.y = H / 2;
    g.add(vitre);

    const ep = 0.1;
    const mur = (x1: number, y1: number, x2: number, y2: number, h: number, mat: THREE.Material) => {
      const long = Math.hypot(x2 - x1, y2 - y1);
      const b = new THREE.Mesh(new THREE.BoxGeometry(x1 === x2 ? ep : long, h, x1 === x2 ? long : ep), mat);
      b.position.set(X((x1 + x2) / 2), h / 2, Z((y1 + y2) / 2));
      g.add(b);
    };

    const local = (l: Local) => {
      const zc = COULEURS_ZONES[l.zone];
      const sel = l.id === selection;
      const ko = l.alloue < l.requis * 0.99;
      const sol = new THREE.Mesh(new THREE.BoxGeometry(l.w - 0.06, 0.06, l.h - 0.06),
        new THREE.MeshStandardMaterial({ color: sel ? accent : zc.fond, emissive: 0x000000 }));
      sol.position.set(X(l.x + l.w / 2), 0.03, Z(l.y + l.h / 2));
      sol.userData.id = l.id;
      g.add(sol);
      m.sols.push(sol);
      const matMur = new THREE.MeshStandardMaterial({ color: ko ? 0xdc2626 : zc.trait, transparent: true, opacity: 0.5 });
      if (sel) {
        // contour de sélection à la hauteur des cloisons (aucun changement de hauteur)
        const pts = [[l.x, l.y], [l.x + l.w, l.y], [l.x + l.w, l.y + l.h], [l.x, l.y + l.h], [l.x, l.y]].map(([x, y]) => new THREE.Vector3(X(x), hCloisons + 0.01, Z(y)));
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: accent })));
        const bas = pts.map((v) => new THREE.Vector3(v.x, 0.08, v.z));
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(bas), new THREE.LineBasicMaterial({ color: accent })));
      }
      mur(l.x, l.y, l.x + l.w, l.y, hCloisons, matMur);
      mur(l.x, l.y + l.h, l.x + l.w, l.y + l.h, hCloisons, matMur);
      mur(l.x, l.y, l.x, l.y + l.h, hCloisons, matMur);
      mur(l.x + l.w, l.y, l.x + l.w, l.y + l.h, hCloisons, matMur);
      if (etiquettes) {
        const div = document.createElement('div');
        div.className = `label3d${sel ? ' sel' : ''}`;
        const nom = Math.min(l.w, l.h) < 3 || l.alloue < 12 ? nomCourt(l) : l.nom;
        div.title = `${l.nom} — ${fmt(l.alloue)} m² — ${fmt(l.w, 2)} × ${fmt(l.h, 2)} m`;
        div.innerHTML = `${nom}<br/><span style="color:${ko ? '#dc2626' : '#78716c'}">${fmt(l.alloue)} m²</span>`;
        div.dataset.priorite = String(sel ? 1e6 : l.alloue);
        const lab = new CSS2DObject(div);
        lab.position.set(X(l.x + l.w / 2), hCloisons + 0.3, Z(l.y + l.h / 2));
        g.add(lab);
      }
      // machines : volumes simples rangés en grille dans le local
      const unites = l.machines.flatMap((mc) => Array.from({ length: Math.max(1, mc.quantite ?? 1) }, () => mc));
      if (machines && unites.length) {
        const n = unites.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
        const cw = l.w / cols, ch = l.h / rows;
        unites.forEach((mc, i) => {
          const c = i % cols, r = Math.floor(i / cols);
          const cote = Math.min(Math.sqrt(Math.max(0.1, mc.surface)), cw * 0.8, ch * 0.8);
          const hm = Math.max(0.2, mc.hauteur || 1);
          const box = new THREE.Mesh(new THREE.BoxGeometry(cote, hm, cote), new THREE.MeshStandardMaterial({ color: 0x78716c, metalness: 0.3, roughness: 0.5 }));
          box.position.set(X(l.x + cw * (c + 0.5)), hm / 2 + 0.06, Z(l.y + ch * (r + 0.5)));
          box.userData.id = l.id;
          g.add(box);
          m.sols.push(box);
        });
      }
    };
    plan.locaux.forEach(local);

    for (const c of plan.couloirs) {
      const sol = new THREE.Mesh(new THREE.BoxGeometry(c.w - 0.04, 0.03, c.h - 0.04), new THREE.MeshStandardMaterial({ color: 0xfafaf9 }));
      sol.position.set(X(c.x + c.w / 2), 0.015, Z(c.y + c.h / 2));
      g.add(sol);
    }

    // flux : lignes au-dessus du sol + cône de direction
    FLUX_TYPES.forEach((t, k) => {
      if (!flux[t]) return;
      const y = 0.25 + k * 0.06;
      for (const tr of plan.trajets.filter((x) => x.type === t)) {
        const pts = tr.points.map((p) => new THREE.Vector3(X(p.x), y, Z(p.y)));
        if (pts.length < 2) continue;
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = FLUX_SALES.includes(t)
          ? new THREE.LineDashedMaterial({ color: COULEURS_FLUX[t], dashSize: 0.4, gapSize: 0.25 })
          : new THREE.LineBasicMaterial({ color: COULEURS_FLUX[t] });
        const ligne = new THREE.Line(geo, mat);
        ligne.computeLineDistances();
        g.add(ligne);
        const a = pts[pts.length - 2], b = pts[pts.length - 1];
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 12), new THREE.MeshBasicMaterial({ color: COULEURS_FLUX[t] }));
        cone.position.copy(b);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        g.add(cone);
      }
    });
    if (FLUX_TYPES.some((t) => flux[t])) {
      for (const c of plan.croisements) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
        s.position.set(X(c.x), 0.9, Z(c.y));
        g.add(s);
      }
    }

    // flèche du nord
    const nord = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.4, 16), new THREE.MeshBasicMaterial({ color: 0xc1272d }));
    nord.rotation.x = -Math.PI / 2;
    const ang = (plan.projet.batiment.angleNord * Math.PI) / 180;
    nord.rotation.z = ang;
    nord.position.set(L / 2 + 2.5, 0.2, -W / 2 - 1.5);
    g.add(nord);
    const divN = document.createElement('div');
    divN.className = 'label3d';
    divN.textContent = T.plan.nord;
    const labN = new CSS2DObject(divN);
    labN.position.set(L / 2 + 2.5, 1.2, -W / 2 - 1.5);
    g.add(labN);
    m.decluttering = true;
  }, [plan, selection, flux, hCloisons, machines, etiquettes, accent]);

  const capture = () => {
    const m = moteur.current;
    if (!m) { notifier?.('La vue 3D n’est pas prête : réessayez dans un instant.', 'erreur'); return; }
    try {
      m.renderer.render(m.scene, m.camera);
      const url = m.renderer.domElement.toDataURL('image/png');
      if (!url.startsWith('data:image/png') || url.length < 2000) throw new Error('image vide');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${plan.projet.nom.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}-3d.png`;
      a.click();
      notifier?.(`Capture 3D téléchargée : ${a.download} (${m.renderer.domElement.width} × ${m.renderer.domElement.height} px).`);
    } catch (e) {
      notifier?.(`Échec de la capture PNG : ${(e as Error).message}.`, 'erreur');
    }
  };

  return (
    <div className="relative h-full w-full">
      <div ref={hote} className="absolute inset-0 overflow-hidden" data-testid="vue3d" />
      <div className="no-print absolute left-2 top-2 z-10 flex flex-wrap items-center gap-2 rounded-md border border-stone-200 bg-white/90 px-2 py-1 text-[11px] shadow-sm">
        <label className="flex items-center gap-1">{T.plan.hauteurCloisons}
          <input type="range" min={1} max={Math.max(3, plan.projet.batiment.hauteur)} step={0.25} value={hCloisons} onChange={(e) => setHCloisons(parseFloat(e.target.value))} aria-label="Hauteur des cloisons" />
          <span className="tabular-nums">{fmt(hCloisons, 2)} m</span>
        </label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={machines} onChange={(e) => setMachines(e.target.checked)} />{T.plan.machines3D}</label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={etiquettes} onChange={(e) => setEtiquettes(e.target.checked)} />Étiquettes</label>
        <button onClick={capture} className="rounded border border-stone-300 bg-white px-2 py-0.5 font-medium hover:bg-stone-50">{T.plan.capture}</button>
      </div>
    </div>
  );
}
