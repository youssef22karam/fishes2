      // Cheek / jowl spines or throat skin tags
      if (g.headSpines > 0.35 || (g.mane ?? 0) > 0.32 || g.cirri > 0.32 || (g.tags ?? 0) > 0.32) {
        const hJ = clamp(hs.eyeH + 0.12, 0.42, 0.86), pJ = sd * 2.38;
        const hj = hs.surfHit(hJ, pJ), cJ = headCol(hJ, pJ);
        if (Math.max(g.mane ?? 0, g.cirri, g.tags ?? 0) > 0.30 && !dragon) {
          const jLen = hs.skull * (0.28 + 0.18 * hRnd());
          hCirrusRooted(headCrest, hj.P, hj.n, hj.n.clone().addScaledVector(hs.A, -0.35).normalize(), jLen, hs.skull * 0.055, hRnd, cJ,
            swayOf(Z, jLen * 0.12, 1.5, hRnd), {
              style: g.tagStyle === 'lappet' ? 'lappet' : 'moss',
              rootSampler: headSampler(hJ, pJ), prefTan: hs.A, droop: hs.A.clone().negate(),
              depth: 1, branch: 0.52, tipCol: cJ.clone().lerp(paleC, 0.42), glow: glow * 0.3,
            });
        } else if (g.headSpines > 0.38) {
          hSpineRooted(headCrest, hj.P, hj.n, hj.n.clone().addScaledVector(hs.A, -0.25).normalize(), hs.skull * 0.25 * g.headSpines, hs.skull * 0.082, cJ, tipC, rigid(), {
            shape: g.spineShape ?? 'thorn', bulb: g.bulb * 0.6, bulbCol: knobC, glow: glow * 0.5,
            rootSampler: headSampler(hJ, pJ), prefTan: hs.A,
          });
        }
      }
    }
    // Chin / snout dermal beard tendril on leafy/weedy seadragons (Image 6 & 7!) and mossy/maned seahorses
    if ((dragon && g.fronds > 0.18) || (g.mane ?? 0) > 0.55 || (g.tags ?? 0) > 0.52) {
      const hSn = clamp(hs.sn * 0.68, 0.24, 0.52);
      const hsn = hs.surfHit(hSn, PI), cSn = headCol(hSn, PI);
      const sLen = hs.skull * (dragon ? 0.52 : 0.26);
      hCirrusRooted(headCrest, hsn.P, hsn.n, hsn.n.clone().addScaledVector(hs.U, -0.45).normalize(), sLen, hs.skull * 0.048, hRnd, cSn,
        swayOf(Z, sLen * 0.14, 1.6, hRnd), {
          style: dragon ? 'moss' : 'lappet',
          rootSampler: headSampler(hSn, PI), prefTan: hs.A, droop: hs.U.clone().negate(),
          depth: dragon ? 1 : 0, branch: 0.62,
          tipCol: dragon ? new THREE.Color(g.leaf.colA) : cSn.clone().lerp(paleC, 0.45), glow: glow * 0.3,
        });
    }
  }

  // ── 5. BROODING EGG CLUTCH ON VENTRAL TAIL (Seadragons & Pipehorses — Image 6!) ──
  const eggAmt = Math.max(g.eggBrood ?? 0, dragon ? (g.pouch ?? 0) : 0);
  if (eggAmt > 0.2) {
    const eRnd = mulberry(seed ^ 0xe99b700d);
    eggs.curHead = 0;
    const eggA = new THREE.Color(g.pal.knob).lerp(new THREE.Color('#ff4f86'), 0.72);
    const eggB = eggA.clone().lerp(new THREE.Color('#ffd0df'), 0.42);
    const count = Math.round(30 + 42 * eggAmt);
    for (let i = 0; i < count; i++) {
      const K = nT + 0.4 + eRnd() * 6.4;
      const phi = PI + (eRnd() - 0.5) * 1.68;
      const q = surf(K, phi);
      const rr = q.r * (0.105 + 0.045 * eRnd());
      hBall(eggs, q.P.clone().addScaledVector(q.n, rr * 0.18), rr, eggA.clone().lerp(eggB, eRnd()), rigid(), 0, 5, 3, 0.16 + glow * 0.3);
    }
  }

  // ── 6. FINS: sculling dorsal fan, ear-like pectorals & tiny anal fin ──
  const f0 = new THREE.Color(g.pal.fin[0]), f1 = new THREE.Color(g.pal.fin[1]), f2 = new THREE.Color(g.pal.fin[2]);
  const rc = g.rayCols ? g.rayCols.map((c) => new THREE.Color(c)) : null;
  const tmpC = new THREE.Color();
  const finCol = (root: THREE.Color, soft: number) => (u: number, v: number, out: THREE.Color) => {
    out.copy(root).lerp(f0, sm(v * 6));
    out.lerp(f1, sm((v - 0.28) / 0.3) * (1 - sm((v - 0.74) / 0.16)) * 0.95);
    out.lerp(f2, sm((v - 0.7) / 0.18));
    if (rc) { const t = clamp(u) * 2; tmpC.copy(t < 1 ? rc[0] : rc[1]).lerp(t < 1 ? rc[1] : rc[2], t < 1 ? t : t - 1); out.lerp(tmpC, 0.72 * sm((v - 0.08) / 0.28)); }
    out.lerp(paleC, sm((v - 0.94) / 0.06) * 0.45);
    out.lerp(paleC, soft);
  };
  fins.curHead = 0;
  const ff = clamp(g.finFlare ?? 1, 0.72, 1.65);
  const fShape = g.finShape ?? 'fan';
  const dorsalProf = (u: number) => {
    if (fShape === 'sail') return 0.45 + 0.65 * Math.pow(Math.sin(PI * Math.pow(u, 0.68)), 0.65);
    if (fShape === 'butterfly') return 0.42 + 0.62 * Math.pow(Math.sin(PI * u), 0.48) * (0.86 + 0.18 * Math.cos(PI2 * u * 2));
    if (fShape === 'scallop') return 0.52 + 0.48 * Math.pow(Math.sin(PI * u), 0.55) * (0.90 + 0.12 * Math.cos(PI2 * u * 4));
    if (fShape === 'plume') return 0.40 + 0.68 * Math.pow(u, 0.72) * Math.pow(1 - u, 0.32) * 2.1;
    return 0.52 + 0.48 * Math.pow(Math.sin(PI * Math.pow(u, 0.85)), 0.55);
  };
  const pecProf = (u: number) => {
    if (fShape === 'butterfly') return 0.62 + 0.44 * Math.sin(PI * u) * (0.86 + 0.18 * Math.cos(PI2 * u * 1.5));
    if (fShape === 'sail' || fShape === 'plume') return 0.58 + 0.48 * Math.pow(Math.sin(PI * Math.pow(u, 0.78)), 0.62);
    return 0.72 + 0.28 * Math.sin(PI * u);
  };

  if (g.dorsalH > 0.005) {
    hFin(fins, {
      at: (u) => { const q = surf(lerp(dK0, dK1, u), 0); return { P: q.P.clone().addScaledVector(q.n, -0.0025), out: q.n.clone().addScaledVector(q.T, 0.1).normalize(), fwd: q.T.clone() }; },
      h: g.dorsalH, rays: g.dorsalRays, spread: (fShape === 'butterfly' ? 0.72 : 0.56) * ff, profile: dorsalProf,
      col: finCol(skinCol((dK0 + dK1) / 2, 0), 0), a: { dir: Z, amp: g.dorsalH * 0.13, phase: 0, fq: 32, bend: 0 }, waves: 2.4, glow: glow * 0.82,
    });
  }
  if (g.pecR > 0.005) {
    for (const sd of [1, -1]) {
      const qm = surf(0.6, sd * 1.8);
      fins.curHead = headW(qm.u);
      const outOf = (q: Surf) => q.n.clone().multiplyScalar(0.8).addScaledVector(q.N, 0.5).addScaledVector(q.T, 0.15).normalize();
      const nrm = new V3().crossVectors(outOf(qm), qm.T).normalize();
      hFin(fins, {
        at: (u) => { const q = surf(lerp(0.3, 0.95, u), sd * 1.8); return { P: q.P.clone().addScaledVector(q.n, -0.002), out: outOf(q), fwd: q.T.clone() }; },
        h: g.pecR * Math.sqrt(ff), rays: Math.round(12 + 4 * ff), spread: (fShape === 'butterfly' ? 1.18 : 1.0) * ff, profile: pecProf,
        col: finCol(skinCol(0.6, sd * 1.8), 0.18), a: { dir: nrm, amp: g.pecR * 0.16, phase: sd, fq: 28, bend: 0 }, waves: 1.5, glow: glow * 0.65,
      });
    }
    fins.curHead = 0;
  }
  hFin(fins, {
    at: (u) => { const q = surf(lerp(nT - 0.9, nT - 0.15, u), PI); return { P: q.P.clone().addScaledVector(q.n, -0.0015), out: q.n.clone().addScaledVector(q.T, 0.35).normalize(), fwd: q.T.clone() }; },
    h: g.dorsalH * 0.2, rays: 4, spread: 0.6, profile: (u) => 0.6 + 0.4 * Math.sin(PI * u), col: finCol(skinCol(nT - 0.5, PI), 0.1),
    a: { dir: Z, amp: g.dorsalH * 0.03, phase: 1, fq: 24, bend: 0 }, waves: 1, sub: 6, nv: 5,
  });

  // ── 7. EYES: turrets on the sculpted orbits ──
  const eyes: { c: Vec; out: Vec }[] = [];
  for (const sd of [1, -1]) {
    const q = hs.surf(hs.eyeH, sd * hs.phiE);
    eyes.push({ c: q.P.clone().addScaledVector(q.n, -hs.er * 0.49), out: q.n.clone().addScaledVector(hs.A, 0.18).normalize() });
  }
  return { bp, armour, cirri, lobes, headCrest, eggs, fins, eyes };
}

// ── mesh utilities ──────────────────────────────────────────────────────────
function orientOut(pos: ArrayLike<number>, idx: number[]) {
  const n = pos.length / 3;
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) { cx += pos[i * 3]; cy += pos[i * 3 + 1]; cz += pos[i * 3 + 2]; }
  cx /= n; cy /= n; cz /= n;
  let vol = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ax = pos[a] - cx, ay = pos[a + 1] - cy, az = pos[a + 2] - cz;
    const bx = pos[b] - cx, by = pos[b + 1] - cy, bz = pos[b + 2] - cz;
    const qx = pos[c] - cx, qy = pos[c + 1] - cy, qz = pos[c + 2] - cz;
    vol += ax * (by * qz - bz * qy) - ay * (bx * qz - bz * qx) + az * (bx * qy - by * qx);
  }
  if (vol < 0) for (let t = 0; t < idx.length; t += 3) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
}
function weldSeam(geo: THREE.BufferGeometry, rows: number, cols: number) {
  const N = geo.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i <= rows; i++) {
    const a = i * (cols + 1), b = a + cols;
    const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1;
    N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l);
  }
  N.needsUpdate = true;
}
function shareNeckNormal(a: THREE.BufferAttribute, b: THREE.BufferAttribute, start: number, cols: number) {
  const n = new V3(), t = new V3();
  for (let j = 0; j <= cols; j++) {
    n.fromBufferAttribute(a, j).add(t.fromBufferAttribute(b, start + j)).normalize();
    a.setXYZ(j, n.x, n.y, n.z); b.setXYZ(start + j, n.x, n.y, n.z);
  }
}
function setMorph(geo: THREE.BufferGeometry, pB: Float32Array, fix?: (g: THREE.BufferGeometry) => void) {
  const pA = geo.getAttribute('position') as THREE.BufferAttribute;
  if (pB.length !== pA.count * 3) return;
  const arr = pA.array as Float32Array;
  let diff = 0;
  for (let i = 0; i < pB.length; i++) diff = Math.max(diff, Math.abs(pB[i] - arr[i]));
  if (diff < 1e-5) return;
  const t = new THREE.BufferGeometry();
  t.setAttribute('position', new THREE.BufferAttribute(pB, 3));
  t.setIndex(geo.getIndex());
  t.computeVertexNormals();
  fix?.(t);
  geo.morphAttributes.position = [t.getAttribute('position') as THREE.BufferAttribute];
  geo.morphAttributes.normal = [t.getAttribute('normal') as THREE.BufferAttribute];
}
function ensure(geo: THREE.BufferGeometry) {
  const n = geo.getAttribute('position').count;
  const need = (name: string, size: number) => { if (!geo.getAttribute(name)) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size)); };
  need('aSway', 4); need('aFq', 1); need('aHead', 1); need('aGlow', 1); need('aFuv', 2);
}

interface HorseU { uT: { value: number }; uAct: { value: number }; uNod: { value: number }; uPivot: { value: THREE.Vector2 }; uGlowK: { value: number } }
interface PatchOpt { sss?: number; glow?: number; fin?: number; tip?: boolean; dermal?: number; leaf?: boolean; eye?: boolean }

/**
 * Unified stylized watercolor + calligraphic ink shader for seahorses & seadragons.
 * All scalar tuning runs as uniforms so shader programs compile ONCE and are reused across every specimen.
 */
function patch<M extends THREE.Material>(m: M, U: HorseU, fu: FishUniforms, o: PatchOpt = {}): M {
  const tip = !!o.tip, leaf = !!o.leaf, finOn = (o.fin ?? 0) > 0, isEye = !!o.eye;
  const hParams = {
    uHSss: { value: o.sss ?? 0 },
    uHGlow: { value: o.glow ?? 0 },
    uHFin: { value: o.fin ?? 0 },
    uHDermal: { value: o.dermal ?? 0 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, fu, hParams);
    sh.vertexShader = (tip ? 'attribute vec4 aTip;\nvarying vec4 vTip;\n' : '')
      + 'attribute vec4 aSway;\nattribute float aFq;\nattribute float aHead;\nattribute float aGlow;\nattribute vec2 aFuv;\n'
      + 'uniform float uT, uAct, uNod;\nuniform vec2 uPivot;\n'
      + 'varying float vGlow;\nvarying vec2 vFuv;\nvarying vec3 vHWorld;\n'
      + sh.vertexShader
        .replace('#include <morphnormal_vertex>', `#include <morphnormal_vertex>
  { float hn = aHead * uNod; float hc = cos(hn), hs = sin(hn); objectNormal.xy = vec2(hc * objectNormal.x - hs * objectNormal.y, hs * objectNormal.x + hc * objectNormal.y); }`)
        .replace('#include <project_vertex>', `transformed += aSway.xyz * uAct * (sin(uT * aFq + aSway.w) + 0.35 * sin(uT * aFq * 2.3 + aSway.w * 1.7));
  { float hn = aHead * uNod; float hc = cos(hn), hs = sin(hn); vec2 hd = transformed.xy - uPivot; transformed.xy = uPivot + vec2(hc * hd.x - hs * hd.y, hs * hd.x + hc * hd.y); }
  vGlow = aGlow; vFuv = aFuv;${tip ? '\n  vTip = aTip;' : ''}
  vHWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #include <project_vertex>`);
    if (isEye) {
      // Jewel-like high-quality glossy seahorse eye with crisp dual specular catchlights
      sh.fragmentShader = 'varying float vGlow;\nvarying vec2 vFuv;\nvarying vec3 vHWorld;\n' + sh.fragmentShader
        .replace('#include <opaque_fragment>', `{
  vec3 eN = normalize(normal), eV = normalize(vViewPosition);
  vec3 h1 = normalize(normalize(vec3(0.36, 0.78, 0.52)) + eV);
  vec3 h2 = normalize(normalize(vec3(-0.45, -0.35, 0.82)) + eV);
  float sp1 = smoothstep(0.955, 0.992, max(dot(eN, h1), 0.0));
  float sp2 = smoothstep(0.974, 0.996, max(dot(eN, h2), 0.0)) * 0.4;
  outgoingLight += vec3(1.0, 0.985, 0.95) * (sp1 * 0.95 + sp2 * 0.5);
}
#include <opaque_fragment>`);
      return;
    }
    let fs = (tip ? 'varying vec4 vTip;\n' : '')
      + `varying float vGlow;\nvarying vec2 vFuv;\nvarying vec3 vHWorld;\n`
      + `uniform float uGlowK, uHSss, uHGlow, uHFin, uHDermal, uStageDark;\n`
      + `uniform sampler2D uPaperTex;\nuniform vec4 uWcA, uWcB;\n`
      + `uniform vec3 uPaperCol, uShadowCol, uInkCol, uKeyDir, uKeyCol;\n`
      + `float hRay = 0.0, hBacklit = 0.0, hEdge = 0.0;\n`
      + `vec3 hConc(vec3 c, float a){ vec3 d = pow(max(c, vec3(0.0008)), vec3(1.0 + 0.42 * a)) * (1.0 - 0.24 * a); float l = dot(d, vec3(0.2126, 0.7152, 0.0722)); return max(mix(vec3(l), d, 1.0 + 0.28 * a), vec3(0.0)); }\n`
      + sh.fragmentShader;
    // Wet-in-wet UV bleed & 4-tap capillary pigment-edge pooling on seahorse/seadragon skin maps
    fs = fs.replace('#include <map_fragment>', `#ifdef USE_MAP
  { vec4 hp = texture2D(uPaperTex, vMapUv * vec2(3.5, 2.2));
    vec2 wuv = vec2(clamp(vMapUv.x + (hp.b - 0.5) * 0.011 * uWcA.x, 0.002, 0.998), fract(vMapUv.y + (hp.r - 0.5) * 0.014 * uWcA.x));
    vec4 c0 = texture2D(map, wuv);
    float ex = 0.0042, ey = 0.0085;
    vec3 cL = texture2D(map, vec2(max(0.002, wuv.x - ex), wuv.y)).rgb;
    vec3 cR = texture2D(map, vec2(min(0.998, wuv.x + ex), wuv.y)).rgb;
    vec3 cD = texture2D(map, vec2(wuv.x, fract(wuv.y - ey))).rgb;
    vec3 cU = texture2D(map, vec2(wuv.x, fract(wuv.y + ey))).rgb;
    hEdge = smoothstep(0.045, 0.34, length(cR - cL) + length(cU - cD));
    diffuseColor.rgb *= mix(c0.rgb, 0.25 * (cL + cR + cD + cU), clamp(0.18 * uWcA.x, 0.0, 0.30));
    diffuseColor.a *= c0.a; }
#endif`);
    if (tip) {
      fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
  { float ta = clamp(vTip.a, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vTip.rgb, ta);
    ${leaf ? `float edgeT = pow(clamp(vFuv.y, 0.0, 1.0), 1.6) * smoothstep(0.08, 0.45, vFuv.x);
    float vein = exp(-pow(vFuv.y / 0.14, 2.0)) * (1.0 - 0.55 * vFuv.x);
    float sideVein = pow(0.5 + 0.5 * sin(vFuv.x * 34.0 - vFuv.y * 15.0), 6.0) * smoothstep(0.12, 0.85, vFuv.y) * (1.0 - 0.4 * vFuv.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(hConc(diffuseColor.rgb, 0.9), uInkCol, 0.45), (vein * 0.28 + sideVein * 0.18 + smoothstep(0.82, 1.0, vFuv.y) * 0.32) * uWcB.x);
    hBacklit = edgeT * 0.55 + ta * 0.18;` : `float fiber = 0.5 + 0.5 * sin(vFuv.x * 38.0 + vFuv.y * 12.0);
    diffuseColor.rgb *= 1.0 + (fiber - 0.5) * 0.08 * ta * uHDermal;
    hBacklit = pow(clamp(vFuv.y, 0.0, 1.0), 1.8) * ta * uHDermal * 0.32;`} }`);
    }
    if (finOn) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
  { float fv = clamp(vFuv.y, 0.0, 1.0); float dR = abs(fract(vFuv.x + 0.5) - 0.5); float w0 = mix(0.11, 0.05, fv);
    float ray = (1.0 - smoothstep(w0 * 0.4, w0, dR)) * (1.0 - 0.55 * smoothstep(0.5, 0.78, fv));
    float br = abs(dR - 0.12 * smoothstep(0.45, 0.95, fv));
    ray = max(ray, (1.0 - smoothstep(w0 * 0.25, w0 * 0.7, br)) * smoothstep(0.42, 0.62, fv));
    hRay = ray;
    vec3 rayInk = mix(hConc(diffuseColor.rgb, 0.9), uInkCol, 0.42 * uWcB.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, rayInk, ray * 0.32 * uWcB.z);
    float fRim = smoothstep(0.86, 0.99, fv);
    diffuseColor.rgb = mix(diffuseColor.rgb, rayInk, fRim * 0.48 * uWcA.y);
    diffuseColor.rgb = mix(hConc(diffuseColor.rgb, 0.28), diffuseColor.rgb, uStageDark);
    float al = mix(max(0.76, uHFin), 0.98, ray) * (1.0 - 0.12 * smoothstep(0.90, 1.0, fv));
    diffuseColor.a = mix(al, 1.0, 1.0 - smoothstep(0.0, 0.14, fv)); }`);
    fs = fs.replace('#include <opaque_fragment>', `{
  vec3 N = normalize(normal), V = normalize(vViewPosition);
  vec3 nW = normalize((vec4(N, 0.0) * viewMatrix).xyz);
  vec3 L = normalize(uKeyDir);
  vec3 alb = max(diffuseColor.rgb, vec3(0.0));
  vec4 pObj = texture2D(uPaperTex, vHWorld.xy * 1.55 + vec2(vHWorld.z * 0.85));
  float tooth = pObj.r;
  float gran  = pObj.g;
  float bloom = pObj.b;
  // Rich opaque-body watercolor density & capillary drying edges (multiplicative lift avoids linear-space milky washout!)
  float pool = (bloom - 0.49) * 1.7 * uWcB.y;
  alb = pool > 0.0
    ? mix(alb, hConc(alb, 0.62), clamp(pool * 0.24, 0.0, 0.24))
    : alb * (1.0 + clamp(-pool * 0.16, 0.0, 0.16));
  if (hEdge > 0.001) {
    vec3 eCol = mix(hConc(alb, 1.05), uInkCol, 0.28 * uWcB.x);
    alb = mix(alb, eCol, clamp(hEdge * (0.62 + 0.55 * gran) * 0.44 * uWcA.y, 0.0, 0.50));
  }
  // Chromatic watercolor lighting (cool ultramarine/violet shadow glaze + luminous faithful midtones)
  float ndlRaw = dot(nW, L) * 0.5 + 0.5;
  float ndl = clamp(ndlRaw + (bloom - 0.5) * 0.12 + (tooth - 0.5) * 0.055 * uWcA.w, 0.0, 1.0);
  float shdBand = smoothstep(0.16, 0.54, ndl);
  float litBand = smoothstep(0.50, 0.90, ndl);
  float warmness = clamp((alb.r - alb.b) * 1.4 + 0.5, 0.0, 1.0);
  vec3 glaze = mix(uShadowCol, vec3(0.46, 0.34, 0.58), warmness * 0.55);
  vec3 deep = hConc(alb, 0.68);
  vec3 wc = mix(mix(deep * 0.48, deep * (0.45 + 0.55 * glaze), 0.76), alb * mix(vec3(0.98, 0.99, 1.01), uKeyCol * 1.08, 0.60), shdBand);
  wc = mix(wc, wc * (1.0 + 0.20 * uWcB.w), litBand * 0.75);
  // Crisp tight dry-brush gouache glint along sunlit bony rings
  vec3 vW = normalize((vec4(V, 0.0) * viewMatrix).xyz);
  float spec = pow(max(dot(nW, normalize(L + vW)), 0.0), 32.0);
  float dry = smoothstep(0.36, 0.82, spec * (0.58 + 0.76 * tooth));
  wc = mix(wc, mix(wc * 1.38 + vec3(0.05), uPaperCol, 0.40), clamp(dry * 0.18 * uWcB.w, 0.0, 0.24));
  // Subtle backlit leaf/frond warmth + bioluminescent dots
  float graz = 1.0 - abs(dot(N, V));
  float gTerm = ${finOn ? 'vGlow * uGlowK * (0.3 + 0.7 * hRay)' : 'vGlow * uGlowK'};
  wc += alb * (uHGlow + gTerm * 0.65 + (uHSss * 0.45 + hBacklit * 0.32) * pow(graz, 2.6) + hBacklit * 0.12);
  wc += totalEmissiveRadiance * 0.55;
  // Object-anchored watercolor tooth & granulation
  wc *= 1.0 + (tooth - 0.5) * 0.12 * uWcA.w + (gran - 0.5) * 0.055 * uWcA.z;
  // Calligraphic sepia-indigo ink contour
  float shadeBias = mix(1.0, 0.55, smoothstep(0.25, 0.85, ndlRaw));
  float inkMask = smoothstep(${finOn ? '0.72' : '0.58'}, ${finOn ? '0.94' : '0.84'}, graz + (tooth - 0.5) * 0.11) * shadeBias;
  wc = mix(wc, mix(hConc(alb, 1.25), uInkCol, 0.64), clamp(inkMask * 0.54 * uWcB.x * mix(1.0, 0.55, uStageDark), 0.0, 0.65));
  if (uStageDark > 0.3) wc += mix(alb, vec3(0.75, 0.88, 0.98), 0.5) * smoothstep(0.74, 0.96, graz) * uStageDark * 0.22;
  ${finOn ? '' : 'diffuseColor.a = 1.0;'}
  outgoingLight = max(wc, vec3(0.0));
}
#include <opaque_fragment>`);
    // Strip dead Lambert light/IBL loops since our watercolor NPR shader computes outgoingLight directly
    fs = fs
      .replace('#include <lights_lambert_fragment>', '')
      .replace('#include <lights_fragment_begin>', '')
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '')
      .replace('#include <aomap_fragment>', '')
      .replace('#include <envmap_fragment>', '');
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => isEye ? 'wc-horse-eye-v3' : `wc-horse-v3-${tip ? 1 : 0}-${leaf ? 1 : 0}-${finOn ? 1 : 0}`;
  return m;
}

function makeHorseInkMat(U: HorseU, fu: FishUniforms): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U, fu) as unknown as Record<string, THREE.IUniform>,
    side: THREE.BackSide,
    transparent: false,
    depthWrite: true,
    vertexShader: /* glsl */ `
      attribute float aHead;
      uniform float uNod;
      uniform vec2 uPivot;
      uniform vec4 uWcB;
      varying float vInkOn;
      #include <morphtarget_pars_vertex>
      void main() {
        vec3 objectNormal = vec3(normal);
        #include <morphnormal_vertex>
        vec3 transformed = vec3(position);
        #include <morphtarget_vertex>
        float hn = aHead * uNod, hc = cos(hn), hs = sin(hn);
        objectNormal.xy = vec2(hc * objectNormal.x - hs * objectNormal.y, hs * objectNormal.x + hc * objectNormal.y);
        vec2 hd = transformed.xy - uPivot;
        transformed.xy = uPivot + vec2(hc * hd.x - hs * hd.y, hs * hd.x + hc * hd.y);
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        float dist = max(0.6, -mv.z);
        float nib = 0.78 + 0.22 * sin(transformed.y * 21.0 + transformed.x * 15.0);
        float w = 0.00135 * clamp(dist * 0.56, 0.52, 2.0) * nib * clamp(uWcB.x, 0.0, 1.3);
        vec3 ext = transformed + normalize(objectNormal) * w;
        vInkOn = uWcB.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(ext, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uInkCol, uPaperCol;
      uniform float uStageDark;
      varying float vInkOn;
      void main() {
        if (vInkOn < 0.04) discard;
        vec3 base = mix(uInkCol, vec3(0.06, 0.10, 0.16), uStageDark * 0.55);
        gl_FragColor = vec4(mix(uPaperCol * 0.55, base, clamp(vInkOn, 0.25, 1.0)), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  mat.customProgramCacheKey = () => 'wc-horse-ink-v3';
  return mat;
}

export function buildHorse(sp: Species, seed = 1): FishBuild {
  const g = sp.horse!;
  const axA = horseAxis(g), axB = axisRaw(g, axA.curl * 0.8);
  const hs = headShape(g, axA);
  const pig = makePigment(g, hs.info);
  const Ktot = axA.Ktot, uT = axA.uT, Z = new V3(0, 0, 1);
  const rows = Math.round(clamp(Ktot * 2.8, 76, 116)), cols = 20;
  const gs = (g.seed ^ Math.imul(seed | 0, 0x9e3779b1)) >>> 0;
  const plan = buildDermalPlan(g, axA, gs);
  const A = grow(g, axA, hs, pig, gs, rows, cols, plan);
  const B = grow(g, axB, hs, pig, gs, rows, cols, plan);

  // ── body loft topology (shared by both postures) ──
  const buv = new Float32Array(((rows + 1) * (cols + 1) + 1) * 2);
  const bhd = new Float32Array((rows + 1) * (cols + 1) + 1);
  let bk = 0;
  for (let i = 0; i <= rows; i++) {
    const hw = 1 - sm(axA.uOfK((Ktot * i) / rows) / 0.095);
    const ui = i / rows;
    for (let j = 0; j <= cols; j++, bk++) { buv[bk * 2] = ui; buv[bk * 2 + 1] = j / cols; bhd[bk] = hw; }
  }
  buv[bk * 2] = 1; buv[bk * 2 + 1] = 0.5; bhd[bk] = 0;
  const bi: number[] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1; bi.push(a, c, b, b, c, d); }
  { const tip = (rows + 1) * (cols + 1), o = rows * (cols + 1); for (let j = 0; j < cols; j++) bi.push(o + j, tip, o + j + 1); }
  orientOut(A.bp, bi);

  const nH = 28;
  const head = cranialLoft(hs, nH, cols);

  // ── fast watercolor pigment maps (192×48 body, 112×56 head — GPU handles granulation & capillary edges!) ──
  const BW = 192, BH = 48;
  const colU = new Float32Array(BW), colTw = new Float32Array(BW), colTx = new Float32Array(BW), colTy = new Float32Array(BW);
  for (let x = 0; x < BW; x++) {
    const K = ((x + 0.5) / BW) * Ktot, u = axA.uOfK(K), r = axA.rad(u), dK = (Ktot / BW) * 0.5;
    colU[x] = u; colTw[x] = r.tw;
    colTx[x] = Math.max(1e-5, axA.uOfK(K + dK) - axA.uOfK(K - dK));
    colTy[x] = (PI * ((r.rd + r.rv) / 2 + r.w)) / BH;
  }
  const bodyT = paintMaps(BW, BH, (x, y, o) => pig.body(((x + 0.5) / BW) * Ktot, colU[x], colTw[x], (y + 0.5) / BH, o), (x) => [colTx[x], colTy[x]], g.girth * 0.07);
  const HW = 112, HH = 56;
  const throat = new Float32Array(6);
  const headT = paintMaps(HW, HH, (x, y, o) => {
    const h = (x + 0.5) / HW, v = (y + 0.5) / HH;
    pig.head(h, v, o);
    const t = sm((h - 0.86) / 0.14);
    if (t > 0) { pig.body(0.5 * Ktot / BW, 0, 0, v, throat); for (let i = 0; i < 6; i++) o[i] = lerp(o[i], throat[i], t); }
  }, (x) => { const h = (x + 0.5) / HW; return [g.head / HW, (PI * ((hs.top(h) + hs.bot(h)) / 2 + hs.hw(h)) + 1e-4) / HH]; }, hs.skull * 0.049);

  // ── fit to viewer scale, centre ──
  const box = new THREE.Box3(), tmp = new V3();
  const expand = (arr: ArrayLike<number>) => { for (let i = 0; i < arr.length; i += 3) box.expandByPoint(tmp.set(arr[i], arr[i + 1], arr[i + 2])); };
  expand(A.bp); expand(head.rest); expand(head.open);
  expand(A.lobes.pos); expand(A.cirri.pos); expand(A.headCrest.pos); expand(A.eggs.pos); expand(A.fins.pos); expand(A.armour.pos);
  const size = box.getSize(new V3()), ctr = box.getCenter(new V3());
  ctr.z = 0;
  const k = 2.3 / Math.max(size.x, size.y, 0.2);
  const xf = (arr: ArrayLike<number>) => { const o = new Float32Array(arr.length); for (let i = 0; i < arr.length; i += 3) { o[i] = (arr[i] - ctr.x) * k; o[i + 1] = (arr[i + 1] - ctr.y) * k; o[i + 2] = arr[i + 2] * k; } return o; };
  const world = (p: Vec) => new V3((p.x - ctr.x) * k, (p.y - ctr.y) * k, p.z * k);

  const U: HorseU = { uT: { value: 0 }, uAct: { value: 1 }, uNod: { value: 0 }, uPivot: { value: new THREE.Vector2() }, uGlowK: { value: 1.5 } };
  { const p = axA.pos(0.015); U.uPivot.value.set((p[0] - ctr.x) * k, (p[1] - ctr.y) * k); }

  const bodyG = new THREE.BufferGeometry();
  bodyG.setAttribute('position', new THREE.BufferAttribute(xf(A.bp), 3));
  bodyG.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2));
  bodyG.setAttribute('aHead', new THREE.Float32BufferAttribute(bhd, 1));
  bodyG.setIndex(bi);
  bodyG.computeVertexNormals();
  weldSeam(bodyG, rows, cols);
  setMorph(bodyG, xf(B.bp), (t) => weldSeam(t, rows, cols));
  ensure(bodyG);

  const headG = new THREE.BufferGeometry();
  headG.setAttribute('position', new THREE.BufferAttribute(xf(head.rest), 3));
  headG.setAttribute('uv', new THREE.Float32BufferAttribute(head.uv, 2));
  headG.setAttribute('color', new THREE.Float32BufferAttribute(head.color, 3));
  headG.setAttribute('aHead', new THREE.BufferAttribute(new Float32Array(head.rest.length / 3).fill(1), 1));
  headG.setIndex(head.idx);
  headG.addGroup(0, head.interiorIndex, 0);
  headG.addGroup(head.interiorIndex, head.idx.length - head.interiorIndex, 1);
  headG.computeVertexNormals();
  weldSeam(headG, nH + head.oralRows, cols);
  setMorph(headG, xf(head.open), (t) => weldSeam(t, nH + head.oralRows, cols));
  const neckRow = nH * (cols + 1);
  const bn = bodyG.getAttribute('normal') as THREE.BufferAttribute, hn = headG.getAttribute('normal') as THREE.BufferAttribute;
  shareNeckNormal(bn, hn, neckRow, cols);
  for (const n of [bodyG.morphAttributes.normal?.[0], headG.morphAttributes.normal?.[0]]) {
    if (!(n instanceof THREE.BufferAttribute)) continue;
    const isBody = n === bodyG.morphAttributes.normal?.[0];
    const start = isBody ? 0 : neckRow, q = new V3();
    for (let j = 0; j <= cols; j++) { q.fromBufferAttribute(bn, j); n.setXYZ(start + j, q.x, q.y, q.z); }
  }
  ensure(headG);

  /** Build outgrowth geometry with root-normal welding applied cleanly to BOTH coiled & relaxed postures. */
  const accGeo = (a: HAcc, b: HAcc) => {
    const geo = a.geometry();
    geo.setAttribute('position', new THREE.BufferAttribute(xf(a.pos), 3));
    const sw = geo.getAttribute('aSway') as THREE.BufferAttribute;
    for (let i = 0; i < sw.count; i++) sw.setXYZ(i, sw.getX(i) * k, sw.getY(i) * k, sw.getZ(i) * k);
    geo.computeVertexNormals();
    a.applyWelds(geo.getAttribute('normal') as THREE.BufferAttribute);
    setMorph(geo, xf(b.pos), (t) => b.applyWelds(t.getAttribute('normal') as THREE.BufferAttribute));
    ensure(geo);
    return geo;
  };

  // ── materials: unified lean watercolor Lambert shader + glossy jewel-like Physical eyes ──
  const fu = makeUniforms();
  fu.uInkCol.value.copy(new THREE.Color('#242738')).lerp(new THREE.Color(g.pal.ramp[0]).multiplyScalar(0.28), 0.38);
  const glowK = clamp(g.glow ?? 0);
  const skinMat = (t: SkinMaps, vertexColors = false, opt: PatchOpt = {}) => patch(new THREE.MeshLambertMaterial({
    map: t.map, vertexColors,
    emissiveMap: t.glow, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.2 + 1.4 * glowK,
  }), U, fu, { sss: opt.sss ?? 0.16, ...opt });

  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  for (const t of [bodyT, headT]) disposables.push(t.map, t.glow);
  const morphed: THREE.Mesh[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], name: string, order = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name; mesh.frustumCulled = false; mesh.castShadow = true; mesh.renderOrder = order;
    if (geo !== headG && geo.morphAttributes.position) morphed.push(mesh);
    group.add(mesh); disposables.push(geo, ...(Array.isArray(mat) ? mat : [mat]));
    return mesh;
  };

  add(bodyG, skinMat(bodyT), 'body', 1);
