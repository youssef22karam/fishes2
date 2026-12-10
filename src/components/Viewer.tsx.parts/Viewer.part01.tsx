import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildFish, type FishBuild } from '../engine/build';
import { applyWatercolorStyle } from '../engine/shader';
import { WATERCOLOR_PRESETS, type StageMoodId, type WatercolorPresetId } from '../engine/paper';
import type { Ambience } from '../gen/habitats';
import { SPECIES_BY_ID } from '../gen/generate';
import { discover } from '../gen/discover';
import type { Species } from '../engine/types';
import { clamp, DEG } from '../engine/math';
import { BodyModel } from '../engine/model';
import { cephalofoilOf } from '../engine/anatomy';
import Thumb from './Thumb';

/** Signature matching Three.js WebGLPrograms variant axes so 1 rendered material stays pinned per program (0 ms recompiles!). */
function matVariantKey(mat: THREE.Material, geo: THREE.BufferGeometry): string {
  const m = mat as THREE.MeshPhysicalMaterial;
  const ck = typeof m.customProgramCacheKey === 'function' ? m.customProgramCacheKey() : m.type;
  const mp = geo.morphAttributes?.position?.length ?? 0;
  const mn = geo.morphAttributes?.normal?.length ?? 0;
  const iri = (m.iridescence ?? 0) > 0 ? 1 : 0;
  const cc = (m.clearcoat ?? 0) > 0 ? 1 : 0;
  const alpha = m.alphaTest > 0 ? 1 : 0;
  return `${m.type}|${ck}|m${m.map ? 1 : 0}|e${m.emissiveMap ? 1 : 0}|v${m.vertexColors ? 1 : 0}|s${m.side}|t${m.transparent ? 1 : 0}|b${m.blending}|d${m.depthWrite ? 1 : 0}|mp${mp}${mn}|i${iri}|c${cc}|a${alpha}|tm${m.toneMapped ? 1 : 0}`;
}

/** Retains 1 compiled material per shader variant and detaches heavy texture references so canvases & VRAM free immediately. */
function pinCompiledMaterials(group: THREE.Group, pinned: Map<string, THREE.Material>, dummyTex: THREE.Texture): Set<THREE.Material> {
  const keep = new Set<THREE.Material>();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      const key = matVariantKey(mat, o.geometry);
      if (!pinned.has(key)) {
        const m = mat as THREE.MeshLambertMaterial;
        if (m.map) m.map = dummyTex;
        if (m.emissiveMap) m.emissiveMap = dummyTex;
        pinned.set(key, mat);
        keep.add(mat);
      }
    }
  });
  return keep;
}
export type ViewName = 'side' | 'front' | 'top' | 'three' | 'below' | 'portrait' | 'gills' | 'tail';
export type CameraAction = { kind: 'in' | 'out' | 'fit'; nonce: number };
export interface BuildStats { ms: number; rawMs?: number; instant?: boolean; tris: number; verts: number }
interface Props {
  species: Species;
  seed: number;
  fishKey?: string;
  takePrebuilt?: (key: string) => { build: FishBuild; rawMs: number } | null;
  gape: number; // 0..1 manual
  autoFeed: boolean;
  swim: boolean;
  speed: number;
  view: ViewName;
  viewNonce: number;
  cameraAction?: CameraAction;
  strike: number;
  wire: boolean;
  fins: boolean; // articulated fin motion
  eyes: boolean; // saccadic eye movement
  breathe: boolean; // respiration: mouth + gill-cover pump
  wcStyle?: WatercolorPresetId;
  inkScale?: number;
  mood?: StageMoodId;
  amb?: Ambience; // habitat ambience: backdrop, fog, light rig, marine snow
  magic?: { color: string; nonce: number; power: number }; // discovery tier: colour and strength of the materialisation
  onBuilt?: (maxJaw: number, stats?: BuildStats) => void; // fired after the fish is (re)built and framed
}
/**
 * The light field of open water, used for image-based lighting: Snell's window (the bright disc of sky
 * straight overhead), sun glitter inside it, blue scattered light around the horizon, darkness below.
 * A silvery flank mirrors exactly this – bright above, deep blue below – which is why real fishes look
 * the way they do; a studio "room" environment makes them look like chrome ornaments.
 */
function underwaterEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 16, 12);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 deep = vec3(0.010, 0.035, 0.055), mid = vec3(0.085, 0.24, 0.33), surf = vec3(0.34, 0.66, 0.78);
        vec3 col = mix(deep, mid, smoothstep(-0.85, 0.08, y));
        col = mix(col, surf, smoothstep(0.02, 0.72, y));
        col += vec3(1.0, 0.98, 0.92) * smoothstep(0.66, 0.92, y) * 2.4;                                   // Snell's window
        col += vec3(1.0, 0.94, 0.8) * pow(max(dot(d, normalize(vec3(0.3, 0.9, 0.3))), 0.0), 70.0) * 16.0;  // sun
        col += vec3(0.40, 0.56, 0.62) * pow(max(dot(d, normalize(vec3(0.35, 0.25, 0.9))), 0.0), 2.5);      // lit water column (key side)
        col += vec3(0.10, 0.20, 0.26) * pow(max(dot(d, normalize(vec3(-0.6, 0.1, -0.75))), 0.0), 2.0);     // back scatter
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(geo, mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(scene, 0.02).texture;
  pm.dispose(); geo.dispose(); mat.dispose();
  return tex;
}
/** Habitat ambience → the scene's backdrop gradient, fog, exposure, light rig and marine snow. */
function applyAmb(s: {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; shadow: THREE.Mesh;
  hemi: THREE.HemisphereLight; key: THREE.DirectionalLight; fill: THREE.DirectionalLight;
  rim: THREE.DirectionalLight; under: THREE.DirectionalLight; snow: THREE.Points;
  fish?: FishBuild;
}, amb: Ambience | undefined, mood: StageMoodId = 'paper', wcStyle: WatercolorPresetId = 'botanical', inkScale = 1) {
  const isDark = mood === 'indigo';
  const isWash = mood === 'wash';
  // Keep scene.fog constant (null) so mood toggles never flip #define USE_FOG and recompile shaders
  s.renderer.toneMappingExposure = isDark ? (amb?.exposure ?? 0.96) : isWash ? 1.0 : 1.02;
  // Crisp sky-window environment exclusively illuminates the glossy jewel-like physical eyes & cornea
  s.scene.environmentIntensity = isDark ? Math.max(0.78, amb?.envI ?? 0.85) : 0.95;
  if (amb) {
    s.hemi.color.set(isDark ? amb.hemi[0] : '#fffaf0');
    s.hemi.groundColor.set(isDark ? amb.hemi[1] : '#5c7288');
    s.hemi.intensity = isDark ? amb.hemi[2] : 1.05;
    s.key.color.set(isDark ? amb.key[0] : '#fff8eb');
    s.key.intensity = isDark ? Math.max(1.2, amb.key[1]) : 1.65;
    s.fill.color.set(amb.fill[0]);
    s.fill.intensity = isDark ? amb.fill[1] : 0.85;
    s.rim.color.set(amb.rim[0]);
    s.rim.intensity = isDark ? amb.rim[1] : 0.72;
    s.under.color.set(amb.under[0]);
    s.under.intensity = isDark ? amb.under[1] : 0.48;
  }
  const sm = s.snow.material as THREE.PointsMaterial;
  let nextBlend: THREE.Blending = THREE.NormalBlending;
  if (isDark) {
    sm.color.set(amb?.snow[0] ?? '#a8d8f0');
    sm.opacity = (amb?.snow[1] ?? 0.45) * 0.7;
    sm.size = (amb?.snow[2] ?? 0.016) * 0.95;
    nextBlend = (amb?.glow ?? 0) > 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending;
  } else {
    sm.color.set(isWash ? '#eef6f8' : '#7b99a8');
    sm.opacity = isWash ? 0.30 : 0.16;
    sm.size = 0.014;
  }
  if (sm.blending !== nextBlend) {
    sm.blending = nextBlend;
    sm.needsUpdate = true;
  }
  const shMat = s.shadow.material as THREE.MeshBasicMaterial;
  shMat.opacity = isDark ? 0.52 : isWash ? 0.36 : 0.28;
  shMat.color.set(isDark ? '#040b14' : '#3a5568');
  if (s.fish) {
    const u = s.fish.uniforms;
    applyWatercolorStyle(u, WATERCOLOR_PRESETS[wcStyle], inkScale);
    u.uStageDark.value = isDark ? 1.0 : isWash ? 0.35 : 0.0;
    u.uPaperCol.value.set(isDark ? '#e8f0f6' : '#fbf6ec');
    if (amb) {
      const kCol = new THREE.Color(amb.key[0]);
      u.uKeyCol.value.copy(isDark ? kCol : new THREE.Color('#fff9ee').lerp(kCol, 0.28));
      const shTint = new THREE.Color(amb.bg[amb.bg.length - 1] ?? '#2a4160');
      u.uShadowCol.value.set('#5c6f9c').lerp(shTint, isDark ? 0.35 : 0.18);
    }
  }
}
export default function Viewer(p: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  const st = useRef<{
    renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls;
    fish?: FishBuild; holder: THREE.Group; props: Props; t: number; feedT: number; shadow: THREE.Mesh;
    jaw: number; manualStrike: number; ft: number; sac: number; gz: number[]; tg: number[]; clock: number; bt: number; flare: number;
    hemi: THREE.HemisphereLight; key: THREE.DirectionalLight; fill: THREE.DirectionalLight;
    rim: THREE.DirectionalLight; under: THREE.DirectionalLight; snow: THREE.Points;
    pinned: Map<string, THREE.Material>; dummyTex: THREE.DataTexture; fishRendered: boolean;
    dirty: boolean; settleUntil: number;
  } | null>(null);
  const ambApplied = useRef<Ambience | undefined>(undefined);
  // ── reusable watercolor pigment bloom particles (allocated once — zero per-click shader compile or buffer alloc) ──
  const mg = useRef<{ t: number; t0: number; dur: number; c: THREE.Vector3; tmp: THREE.Vector3; pts?: THREE.Points }>({ t: 99, t0: 0, dur: 0.24, c: new THREE.Vector3(), tmp: new THREE.Vector3() });
  const conjure = (fish: FishBuild, magic: Props['magic'], px: number) => {
    const s = st.current;
    const m = mg.current;
    if (!s || new URLSearchParams(location.search).has('shot') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (m.pts) m.pts.visible = false;
      return;
    }
    const colHex = magic?.color ?? '#3e9ca6';
    m.c.set(0, 0, 0);
    m.t = 0; m.t0 = performance.now(); m.dur = 0.001;
    const u = fish.uniforms;
    u.uReveal.value = 1; u.uRevealCol.value.set(colHex); u.uRevealR.value = fish.radius * 1.08;
    const N = 48, R = fish.radius;
    if (!m.pts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      g.setAttribute('aStart', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      g.setAttribute('aDelay', new THREE.BufferAttribute(new Float32Array(N), 1));
      g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(N), 1));
      const mat = new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color(colHex) }, uPx: { value: px } },
        vertexShader: `attribute vec3 aStart; attribute float aDelay; attribute float aSize; uniform float uT, uPx; varying float vA;
          void main() {
            float t = clamp((uT - aDelay) / 0.45, 0.0, 1.0), e = 1.0 - pow(1.0 - t, 3.0);
            vec3 p = mix(aStart, position, e);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            vA = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.32, 1.0, t)) * 0.38;
            gl_PointSize = aSize * uPx * (20.0 / max(0.3, -mv.z));
          }`,
        fragmentShader: `uniform vec3 uCol; varying float vA;
          void main() { float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, r); gl_FragColor = vec4(uCol, a * vA); }`,
        transparent: true, depthWrite: false,
      });
      mat.customProgramCacheKey = () => 'wc-conjure-v2';
      const pts = new THREE.Points(g, mat);
      pts.frustumCulled = false;
      pts.renderOrder = 10;
      s.holder.add(pts);
      m.pts = pts;
    }
    const g = m.pts.geometry;
    const endA = g.getAttribute('position') as THREE.BufferAttribute;
    const stA = g.getAttribute('aStart') as THREE.BufferAttribute;
    const dlA = g.getAttribute('aDelay') as THREE.BufferAttribute;
    const szA = g.getAttribute('aSize') as THREE.BufferAttribute;
    const end = endA.array as Float32Array, start = stA.array as Float32Array, delay = dlA.array as Float32Array, size = szA.array as Float32Array;
    for (let i = 0; i < N; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      const r0 = R * (0.28 + Math.random() * 0.52), r1 = r0 + R * (0.16 + Math.random() * 0.38);
      const sx = Math.sin(ph) * Math.cos(th), sy = Math.cos(ph) * 0.65, sz = Math.sin(ph) * Math.sin(th) * 0.5;
      const i3 = i * 3;
      start[i3] = sx * r0; start[i3 + 1] = sy * r0; start[i3 + 2] = sz * r0;
      end[i3] = sx * r1; end[i3 + 1] = sy * r1; end[i3 + 2] = sz * r1;
      delay[i] = Math.random() * 0.12;
      size[i] = 0.55 + Math.random() * 1.25;
    }
    endA.needsUpdate = true; stA.needsUpdate = true; dlA.needsUpdate = true; szA.needsUpdate = true;
    const mat = m.pts.material as THREE.ShaderMaterial;
    mat.uniforms.uT.value = 0;
    mat.uniforms.uCol.value.set(colHex);
    mat.uniforms.uPx.value = px;
    m.pts.visible = true;
  };
  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setUnavailable(true);
      return;
    }
    renderer.setClearColor(0x06131f, 0);
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D fish specimen');
    renderer.domElement.setAttribute('role', 'img');
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio));
    // Neutral preserves carotenoid reds and oranges; ACES desaturates them to chalky yellow under bright water lighting.
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.93;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const env = underwaterEnvironment(renderer);
    scene.environment = env;
    scene.environmentIntensity = 0.72;
    const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 200);
    camera.position.set(0, 0.2, 6);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    // sun through the surface, soft cool fill from the lit water, rim from behind, bounce from below
    const hemi = new THREE.HemisphereLight('#dceef5', '#18343c', 0.8);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff7ea', 1.45);
    key.position.set(2.5, 6, 3.5);
    scene.add(key);
    const fill = new THREE.DirectionalLight('#b6d6e6', 0.6);
    fill.position.set(-3, 1.2, 4.5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight('#95c5e0', 0.8);
    rim.position.set(-4, 2, -5);
    scene.add(rim);
    const under = new THREE.DirectionalLight('#73a2ae', 0.32);
    under.position.set(0, -5, 2);
    scene.add(under);
    // delicate floating watercolor pigment motes
    const N = 220;
    const pts = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pts.set([(Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 12], i * 3);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const snow = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#7b99a8', size: 0.014, transparent: true, opacity: 0.16, depthWrite: false }));
    scene.add(snow);
    // soft tinted watercolor puddle shadow beneath specimen
    const sc = document.createElement('canvas');
    sc.width = sc.height = 128;
    const g = sc.getContext('2d')!;
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,0.65)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.28)');
    gr.addColorStop(0.85, 'rgba(255,255,255,0.08)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#3a5568', map: new THREE.CanvasTexture(sc), transparent: true, opacity: 0.28, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow);
    const holder = new THREE.Group();
    scene.add(holder);
    const dummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    dummyTex.needsUpdate = true;
    const s: NonNullable<typeof st.current> = {
      renderer, scene, camera, controls, holder, props: p, t: 0, feedT: 1.42, shadow, fish: undefined,
      jaw: 0, manualStrike: Infinity,
      ft: 0, sac: 0, gz: [0.15, 0, 0.15, 0], tg: [0.15, 0, 0.15, 0], clock: 0, bt: 0, flare: 0,
      hemi, key, fill, rim, under, snow,
      pinned: new Map(), dummyTex, fishRendered: false,
      dirty: true, settleUntil: performance.now() + 1200,
    };
    st.current = s;
    const invalidate = () => { s.dirty = true; };
    controls.addEventListener('change', invalidate);
    const resize = () => {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (s.fish) frame(camera, controls, s.props.view, s.fish);
      s.dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    let last = performance.now();
    let raf = 0;
    // ?shot=N renders N frames then idles (deterministic stills for documentation / testing)
    const qs = new URLSearchParams(location.search);
    const shotN = +(qs.get('shot') ?? 0);
    const causticK = qs.has('caustic') ? +qs.get('caustic')! : 0.26;
    // ?breath=0..1.5 holds the gill covers at a fixed opening, ?gaze=yaw,pitch (rad) holds the eyes (stills)
    const breathQ = qs.has('breath') ? +qs.get('breath')! : -1;
    const gazeQ = qs.has('gaze') ? qs.get('gaze')!.split(',').map(Number) : null;
    const sm = (x: number) => x * x * (3 - 2 * x);
    let frames = 0;
    const loop = () => {
      if (!shotN || !s.fish || frames + 1 < shotN) raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const P = s.props;
      const f = s.fish;
      if (P.swim) s.t += dt * P.speed;
      s.clock += dt;
      const mgc = mg.current;
      if (f && mgc.t < 1.5) {
        mgc.t = (performance.now() - mgc.t0) / 1000;
        const k = clamp(mgc.t / mgc.dur);
        f.uniforms.uReveal.value = k >= 1 ? 1 : 0.15 + 0.85 * (1 - Math.pow(1 - k, 2.0));
        f.uniforms.uRevealC.value.copy(f.group.localToWorld(mgc.tmp.copy(mgc.c)));
        if (mgc.pts && mgc.pts.visible) {
          (mgc.pts.material as THREE.ShaderMaterial).uniforms.uT.value = mgc.t;
          if (mgc.t > 0.65) mgc.pts.visible = false;
        }
      }
      if (f) {
        const u = f.uniforms;
        u.uTime.value = s.t;
        u.uClock.value = s.clock;
        u.uCaustic.value = qs.has('caustic') ? causticK : (P.amb?.caustic ?? causticK);
        let g = clamp(P.gape);
        const strikeAt = (cyc: number) => {
          if (f.model.sp.horse) return sm(clamp(cyc < 0.11 ? cyc / 0.11 : (0.46 - cyc) / 0.35));
          const q = cyc < 0.22 ? cyc / 0.22 : cyc < 0.39 ? 1 : cyc < 1.12 ? 1 - (cyc - 0.39) / 0.73 : 0;
          return sm(clamp(q));
        };
        if (P.autoFeed) {
          s.feedT += dt * P.speed;
          g = Math.max(g, strikeAt(s.feedT % 4.5));
        }
        if (s.manualStrike < 1.12) {
          s.manualStrike += dt;
          g = Math.max(g, strikeAt(s.manualStrike));
        }
        // Two-phase biological respiration: species-calibrated buccal pump draws water through the gently
        // parting, micro-protruding lips while the soft opercular membrane seals; ~115° later the opercula
        // abduct briskly to expel water across the fanning crimson gill arches. Strikes blow the covers wide.
        const strike = g;
        const sp = f.model.sp;
        const isShark = sp.skin.kind === 'placoid';
        const isDeep = /Deep sea/.test(sp.group);
        const respHz = isShark ? 0.62 : isDeep ? 0.68 : clamp(1.18 - Math.log10(Math.max(0.04, sp.lenM) / 0.08) * 0.24, 0.68, 1.24);
        s.bt += dt * P.speed;
        const ph = s.bt * Math.PI * 2 * respHz;
        const depthDrift = 0.84 + 0.14 * Math.sin(s.bt * 0.37) + 0.05 * Math.sin(s.bt * 0.89);
        const cycIn = ((((ph / (Math.PI * 2)) % 1) + 1) % 1);
        const inhale = P.breathe
          ? (cycIn < 0.42 ? sm(cycIn / 0.42) : 1 - sm((cycIn - 0.42) / 0.58)) * depthDrift
          : 0;
        // Opercular exhalation: brisk abduction, smooth elastic damping back to resting aperture
        const cycEx = ((((ph - 2.02) / (Math.PI * 2)) % 1) + 1) % 1;
        const exhale = P.breathe
          ? (cycEx < 0.32 ? sm(cycEx / 0.32) : 1 - sm((cycEx - 0.32) / 0.68)) * depthDrift
          : 0;
        // Compact teleost mouths part visibly enough for living buccal pumping without looking agape
        const breathGape = sp.horse ? 0.08 : sp.mouth.gape < 0.045 ? 0.074 : 0.056;
        g = Math.max(g, inhale * breathGape);
        const flareTarget = strike > 0.22 ? clamp((strike - 0.18) / 0.65, 0, 1) : 0;
        s.flare += (flareTarget - s.flare) * Math.min(1, dt * (flareTarget > s.flare ? 11 : 5.5));
        u.uBreathIn.value = breathQ >= 0 ? 0 : inhale;
        u.uBreathPhase.value = ph;
        u.uBreath.value = breathQ >= 0 ? breathQ : Math.max(exhale, s.flare * (isShark ? 1.12 : 1.46));
        s.jaw += (g - s.jaw) * (1 - Math.exp(-dt * 31));
        if (shotN) s.jaw = g;
        u.uGape.value = s.jaw * u.uMaxGape.value;
        const body = f.model.bent || !P.swim ? 0 : f.swim.amp;
        const wing = P.swim && P.fins ? f.wing : 0;
        const ease = shotN ? 1 : 1 - Math.exp(-dt * 12);
        u.uAmp.value += (body - u.uAmp.value) * ease;
        u.uWing.value += (wing - u.uWing.value) * ease;
        // articulated fins run on their own clock so they keep sculling while hovering
        if (P.fins) s.ft += dt * P.speed;
        u.uFinT.value = s.ft;
        u.uFinAct.value += ((P.fins ? 1 : 0) - u.uFinAct.value) * Math.min(1, dt * 4);
        // eyes: saccades (fast jumps, independent-ish left/right), converge forward on the prey when striking
        if (P.eyes) {
          s.sac -= dt;
          if (s.sac <= 0) {
            s.sac = 0.6 + Math.random() * 2.2;
            const yaw = -0.3 + Math.random() * 0.8, pitch = (Math.random() - 0.5) * 0.45;
            s.tg = [yaw, pitch, yaw + (Math.random() - 0.5) * 0.3, pitch + (Math.random() - 0.5) * 0.12];
          }
        } else s.tg = [0.15, 0, 0.15, 0];
        if (strike > 0.25) s.tg = [0.45, -0.06, 0.45, -0.06];
        const kk = 1 - Math.exp(-dt * 18);
        for (let i = 0; i < 4; i++) s.gz[i] += (s.tg[i] - s.gz[i]) * kk;
        if (gazeQ) s.gz = [gazeQ[0], gazeQ[1] ?? 0, gazeQ[0], gazeQ[1] ?? 0];
        // fixational drift + tremor: a living eye is never perfectly still
        const dr = P.eyes && !gazeQ ? 1 : 0;
        const gzd = s.gz.map((v, i) => v + dr * (0.018 * Math.sin(s.clock * (0.9 + 0.23 * i) + i * 1.7) + 0.004 * Math.sin(s.clock * 31 + i * 2.3)));
        u.uGazeR.value.set(Math.sin(gzd[0]) * Math.cos(gzd[1]), Math.sin(gzd[1]), Math.cos(gzd[0]) * Math.cos(gzd[1]));
        u.uGazeL.value.set(Math.sin(gzd[2]) * Math.cos(gzd[3]), Math.sin(gzd[3]), Math.cos(gzd[2]) * Math.cos(gzd[3]));
        u.uPupil.value += ((strike > 0.25 ? 0.55 : 0.12) - u.uPupil.value) * Math.min(1, dt * 3);
        const bob = P.swim ? Math.sin(s.t * 0.8) * 0.03 : 0;
        s.holder.position.y = bob;
        f.tick?.({ ft: s.ft, clock: s.clock, dt, fins: P.fins, eyes: P.eyes, swim: P.swim, gape: s.jaw });
      }
      if (P.swim) {
        snow.position.y = ((s.t * 0.05) % 1) * -0.5;
        snow.rotation.y += dt * 0.01;
      }
      controls.update();
      // A paused specimen redraws only for interaction or while an articulation settles.
      const animated = P.swim || P.fins || P.eyes || P.breathe || P.autoFeed
        || s.manualStrike < 1.12 || mg.current.t < 3.5 || now < s.settleUntil;
      if (s.dirty || animated || shotN) {
        renderer.render(scene, camera);
        if (f) {
          s.fishRendered = true;
          (window as unknown as { __frames: number }).__frames = ++frames;
        }
        s.dirty = false;
      }
    };
    loop();
    // Silently pre-compile & pin the complementary shader family (fish <-> seahorse) right after first paint
    // so switching between fishes and seahorses never triggers a WebGL program link hitch.
    let warmDisposed = false;
    const warmTimer = window.setTimeout(() => {
      if (warmDisposed || !st.current) return;
      const sample = st.current.props.species.horse
        ? SPECIES_BY_ID['guppy']
        : discover('ornamental', 94, 0.7, { want: 'horse' }).fish.species;
      if (!sample) return;
      const warm = buildFish(sample, 1, { paint: false });
      renderer.compileAsync(warm.group, camera, scene).then(() => {
        if (warmDisposed || !st.current) { warm.dispose(); return; }
        const keep = pinCompiledMaterials(warm.group, s.pinned, s.dummyTex);
        warm.dispose((m) => keep.has(m));
      }).catch(() => warm.dispose());
    }, 120);
    return () => {
      warmDisposed = true;
      clearTimeout(warmTimer);
      cancelAnimationFrame(raf);
      ro.disconnect();
      const reveal = mg.current.pts;
      if (reveal) {
        reveal.parent?.remove(reveal);
        reveal.geometry.dispose();
        (reveal.material as THREE.Material).dispose();
        mg.current.pts = undefined;
      }
      s.fish?.dispose();
      s.pinned.forEach((m) => m.dispose());
      s.pinned.clear();
      s.dummyTex.dispose();
      env.dispose();
      pg.dispose();
      snow.material.dispose();
      shadow.geometry.dispose();
      shadow.material.map?.dispose();
      shadow.material.dispose();
      controls.removeEventListener('change', invalidate);
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      st.current = null;
      ambApplied.current = undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // keep latest props for the loop; apply habitat ambience when it changes
  useEffect(() => {
    const s = st.current;
    if (!s) return;
    s.props = p;
    s.dirty = true;
    s.settleUntil = performance.now() + 800;
    if (p.amb && p.amb !== ambApplied.current) {
      ambApplied.current = p.amb;
      applyAmb(s, p.amb, p.mood ?? 'paper', p.wcStyle ?? 'botanical', p.inkScale ?? 1);
    }
  });
  // Live-update watercolor style, ink weight & stage mood with zero rebuild!
  useEffect(() => {
    const s = st.current;
    if (!s) return;
    applyAmb(s, p.amb, p.mood ?? 'paper', p.wcStyle ?? 'botanical', p.inkScale ?? 1);
    s.dirty = true;
  }, [p.mood, p.wcStyle, p.inkScale, p.amb]);
  // rebuild fish on species / seed change
  useEffect(() => {
    const s = st.current;
    if (!s) {
      p.onBuilt?.(p.species.horse ? 1 : new BodyModel(p.species).jawAngle());
      return;
    }
    if (s.fish) {
      const prev = s.fish;
      s.holder.remove(prev.group);
      const keep = s.fishRendered ? pinCompiledMaterials(prev.group, s.pinned, s.dummyTex) : null;
      prev.dispose(keep ? (m) => keep.has(m) : undefined);
    }
    const t0 = performance.now();
    const ready = p.fishKey && p.takePrebuilt ? p.takePrebuilt(p.fishKey) : null;
    const fish = ready ? ready.build : buildFish(p.species, p.seed);
    const seen = new Set<THREE.BufferGeometry>();
    let tris = 0, verts = 0;
    fish.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || seen.has(o.geometry)) return;
      seen.add(o.geometry);
      const pos = o.geometry.getAttribute('position');
      if (pos) verts += pos.count;
      const ix = o.geometry.getIndex();
      tris += ix ? ix.count / 3 : (pos ? pos.count / 3 : 0);
    });
    s.fish = fish;
    s.fishRendered = false;
    applyAmb(s, p.amb, p.mood ?? 'paper', p.wcStyle ?? 'botanical', p.inkScale ?? 1);
    s.dirty = true;
    s.settleUntil = performance.now() + 900;
    s.jaw = p.gape;
    s.feedT = 1.42;
    s.manualStrike = Infinity;
    s.holder.add(fish.group);
    const r = fish.radius;
    s.shadow.scale.set(r * 2.2, r * 1.2, 1);
    s.shadow.position.y = -r * 0.62 - 0.15;
    frame(s.camera, s.controls, p.view, fish);
    conjure(fish, p.magic, s.renderer.getPixelRatio());
    const swapMs = performance.now() - t0;
    p.onBuilt?.(fish.maxGape ?? fish.model.jawAngle(), {
      ms: swapMs,
      rawMs: ready ? ready.rawMs : swapMs,
      instant: !!ready,
      tris: Math.round(tris),
      verts,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.species, p.seed]);
  useEffect(() => {
    const s = st.current;
    if (!s?.fish) return;
    s.fish.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (o.name.endsWith(':ink')) { o.visible = !p.wire; return; }
