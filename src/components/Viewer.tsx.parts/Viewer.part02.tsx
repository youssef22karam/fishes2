      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if ('wireframe' in m) m.wireframe = p.wire;
    });
  }, [p.wire, p.species, p.seed]);
  useEffect(() => {
    const s = st.current;
    if (s?.fish) frame(s.camera, s.controls, p.view, s.fish);
  }, [p.view, p.viewNonce]);
  useEffect(() => {
    const s = st.current;
    if (s && p.strike > 0) s.manualStrike = 0;
  }, [p.strike]);
  useEffect(() => {
    const s = st.current;
    if (!s?.fish || !p.cameraAction) return;
    if (p.cameraAction.kind === 'fit') frame(s.camera, s.controls, s.props.view, s.fish);
    else {
      const delta = s.camera.position.clone().sub(s.controls.target);
      const dist = clamp(delta.length() * (p.cameraAction.kind === 'in' ? 0.76 : 1.29), s.fish.radius * 0.12, s.fish.radius * 11);
      s.camera.position.copy(s.controls.target).addScaledVector(delta.normalize(), dist);
      s.controls.update();
    }
  }, [p.cameraAction]);
  return <div ref={host} className="fish-canvas absolute inset-0">
    {unavailable && <div className="webgl-fallback"><Thumb sp={p.species} w={360} h={185} /><p>3D requires WebGL 2. The species atlas and field guide are still available.</p></div>}
  </div>;
}
function viewingArea(ctl: OrbitControls, cam: THREE.PerspectiveCamera, view: ViewName) {
  const stage = ctl.domElement?.closest<HTMLElement>('.stage');
  const chrome = stage?.querySelector('.stage-top');
  if (!stage || !chrome) { cam.clearViewOffset(); return { x: 0.88, y: 0.80 }; }
  const bounds = stage.getBoundingClientRect(), { width: w, height: h } = bounds;
  if (!w || !h) return { x: 0.88, y: 0.80 };
  const upright = stage.dataset.upright === 'true' && w >= 620 && view !== 'top' && view !== 'below';
  const title = stage.querySelector('.specimen-title')?.getBoundingClientRect();
  const deck = stage.querySelector('.stage-bottom')?.getBoundingClientRect();
  const left = upright ? w * 0.40 : Math.min(32, w * 0.065), right = w - Math.min(35, w * 0.06);
  const bottom = Math.max(h * 0.57, (deck?.top ?? bounds.bottom) - bounds.top - 6);
  const clearance = chrome.getBoundingClientRect().bottom - bounds.top + 12;
  const top = Math.min(bottom - Math.min(145, h * 0.36), upright ? clearance : Math.max(clearance, (title?.bottom ?? 0) - bounds.top + 12));
  stage.style.setProperty('--study-floor', `${bottom}px`);
  cam.setViewOffset(w, h, w / 2 - (left + right) / 2, h / 2 - (top + bottom) / 2, w, h);
  return { x: ((right - left) / w) * 0.96, y: ((bottom - top) / h) * 0.91 };
}

function frame(cam: THREE.PerspectiveCamera, ctl: OrbitControls, view: ViewName, fish: FishBuild) {
  const r = fish.radius, model = fish.model;
  const thin = model.sp.plan === 'ray';
  const fc = fish.focus?.(view);
  const headStudy = view === 'portrait' && !!model.sp.horse;
  const qs = new URLSearchParams(location.search);
  const jawStudy = view === 'front' && !fc && model.hasJaw() && !qs.has('focus');
  const area = viewingArea(ctl, cam, view);
  const dirs: Record<ViewName, THREE.Vector3> = {
    side: new THREE.Vector3(0, 0.028, 1),
    front: model.slenderJaw() ? new THREE.Vector3(0.56, -0.01, 0.82) : new THREE.Vector3(0.91, 0.08, 0.47),
    top: new THREE.Vector3(0.001, 1, 0.02),
    three: thin ? new THREE.Vector3(0.43, 0.64, 0.82) : cephalofoilOf(model.sp) ? new THREE.Vector3(0.35, 0.56, 1) : new THREE.Vector3(0.48, 0.21, 0.95),
    below: new THREE.Vector3(0.20, -0.94, 0.32),
    portrait: new THREE.Vector3(0.52, 0.16, 0.92),
    gills: new THREE.Vector3(0.18, 0.06, 1),
    tail: new THREE.Vector3(-0.12, 0.08, 1),
  };
  const dq = qs.get('dir')?.split(',').map(Number);
  const dir = (dq?.length === 3 && dq.every(Number.isFinite) && dq.some((x) => x !== 0) ? new THREE.Vector3(dq[0], dq[1], dq[2]) : fc?.dir?.clone() ?? dirs[view]).normalize();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
  if (right.lengthSq() < 0.1) right.set(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  const tan = Math.tan(cam.fov * DEG / 2), aspect = Math.max(0.2, cam.aspect);
  const p = new THREE.Vector3();
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  const mouthCloud: THREE.Vector3[] = [];
  if (jawStudy) {
    const joint = model.hingeXY(), angle = -model.jawAngle() * DEG;
    const c = Math.cos(angle), s = Math.sin(angle);
    const end = clamp(Math.max(model.rictus.s + 0.018, model.sp.eye.s + 0.035), 0.04, 0.8);
    const offset = fish.group.children[0].position;
    for (let i = 0; i <= 46; i++) {
      const station = model.sMin + (end - model.sMin) * i / 46;
      for (let j = 0; j < 20; j++) {
        const phi = j / 20 * Math.PI * 2;
        const q = model.surface(station, phi), pose = model.poseAt(station, phi);
        q.x += pose.jut;
        const x = q.x - joint.x, y = q.y - joint.y;
        const animated = q.clone();
        animated.x += pose.jaw * (c * x - s * y - x);
        animated.y += pose.jaw * (s * x + c * y - y);
        mouthCloud.push(q.add(offset).applyQuaternion(fish.group.quaternion), animated.add(offset).applyQuaternion(fish.group.quaternion));
      }
    }
  }
  const scan = (fn: (x: number, y: number, depth: number) => void) => {
    if (jawStudy) { for (const q of mouthCloud) fn(q.dot(right), q.dot(up), q.dot(dir)); return; }
    for (const ch of fish.group.children) {
      if (!(ch instanceof THREE.Mesh) || (headStudy && !['head', 'eye'].includes(ch.name))) continue;
      const a = ch.geometry.getAttribute('position');
      for (let i = 0; i < a.count; i += Math.max(1, Math.floor(a.count / 1900))) {
        p.fromBufferAttribute(a, i).applyQuaternion(ch.quaternion).add(ch.position).applyQuaternion(fish.group.quaternion);
        fn(p.dot(right), p.dot(up), p.dot(dir));
      }
    }
  };
  scan((x, y) => { bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y); bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y); });
  const cx = (bounds[0] + bounds[2]) * 0.5, cy = (bounds[1] + bounds[3]) * 0.5;
  let dist = 0;
  scan((x, y, z) => { dist = Math.max(dist, z + Math.max(Math.abs(x - cx) / (tan * aspect * area.x * (jawStudy ? 0.81 : 1)), Math.abs(y - cy) / (tan * area.y))); });
  const tgt = right.multiplyScalar(cx).addScaledVector(up, cy);
  if (!headStudy && !jawStudy && !fc && (view === 'front' || view === 'portrait' || view === 'gills' || view === 'tail' || qs.has('focus'))) {
    const s = qs.has('focus') ? Number(qs.get('focus')) : view === 'tail' ? 1 + (model.sp.fins.caudal.len ?? 0.18) * 0.35 : view === 'gills' ? model.sp.HL : view === 'portrait' ? clamp(model.sp.HL * 0.45, 0.03, 0.4) : model.mouthTip.s;
    tgt.copy(model.local(Number.isFinite(s) ? s : model.mouthTip.s, view === 'front' ? model.mouthTip.y : 0, 0));
    if (fish.group.children[0]) tgt.add(fish.group.children[0].position);
    tgt.applyQuaternion(fish.group.quaternion);
    const reserve = Math.max(1, 0.61 / area.y, 0.60 / (area.x * aspect));
    if (view === 'front') dist = r * (thin ? 1.46 : 1.65) * reserve;
    if (view === 'portrait') dist = Math.min(dist, r * 1.35 * reserve);
    if (view === 'gills') dist = Math.max(model.sp.body.D * model.L * 1.15, model.sp.HL * model.L * 0.8) / (tan * 0.75) * Math.max(1, 0.8 / aspect);
    if (view === 'tail') dist = Math.max(model.sp.fins.caudal.span * model.L * 0.7, (model.sp.fins.caudal.len ?? 0.2) * model.L) / (tan * 0.7) * Math.max(1, 0.8 / aspect);
  }
  if (fc && !headStudy) {
    tgt.copy(fc.at).applyQuaternion(fish.group.quaternion);
    dist = fc.size / (tan * 1.05) * Math.max(1, 0.61 / area.y, 0.60 / (area.x * aspect));
  }
  if (headStudy || jawStudy) {
    let depthMid = -Infinity;
    scan((_x, _y, z) => { depthMid = Math.max(depthMid, z); });
    const adjust = depthMid - r * 0.33;
    tgt.addScaledVector(dir, adjust);
    dist -= adjust;
  }
  if (qs.has('fy') && Number.isFinite(Number(qs.get('fy')))) tgt.y = Number(qs.get('fy'));
  const zoom = clamp(Number(qs.get('zoom')) || 1, 0.2, 12);
  dist = Math.max(r * 0.13, dist / zoom);
  cam.position.copy(dir.multiplyScalar(dist)).add(tgt);
  ctl.target.copy(tgt);
  ctl.minDistance = r * 0.105;
  ctl.maxDistance = Math.max(dist * 2, r * 13);
  cam.near = Math.max(0.001, r * 0.009);
  cam.far = Math.max(35, dist * 18);
  cam.updateProjectionMatrix();
  ctl.update();
}
