  const oralMat = patch(new THREE.MeshLambertMaterial({ color: new THREE.Color(g.pal.ramp[0]).lerp(new THREE.Color('#3b1724'), 0.64), vertexColors: true }), U, fu);
  const headMesh = add(headG, [skinMat(headT, true), oralMat], 'head', 1);
  // Zero-cost calligraphic dip-pen silhouette hull reusing bodyG & headG
  const inkMat = makeHorseInkMat(U, fu);
  const bodyInk = new THREE.Mesh(bodyG, inkMat);
  bodyInk.name = 'body:ink'; bodyInk.frustumCulled = false; bodyInk.renderOrder = 0;
  if (bodyG.morphAttributes.position) morphed.push(bodyInk);
  group.add(bodyInk);
  const headInk = new THREE.Mesh(headG, inkMat);
  headInk.name = 'head:ink'; headInk.frustumCulled = false; headInk.renderOrder = 0;
  group.add(headInk);
  disposables.push(inkMat);

  // Every body outgrowth wears bodyT; every head outgrowth wears headT — ZERO texture seams!
  if (!A.armour.empty) add(accGeo(A.armour, B.armour), skinMat(bodyT, false, { tip: true, dermal: 0.22, sss: 0.18 }), 'armour', 1);
  if (!A.cirri.empty) add(accGeo(A.cirri, B.cirri), skinMat(bodyT, false, { tip: true, dermal: 0.85, sss: 0.24 }), 'skin:cirri', 1);
  if (!A.lobes.empty) add(accGeo(A.lobes, B.lobes), skinMat(bodyT, false, { tip: true, dermal: 0.95, sss: 0.30, leaf: true }), 'skin:marine-lobes', 1);
  if (!A.headCrest.empty) add(accGeo(A.headCrest, B.headCrest), skinMat(headT, false, { tip: true, dermal: 0.72, sss: 0.22 }), 'skin:head-crest', 1);
  if (!A.eggs.empty) {
    const eggMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), U, fu, { sss: 0.34, glow: 0.08 });
    add(accGeo(A.eggs, B.eggs), eggMat, 'skin:brood-eggs', 2);
  }
  if (!A.fins.empty) add(accGeo(A.fins, B.fins), patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false }), U, fu, { sss: 0.24, glow: 0.06, fin: 0.58 }), 'fins', 3);

  // ── high-quality glossy turret eyes ──
  const o6 = new Float32Array(6);
  pig.head(hs.eyeH, hs.phiE / PI2, o6);
  const skinE = new THREE.Color().setRGB(clamp(o6[0] / 255), clamp(o6[1] / 255), clamp(o6[2] / 255), THREE.SRGBColorSpace);
  const eg = eyeGeometry(hs.er * k, new THREE.Color(g.pal.iris), new THREE.Color(g.pal.iris2), skinE, g.pat.headRays > 0.2 ? new THREE.Color(g.pal.line) : null, g.orbit ? new THREE.Color(g.orbit) : null);
  ensure(eg);
  const eyeMat = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.025, iridescence: 0.25, iridescenceIOR: 1.3 }), U, fu, { eye: true });
  disposables.push(eg, eyeMat);
  const eyeState = A.eyes.map((e) => {
    const mesh = new THREE.Mesh(eg, eyeMat);
    mesh.name = 'eye'; mesh.frustumCulled = false; mesh.renderOrder = 1;
    const p0 = world(e.c);
    mesh.position.copy(p0);
    const base = new THREE.Quaternion().setFromUnitVectors(Z, e.out);
    mesh.quaternion.copy(base);
    group.add(mesh);
    return { mesh, p0, base, y: 0, p: 0, ty: 0, tp: 0, next: Math.random() * 2 };
  });

  const radius = (size.length() * k) / 2;
  const headAt = world(hs.at(hs.opH)), mouthAt = world(hs.at(0.20)), tailAt = world(new V3(...axA.pos(uT + (1 - uT) * 0.62), 0));
  const mouthDir = hs.A.clone().multiplyScalar(0.70).addScaledVector(hs.Z, 0.72).addScaledVector(hs.U, 0.25);
  const pivot = new V3(U.uPivot.value.x, U.uPivot.value.y, 0);
  const eul = new THREE.Euler(), qq = new THREE.Quaternion(), qn = new THREE.Quaternion();
  let rock = 0;
  return {
    group, model: new BodyModel(sp, 2), uniforms: fu, radius, wing: 0, maxGape: 1,
    swim: { amp: 0, wave: 1, freq: 1, a0: 0, pow: 1, flap: 0, finWave: 0 },
    dispose: (retainMaterial) => {
      for (const d of disposables) {
        if (retainMaterial && d instanceof THREE.Material && retainMaterial(d)) continue;
        d.dispose();
      }
    },
    focus: (view) => view === 'front' ? { at: mouthAt, size: g.head * 0.75 * k, dir: mouthDir } : view === 'tail' ? { at: tailAt, size: (1 - uT) * 0.61 * k } : view === 'portrait' || view === 'gills' ? { at: headAt, size: g.head * 1.10 * k } : undefined,
    tick: ({ ft, clock, dt, fins: finsOn, eyes: eyesOn, swim, gape }) => {
      U.uT.value = ft;
      U.uAct.value += ((finsOn ? 1 : 0) - U.uAct.value) * Math.min(1, dt * 4);
      rock += ((swim ? 1 : 0) - rock) * Math.min(1, dt * 2);
      group.rotation.z = rock * 0.04 * Math.sin(clock * 0.52);
      group.rotation.y = rock * 0.07 * Math.sin(clock * 0.31 + 1);
      const curl = rock * (0.5 - 0.5 * Math.cos(clock * 0.42));
      for (const m of morphed) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = curl;
      if (headMesh.morphTargetInfluences) headMesh.morphTargetInfluences[0] = clamp(gape);
      if (headInk.morphTargetInfluences) headInk.morphTargetInfluences[0] = clamp(gape);
      const nod = rock * (0.036 * Math.sin(clock * 0.73) + 0.017 * Math.sin(clock * 1.9 + 1.2)) + gape * 0.045;
      U.uNod.value = nod;
      qn.setFromAxisAngle(Z, nod);
      const kk = 1 - Math.exp(-dt * 16);
      for (const e of eyeState) {
        if (eyesOn) { e.next -= dt; if (e.next <= 0) { e.next = 0.5 + Math.random() * 2.6; e.ty = (Math.random() - 0.5) * 0.9; e.tp = (Math.random() - 0.5) * 0.6; } }
        else { e.ty = 0; e.tp = 0; }
        e.y += (e.ty - e.y) * kk; e.p += (e.tp - e.p) * kk;
        e.mesh.position.copy(e.p0).sub(pivot).applyQuaternion(qn).add(pivot);
        e.mesh.quaternion.copy(qn).multiply(e.base).multiply(qq.setFromEuler(eul.set(e.p, e.y, 0)));
      }
    },
  };
}

/** Lateral silhouette for thumbnails and the morphometric plate (SVG paths in a w × h box, head to the right). */
export function horseGlyph(g: HorseGenome, w: number, h: number, pad = 3) {
  const ax = horseAxis(g), hs = headShape(g, ax);
  const pts: [number, number][] = [], back: [number, number][] = [];
  const N = 90;
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = ax.th(u), p = ax.pos(u), r = ax.rad(u);
    pts.push([p[0] + Math.sin(a) * r.rd, p[1] - Math.cos(a) * r.rd]);
    back.push([p[0] - Math.sin(a) * r.rv, p[1] + Math.cos(a) * r.rv]);
  }
  const head: [number, number][] = [], hb: [number, number][] = [];
  for (let i = 0; i <= 72; i++) {
    const a = hs.point(i / 72, 0), b = hs.point(i / 72, PI);
    head.push([a.x, a.y]); hb.push([b.x, b.y]);
  }
  const body = [...head, ...pts.slice(1), ...back.reverse(), ...hb.reverse().slice(1)];
  const leaves: [number, number][][] = [];
  const leaf = (x: number, y: number, dx: number, dy: number, len: number) => {
    const a: [number, number][] = [], b: [number, number][] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, lw = len * (0.045 * Math.exp(-t * 7) + 0.16 * Math.sin(PI * t ** 1.35) ** 0.68 * (1 - 0.18 * Math.sin(t * PI * 4) ** 2));
      a.push([x + dx * len * t - dy * lw, y + dy * len * t + dx * lw]);
      b.push([x + dx * len * t + dy * lw, y + dy * len * t - dx * lw]);
    }
    leaves.push([...a, ...b.reverse()]);
  };
  if (isSeadragon(g) && g.fronds > 0.02) {
    const n = Math.round(lerp(5, 13, g.fronds));
    for (let i = 0; i < n; i++) {
      const u = lerp(0.05, 0.90, (i + 0.5) / n), a = ax.th(u), p = ax.pos(u), r = ax.rad(u), sd = i % 2 ? -1 : 1, rr = sd > 0 ? r.rd : r.rv;
      const nx = Math.sin(a) * sd, ny = -Math.cos(a) * sd, len = g.frondLen * lerp(1.12, 0.44, u);
      const dx = nx + Math.cos(a) * 0.4, dy = ny + Math.sin(a) * 0.4, dl = Math.hypot(dx, dy);
      leaf(p[0] + nx * rr * 0.8, p[1] + ny * rr * 0.8, dx / dl, dy / dl, len);
      if (g.form === 'leafy') {
        const ang = 0.32 * sd;
        const bx = (dx * Math.cos(ang) - dy * Math.sin(ang)) / dl, by = (dx * Math.sin(ang) + dy * Math.cos(ang)) / dl;
        leaf(p[0] + nx * rr * 0.8 + (dx / dl) * len * 0.35, p[1] + ny * rr * 0.8 + (dy / dl) * len * 0.35, bx, by, len * 0.62);
      }
    }
  }
  const uF = ax.uOfK(g.ringsT - 0.8), aF = ax.th(uF), pF = ax.pos(uF), rF = ax.rad(uF).rd;
  const fin: [number, number][] = [];
  for (let i = 0; i <= 10; i++) { const an = aF - PI / 2 + lerp(-0.78, 0.78, i / 10); fin.push([pF[0] + Math.sin(aF) * rF * 0.7 + Math.cos(an) * g.dorsalH, pF[1] - Math.cos(aF) * rF * 0.7 + Math.sin(an) * g.dorsalH]); }
  fin.push([pF[0] + Math.sin(aF) * rF * 0.5, pF[1] - Math.cos(aF) * rF * 0.5]);
  const all = [...body, ...leaves.flat(), ...fin];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of all) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const kx = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (y1 - y0));
  const ox = (w - (x1 - x0) * kx) / 2, oy = (h - (y1 - y0) * kx) / 2;
  const X = (x: number) => ox + (x - x0) * kx, Y = (y: number) => oy + (y1 - y) * kx;
  const path = (p: [number, number][]) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('') + 'Z';
  const pair = (x: number, y: number) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
  const rings: string[] = [];
  for (let K = 1.25; K < ax.Ktot - 4; K += K < g.ringsT ? 1 : 2.5) {
    const u = ax.uOfK(K), a = ax.th(u), [x, y] = ax.pos(u), r = ax.rad(u);
    const nx = Math.sin(a), ny = -Math.cos(a), bow = (r.rd + r.rv) * 0.26;
    rings.push(`M${pair(x + nx * r.rd, y + ny * r.rd)}Q${pair(x + Math.cos(a) * bow, y + Math.sin(a) * bow)} ${pair(x - nx * r.rv, y - ny * r.rv)}`);
  }
  const e = hs.point(hs.eyeH, hs.phiE);
  return { body: path(body), rings, leaves: leaves.map(path), fin: path(fin), eye: { x: X(e.x), y: Y(e.y), r: Math.max(0.8, hs.er * kx) } };
}
