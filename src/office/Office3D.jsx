// =====================================================================
// المكتب ثلاثي الأبعاد: بناية بطوابق، كل قسم بطابقه، وكل موظف على مكتبه قدّام شاشته.
// بتمشي بالعصا (تحت) وبتلف بالسحب، وبتطلع بالمصعد بين الطوابق.
// كبسة على موظف = بيفتح "مخه": صحته، شو اشتغل، شو بيتذكّر، وشو تعلّم.
// كل الأشكال مبنية بالكود (بدون صور أو نماذج من برّا) — خفيف ويشتغل على التلفون.
// =====================================================================
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { STAFF } from './strings.js';

// الطوابق: كل طابق إله أقسامه (الأقسام الكبيرة لحالها)
export const FLOORS = [
  { depts: ['management'], lobby: true },
  { depts: ['products', 'quality', 'content'] },
  { depts: ['money', 'growth', 'marketing'] },
  { depts: ['customers', 'ops', 'shopOrders'] },
  { depts: ['pricing'] },
  { depts: ['support'] },
  { depts: ['psychology', 'squad'] }
];

const STATUS_COLOR = { working: '#38BDF8', done: '#22C55E', warning: '#F59E0B', error: '#EF4444', idle: '#64748B', waiting: '#64748B' };
const COLS = 6;          // مكاتب بكل صف
const DX = 2.3;          // المسافة بين المكاتب
const DZ = 2.8;          // المسافة بين الصفوف
const ROOM_W = COLS * DX + 6;

// نص على لوحة (للافتات الأقسام والمصعد)
function textTexture(text, { w = 1024, h = 160, bg = '#0F172A', fg = '#FBBF24', size = 76 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = `bold ${size}px Cairo, Heebo, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.direction = 'rtl';
  g.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
// مدينة بالليل ورا الشبابيك
function cityTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 256); sky.addColorStop(0, '#0B1026'); sky.addColorStop(1, '#2B2F5A');
  g.fillStyle = sky; g.fillRect(0, 0, 1024, 256);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = 0; x < 1024;) {
    const bw = 40 + rnd() * 70; const bh = 80 + rnd() * 160;
    g.fillStyle = '#111827'; g.fillRect(x, 256 - bh, bw, bh);
    for (let wy = 256 - bh + 8; wy < 248; wy += 12) for (let wx = x + 6; wx < x + bw - 6; wx += 10) if (rnd() > 0.45) { g.fillStyle = rnd() > 0.5 ? '#FDE68A' : '#FCD34D'; g.fillRect(wx, wy, 5, 6); }
    x += bw + 4;
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// أماكن المكاتب لطابق معيّن
function layoutFloor(floor) {
  const seats = []; const signs = [];
  let z = -6;
  for (const dept of floor.depts) {
    const members = STAFF.filter((m) => m.dept === dept);
    if (!members.length) continue;
    signs.push({ dept, z: z + 1.2 });
    z -= 1.5;
    members.forEach((m, i) => {
      const col = i % COLS; const row = Math.floor(i / COLS);
      // الصفوف متقابلة: صف بيطلّع لقدّام وصف لورا (فبتشوف وجوه نص الموظفين)
      seats.push({ m, x: (col - (COLS - 1) / 2) * DX, z: z - row * DZ, dir: row % 2 ? -1 : 1 });
    });
    z -= Math.ceil(members.length / COLS) * DZ + 2.5;
  }
  return { seats, signs, depth: -z + 4 };
}

export default function Office3D({ t, status, brains, lang }) {
  const mount = useRef(null);
  const labelsRef = useRef(null);
  const stick = useRef({ x: 0, y: 0 });
  const [floorIdx, setFloorIdx] = useState(0);
  const [picked, setPicked] = useState(null);
  const [labels, setLabels] = useState([]);
  const byId = useMemo(() => Object.fromEntries((status?.employees || []).map((e) => [e.id, e])), [status]);
  const floor = FLOORS[floorIdx];

  useEffect(() => {
    const el = mount.current;
    if (!el) return undefined;
    const W = el.clientWidth; const H = el.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.setSize(W, H);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#E5E7EB');
    scene.fog = new THREE.Fog('#E5E7EB', 18, 60);
    const camera = new THREE.PerspectiveCamera(68, W / H, 0.1, 120);
    scene.add(new THREE.HemisphereLight('#FFFFFF', '#94A3B8', 1.6));
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.1); sun.position.set(6, 12, 4); scene.add(sun);

    const { seats, signs, depth } = layoutFloor(floor);
    const D = Math.max(depth, 16);
    const disposables = [];
    const mat = (o) => { const m = new THREE.MeshStandardMaterial(o); disposables.push(m); return m; };
    const geo = (g) => { disposables.push(g); return g; };
    const box = (w, h, d, material, x, y, z) => { const m = new THREE.Mesh(geo(new THREE.BoxGeometry(w, h, d)), material); m.position.set(x, y, z); scene.add(m); return m; };

    // أرضية بلاط فاتح، سقف بأضواء، وحيطان
    const floorMesh = new THREE.Mesh(geo(new THREE.PlaneGeometry(ROOM_W, D + 6)), mat({ color: '#D4D4D8', roughness: 0.35, metalness: 0.05 }));
    floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.set(0, 0, -D / 2 + 3); scene.add(floorMesh);
    const ceil = new THREE.Mesh(geo(new THREE.PlaneGeometry(ROOM_W, D + 6)), mat({ color: '#D6D3CE', roughness: 1 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 3.4, -D / 2 + 3); scene.add(ceil);
    const lightMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' }); disposables.push(lightMat);
    const lights = new THREE.InstancedMesh(geo(new THREE.BoxGeometry(1.4, 0.03, 0.5)), lightMat, 400);
    let li = 0; const tmp = new THREE.Object3D();
    for (let z = 2; z > -D; z -= 4) for (let x = -ROOM_W / 2 + 3; x < ROOM_W / 2 - 2; x += 4.5) { tmp.position.set(x, 3.38, z); tmp.updateMatrix(); lights.setMatrixAt(li++, tmp.matrix); }
    lights.count = li; scene.add(lights);
    const wall = mat({ color: '#F1F1EF', roughness: 0.9 });
    box(0.2, 3.4, D + 6, wall, -ROOM_W / 2, 1.7, -D / 2 + 3);
    box(ROOM_W, 3.4, 0.2, wall, 0, 1.7, -D);
    // شبابيك المدينة على الحيط اليمين
    const city = cityTexture(); disposables.push(city);
    const win = new THREE.Mesh(geo(new THREE.PlaneGeometry(D + 4, 2.6)), new THREE.MeshBasicMaterial({ map: city }));
    disposables.push(win.material);
    win.rotation.y = -Math.PI / 2; win.position.set(ROOM_W / 2, 1.7, -D / 2 + 2); scene.add(win);
    // المصعد (ورا الكاميرا وقت الدخول) + رقم الطابق
    const back = mat({ color: '#475569', roughness: 0.6 });
    box(ROOM_W, 3.4, 0.2, wall, 0, 1.7, 6);
    box(2.6, 3.4, 0.25, back, 0, 1.7, 5.85);
    const doorMat = mat({ color: '#CBD5E1', metalness: 0.7, roughness: 0.25 });
    box(0.95, 2.3, 0.1, doorMat, -0.5, 1.15, 5.7); box(0.95, 2.3, 0.1, doorMat, 0.5, 1.15, 5.7);
    const numTex = textTexture(String(floorIdx), { w: 128, h: 96, size: 70 }); disposables.push(numTex);
    const num = new THREE.Mesh(geo(new THREE.PlaneGeometry(0.5, 0.38)), new THREE.MeshBasicMaterial({ map: numTex })); disposables.push(num.material);
    num.position.set(0, 2.75, 5.69); num.rotation.y = Math.PI; scene.add(num);
    if (floor.lobby) {
      // استقبال: كاونتر أبيض ونبتة
      box(3.2, 1.05, 0.8, mat({ color: '#FFFFFF', roughness: 0.4 }), -5, 0.52, 1.5);
      box(3.2, 0.06, 0.82, mat({ color: '#2DD4BF', emissive: '#14B8A6', emissiveIntensity: 0.6 }), -5, 0.12, 1.5);
      const pot = box(0.6, 0.6, 0.6, mat({ color: '#E5E7EB' }), -7.2, 0.3, 1.5);
      const leaf = new THREE.Mesh(geo(new THREE.SphereGeometry(0.55, 12, 10)), mat({ color: '#4ADE80', roughness: 0.8 }));
      leaf.position.set(pot.position.x, 1.05, pot.position.z); leaf.scale.y = 1.3; scene.add(leaf);
    }
    // لافتات الأقسام
    for (const s of signs) {
      const tex = textTexture(t(`dept.${s.dept}`)); disposables.push(tex);
      const sign = new THREE.Mesh(geo(new THREE.PlaneGeometry(6, 0.95)), new THREE.MeshBasicMaterial({ map: tex })); disposables.push(sign.material);
      sign.position.set(-ROOM_W / 2 + 0.12, 2.6, s.z - 3); sign.rotation.y = Math.PI / 2; scene.add(sign);
      const hang = new THREE.Mesh(geo(new THREE.PlaneGeometry(3.6, 0.58)), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); disposables.push(hang.material);
      hang.position.set(0, 3.08, s.z); scene.add(hang);
    }

    // المكاتب، الشاشات، الكراسي، والموظفين (InstancedMesh = خفيف حتى مع 100 موظف)
    const n = seats.length;
    const desks = new THREE.InstancedMesh(geo(new THREE.BoxGeometry(1.7, 0.06, 0.85)), mat({ color: '#E7D7BF', roughness: 0.55 }), n);
    const legs = new THREE.InstancedMesh(geo(new THREE.BoxGeometry(1.6, 0.72, 0.05)), mat({ color: '#9CA3AF', metalness: 0.4 }), n);
    const monitors = new THREE.InstancedMesh(geo(new THREE.BoxGeometry(0.8, 0.5, 0.04)), mat({ color: '#111827', roughness: 0.4 }), n);
    const screenMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' }); disposables.push(screenMat);
    const screens = new THREE.InstancedMesh(geo(new THREE.PlaneGeometry(0.74, 0.44)), screenMat, n);
    const chairs = new THREE.InstancedMesh(geo(new THREE.BoxGeometry(0.5, 0.42, 0.08)), mat({ color: '#374151', roughness: 0.7 }), n);
    const seatsM = new THREE.InstancedMesh(geo(new THREE.BoxGeometry(0.5, 0.07, 0.5)), mat({ color: '#1F2937', roughness: 0.7 }), n);
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.75 }); disposables.push(bodyMat);
    const bodies = new THREE.InstancedMesh(geo(new THREE.CylinderGeometry(0.2, 0.26, 0.7, 10)), bodyMat, n);
    const headMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.65 }); disposables.push(headMat);
    const heads = new THREE.InstancedMesh(geo(new THREE.SphereGeometry(0.15, 14, 12)), headMat, n);
    const hairMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.9 }); disposables.push(hairMat);
    const hairs = new THREE.InstancedMesh(geo(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 1.8)), hairMat, n);
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' }); disposables.push(beaconMat);
    const beacons = new THREE.InstancedMesh(geo(new THREE.SphereGeometry(0.06, 10, 8)), beaconMat, n);
    const col = new THREE.Color();
    const place = (mesh, i, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => { tmp.position.set(x, y, z); tmp.rotation.set(0, ry, 0); tmp.scale.set(sx, sy, sz); tmp.updateMatrix(); mesh.setMatrixAt(i, tmp.matrix); };
    seats.forEach((s, i) => {
      const e = byId[s.m.id]; const st = e?.status || 'idle';
      const k = s.dir; const ry = k === 1 ? 0 : Math.PI;
      s.hz = s.z + 0.5 * k; // مكان الراس (للأسماء)
      place(desks, i, s.x, 0.75, s.z); place(legs, i, s.x, 0.37, s.z - 0.35 * k);
      place(monitors, i, s.x, 1.05, s.z - 0.3 * k, ry); place(screens, i, s.x, 1.05, s.z - 0.277 * k, ry);
      screens.setColorAt(i, col.set(st === 'error' ? '#FCA5A5' : st === 'warning' ? '#FDE68A' : '#E0F2FE'));
      place(seatsM, i, s.x, 0.46, s.z + 0.55 * k); place(chairs, i, s.x, 0.72, s.z + 0.8 * k, ry);
      place(bodies, i, s.x, 0.82, s.z + 0.5 * k); bodies.setColorAt(i, col.set(s.m.look.shirt));
      place(heads, i, s.x, 1.32, s.z + 0.5 * k); heads.setColorAt(i, col.set(s.m.look.skin));
      place(hairs, i, s.x, 1.35, s.z + 0.52 * k, ry, 1.02, s.m.female ? 1.25 : 0.9, 1.02); hairs.setColorAt(i, col.set(s.m.look.hair));
      place(beacons, i, s.x, 1.64, s.z + 0.5 * k); beacons.setColorAt(i, col.set(STATUS_COLOR[st] || STATUS_COLOR.idle));
    });
    [desks, legs, monitors, screens, chairs, seatsM, bodies, heads, hairs, beacons].forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; scene.add(m); });

    // الكاميرا: بتبلّش قدّام المصعد، وعينك على المكاتب
    const pos = new THREE.Vector3(0, 1.62, 4); let yaw = 0; let pitch = -0.08;
    const clampPos = () => { pos.x = Math.max(-ROOM_W / 2 + 0.6, Math.min(ROOM_W / 2 - 0.6, pos.x)); pos.z = Math.max(-D + 0.6, Math.min(5.3, pos.z)); };
    // السحب = لف النظر، والكبسة = اختيار موظف
    let drag = null;
    const onDown = (ev) => { drag = { x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, t: Date.now() }; };
    const onMove = (ev) => {
      if (!drag) return;
      yaw -= (ev.clientX - drag.x) * 0.005; pitch = Math.max(-0.9, Math.min(0.6, pitch - (ev.clientY - drag.y) * 0.004));
      drag.x = ev.clientX; drag.y = ev.clientY;
    };
    const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
    const onUp = (ev) => {
      if (drag && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 8 && Date.now() - drag.t < 400) {
        const r = renderer.domElement.getBoundingClientRect();
        ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects([heads, bodies, screens], false)[0];
        if (hit && hit.instanceId != null) setPicked(seats[hit.instanceId].m.id);
      }
      drag = null;
    };
    const cv = renderer.domElement;
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);

    let raf = 0; let last = performance.now(); let labelTick = 0;
    const v = new THREE.Vector3();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const sp = 3.2 * dt;
      // قدّام = (-sin, -cos)، يمين = (cos, -sin)؛ العصا لفوق = لقدّام
      const fx = -Math.sin(yaw); const fz = -Math.cos(yaw); const rx = Math.cos(yaw); const rz = -Math.sin(yaw);
      const fwd = -stick.current.y; const side = stick.current.x;
      pos.x += (fx * fwd + rx * side) * sp;
      pos.z += (fz * fwd + rz * side) * sp;
      clampPos();
      camera.position.copy(pos);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      // الموظفين اللي شغّالين هلأ: الضو فوق راسهم بينبض
      const pulse = 1 + Math.sin(now / 250) * 0.35;
      seats.forEach((s, i) => { if ((byId[s.m.id]?.status) === 'working') place(beacons, i, s.x, 1.64 + Math.sin(now / 300 + i) * 0.03, s.hz, 0, pulse, pulse, pulse); });
      beacons.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
      // أسماء أقرب الموظفين (كل 6 فريمات)
      if (++labelTick % 6 === 0) {
        const near = seats.map((s, i) => [i, (s.x - pos.x) ** 2 + (s.hz - pos.z) ** 2]).filter(([, d]) => d < 90).sort((a, b) => a[1] - b[1]).slice(0, 10);
        const out = [];
        for (const [i] of near) {
          const s = seats[i]; v.set(s.x, 1.84, s.hz).project(camera);
          if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1) out.push({ id: s.m.id, x: (v.x + 1) / 2 * 100, y: (1 - v.y) / 2 * 100 });
        }
        setLabels(out);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const onResize = () => { const w = el.clientWidth; const h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointerdown', onDown);
      disposables.forEach((d) => d.dispose?.());
      [lights, desks, legs, monitors, screens, chairs, seatsM, bodies, heads, hairs, beacons].forEach((m) => m.dispose?.());
      renderer.dispose(); el.removeChild(cv);
    };
  }, [floorIdx, byId, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // العصا: سحب جوا الدائرة = مشي
  const knob = useRef(null);
  const stickDown = (ev) => {
    const base = ev.currentTarget.getBoundingClientRect();
    const cx = base.left + base.width / 2; const cy = base.top + base.height / 2; const R = base.width / 2;
    const move = (e) => {
      let dx = e.clientX - cx; let dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      stick.current = { x: dx / R, y: dy / R };
      if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const up = () => { stick.current = { x: 0, y: 0 }; if (knob.current) knob.current.style.transform = ''; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    move(ev); ev.stopPropagation();
  };

  const member = picked && STAFF.find((m) => m.id === picked);
  const e = picked && byId[picked];
  const b = picked && brains?.[picked];
  const logText = (l) => t(`log.${l.key}`, l.params || {});
  const floorLabel = floor.depts.map((d) => t(`dept.${d}`)).join(' · ');

  return (
    <div className="relative -mx-4 overflow-hidden bg-zinc-200" style={{ height: 'calc(100vh - 170px)' }} data-office3d>
      <div ref={mount} className="absolute inset-0" />
      {/* أسماء الموظفين القريبين */}
      <div ref={labelsRef} className="absolute inset-0 pointer-events-none">
        {labels.map((l) => (
          <span key={l.id} onClick={() => setPicked(l.id)} className="pointer-events-auto cursor-pointer absolute -translate-x-1/2 -translate-y-full px-2 py-0.5 rounded-md bg-zinc-900/85 border border-amber-400/70 text-[10px] font-black text-white whitespace-nowrap" style={{ left: `${l.x}%`, top: `${l.y}%` }}>
            {t(`emp.${l.id}.name`)}
          </span>
        ))}
      </div>
      {/* الطابق + المصعد */}
      <div className="absolute top-2 inset-x-2 flex flex-col gap-1.5">
        <div className="rounded-2xl bg-zinc-900/90 text-white px-3 py-2 flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-teal-500 flex items-center justify-center font-black">{floorIdx}</span>
          <span className="flex-1 min-w-0 text-sm font-black truncate">{t('o3d.floor', { n: floorIdx })} — {floor.lobby ? `${t('o3d.lobby')} · ` : ''}{floorLabel}</span>
        </div>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar" dir="ltr">
          {FLOORS.map((f, i) => (
            <button key={i} onClick={() => { setFloorIdx(i); setPicked(null); }} className={`shrink-0 w-9 h-9 rounded-full text-sm font-black border ${i === floorIdx ? 'bg-amber-400 text-zinc-900 border-amber-300' : 'bg-zinc-900/80 text-white border-zinc-600'}`} aria-label={t('o3d.floor', { n: i })}>{i}</button>
          ))}
        </div>
      </div>
      {/* العصا */}
      <div onPointerDown={stickDown} className="absolute bottom-6 end-6 w-28 h-28 rounded-full bg-zinc-900/45 border-2 border-white/60 touch-none" data-joystick>
        <span ref={knob} className="absolute inset-0 m-auto w-12 h-12 rounded-full bg-white shadow-lg" />
      </div>
      <p className="absolute bottom-2 start-3 text-[10px] font-bold text-zinc-600 bg-white/70 rounded px-1.5">{t('o3d.hint')}</p>
      {/* مخ الموظف */}
      {member && (
        <div className="absolute inset-x-2 bottom-2 max-h-[62%] overflow-y-auto rounded-2xl bg-zinc-950/95 border border-zinc-700 p-3 text-white space-y-2" data-brain>
          <div className="flex items-start gap-2">
            <span className="w-10 h-10 rounded-xl shrink-0" style={{ background: member.look.shirt }} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black">{t(`emp.${member.id}.name`)} <span className="text-[11px] text-zinc-400">· {t(`emp.${member.id}.job`)}</span></p>
              <p className="text-[11px] text-zinc-400">{t(`emp.${member.id}.role`)}</p>
            </div>
            <button onClick={() => setPicked(null)} className="text-zinc-400 text-lg leading-none px-1" aria-label="close">×</button>
          </div>
          <p className="text-xs font-black text-amber-300">🧠 {t('o3d.brain')}</p>
          {b ? (
            <>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-zinc-400">{t('o3d.health')}</span>
                <span className="flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden"><span className="block h-full" style={{ width: `${b.health}%`, background: b.health > 80 ? '#22C55E' : b.health > 50 ? '#F59E0B' : '#EF4444' }} /></span>
                <span className="font-black">{b.health}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                {[['runs', b.runs], ['ok', b.ok], ['warn', b.warn], ['err', b.err]].map(([k, val]) => (
                  <span key={k} className="rounded-lg bg-zinc-900 py-1.5"><b className="block text-sm">{val}</b>{t(`o3d.${k}`)}</span>
                ))}
              </div>
              <p className="text-[11px] text-zinc-300">{t(`o3d.trend.${b.trend || 'new'}`)} · {t('o3d.avg', { n: b.avg ?? 0 })}</p>
              <ul className="space-y-1">{(b.lessons || []).map((k) => <li key={k} className="text-[11px] rounded-lg bg-amber-500/10 text-amber-200 px-2 py-1">💡 {t(k)}</li>)}</ul>
              <p className="text-[11px] font-bold text-zinc-400">{t('o3d.memory')}</p>
              <ul className="space-y-1">{(b.memory || []).slice(0, 5).map((l, i) => <li key={i} className="text-[11px] rounded-lg bg-zinc-900 text-zinc-300 px-2 py-1">{logText(l)}</li>)}</ul>
            </>
          ) : (
            <>
              <p className="text-[11px] text-zinc-400">{t('o3d.noBrain')}</p>
              <ul className="space-y-1">{(e?.log || []).slice(-4).map((l, i) => <li key={i} className="text-[11px] rounded-lg bg-zinc-900 text-zinc-300 px-2 py-1">{logText(l)}</li>)}</ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
