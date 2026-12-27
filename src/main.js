// Просмотрщик: That Open Components + Fragments на three.js. Модель готовит convert.mjs, свойства лежат в data.json.
import * as THREE from "three"; import * as OBC from "@thatopen/components"; import { LodMode } from "@thatopen/fragments";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js"; import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js"; import { LineMaterial } from "three/addons/lines/LineMaterial.js";
const $ = (i) => document.getElementById(i), el = (t, a = {}, ...c) => { const e = Object.assign(document.createElement(t), a); e.append(...c); return e; };
const BUILD = ["Стены", "Стены под снос", "Пол", "Потолок", "Двери", "Поддон душа"], NOTE = "Проектный вариант. Толщина стен, высота дверей, корпус щита, места распаечных коробок и тёплого пола показаны условно. Утверждает электротехник.";
async function start() {
  const get = async (u) => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw Error(u + ": " + r.status); return r; };
  const [data, frag] = await Promise.all([get("data.json").then((r) => r.json()), get("model.frag").then((r) => r.arrayBuffer())]);
  const C = new OBC.Components(), W = C.get(OBC.Worlds).create();
  W.scene = new OBC.SimpleScene(C); W.renderer = new OBC.SimpleRenderer(C, $("view")); W.camera = new OBC.OrthoPerspectiveCamera(C);
  C.init(); W.scene.setup(); W.scene.three.background = new THREE.Color("#1b2329");
  const R = W.renderer.three, cc = W.camera.controls; R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.localClippingEnabled = true;
  cc.minDistance = 0.4; cc.maxDistance = 60; cc.dollyToCursor = true; cc.maxPolarAngle = Math.PI * 0.95;
  const F = C.get(OBC.FragmentsManager); F.init("worker.mjs");
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const M = await F.core.load(frag, { modelId: "m", camera: W.camera.three });
  M.getClippingPlanesEvent = () => [plane]; W.scene.three.add(M.object); await M.setLodMode(LodMode.ALL_VISIBLE ?? 1);
  const upd = () => F.core.update(true); cc.addEventListener("rest", upd); cc.addEventListener("control", () => F.core.update());
  W.camera.projection.onChanged.add(() => { M.useCamera(W.camera.three); upd(); });
  // номера элементов по слоям
  const guids = Object.keys(data.items), ids = await M.getLocalIdsByGuids(guids), L = {}, item = new Map();
  guids.forEach((g, i) => { if (ids[i] == null) return; const d = data.items[g]; item.set(ids[i], d); (L[d.l] ??= []).push(ids[i]); });
  const box = await M.getMergedBox([...L["Стены"], ...L["Пол"]]), floorIds = L["Пол"], fb = await M.getMergedBox(floorIds), y0 = fb.max.y, on = {};
  const G = data.groups, EL = [...G.map((g) => g.id), "Уравнивание потенциалов"], all = [...EL, "Щит", ...BUILD]; all.forEach((l) => (on[l] = l !== "Потолок"));
  // сдвиг начала координат: центр пола каждой комнаты известен из модели и из data.json
  const fl = L["Пол"].map((i) => [i, item.get(i).n.slice(5)]), r0 = data.rooms[0], b0 = (await M.getMergedBox([fl.find((q) => q[1] === r0[0])[0]])).getCenter(new THREE.Vector3()), O = new THREE.Vector3(b0.x - r0[1], y0, b0.z + r0[2]);
  // оси кабелей линиями постоянной толщины, чтобы трассы читались издали
  const axis = {}, pts = (ls) => ls.flatMap(([x, y, z, u, v, w]) => [x + O.x, z + O.y, y + O.z, u + O.x, w + O.y, v + O.z]);
  const line = (ls, color, w) => { const m = new LineMaterial({ color, linewidth: w, clipping: true, clippingPlanes: [plane] }); const s = new LineSegments2(new LineSegmentsGeometry().setPositions(pts(ls)), m); W.scene.three.add(s); return s; };
  for (const l of EL) axis[l] = line((L[l] ?? []).map((i) => item.get(i).a).filter(Boolean), data.colors[l], 2);
  // подписи комнат
  const labels = data.rooms.map(([n, x, y]) => {
    const c = el("canvas", { width: 512, height: 96 }), q = c.getContext("2d"); q.font = "600 52px -apple-system,Segoe UI,Roboto,sans-serif"; q.textAlign = "center"; q.textBaseline = "middle"; q.lineWidth = 10; q.strokeStyle = "#1b2329"; q.strokeText(n, 256, 48); q.fillStyle = "#eef2f3"; q.fillText(n, 256, 48);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.scale.set(2.4, 0.45, 1); s.position.set(x + O.x, y0 + 0.05, O.z - y); s.renderOrder = 9; W.scene.three.add(s); return s;
  });
  let wall = 0, sel = null, mark = null; const WALL = ["сквозь", "плотно", "нет"], walls = () => [...(L["Стены"] ?? []), ...(L["Двери"] ?? [])];
  async function show(l, v) { on[l] = v; if (axis[l]) axis[l].visible = v; await M.setVisible(L[l] ?? [], v && !(l === "Стены" && wall === 2)); }
  async function setWall(n) { wall = n; $("bWalls").textContent = "Стены: " + WALL[n]; if (n === 1) await M.resetOpacity(walls()); else await M.setOpacity(walls(), 0.22); await M.setOpacity(L["Щит"].filter((i) => item.get(i).k === "ElectricDistributionBoard"), 0.35); await M.setOpacity(L["Стены под снос"], 0.3); await show("Стены", on["Стены"]); await upd(); }
  async function select(id) {
    if (sel != null) { await M.resetHighlight([sel]); const d = item.get(sel); sel = null; if (BUILD.includes(d.l) || d.k === "ElectricDistributionBoard") await setWall(wall); }
    if (mark) { W.scene.three.remove(mark); mark.geometry.dispose(); mark = null; }
    if (id == null) { $("card").hidden = true; return upd(); }
    sel = id; const d = item.get(id); await M.highlight([id], { color: new THREE.Color("#ff2bd6"), opacity: 1, transparent: false, renderedFaces: 1 }); if (d.a) mark = line([d.a], "#ff2bd6", 6);
    const x = el("button", { textContent: "✕", onclick: () => select(null) }); x.setAttribute("aria-label", "Закрыть");
    $("card").replaceChildren(el("div", { className: "head" }, el("h2", { textContent: d.n }), x), el("dl", {}, ...d.p.flatMap(([a, b]) => [el("dt", { textContent: a }), el("dd", { textContent: b })])));
    $("card").hidden = false; if (innerWidth < 700) panel(false); await upd();
  }
  // список слоёв
  const boxes = {}, sync = () => all.forEach((l) => (boxes[l].checked = on[l]));
  async function many(ls, f) { for (const l of ls) await show(l, f(l)); sync(); await upd(); }
  function row(l, sub, solo) {
    const i = (boxes[l] = el("input", { type: "checkbox", checked: on[l], onchange: async () => { await show(l, i.checked); await upd(); } })), dot = el("span", { className: "dot" }); dot.style.background = data.colors[l];
    const t = el("span", {}, sub ? `${l} ${sub.имя}` : l); if (sub) t.append(el("small", { textContent: `${sub.кабель} мм², автомат ${sub.автомат} А` }));
    const r = el("div", { className: "row" }, el("label", {}, i, dot, t)); if (solo) r.append(el("button", { textContent: "Только она", onclick: () => many(EL, (x) => x === l) })); return r;
  }
  $("layers").append(el("h1", { textContent: "Электрика по группам" }), el("div", { className: "two" }, el("button", { textContent: "Все группы", onclick: () => many(EL, () => true) }), el("button", { textContent: "Скрыть группы", onclick: () => many(EL, () => false) })),
    ...G.map((g) => row(g.id, g, true)), row("Уравнивание потенциалов"), row("Щит"), el("h1", { textContent: "Квартира", style: "margin-top:18px;padding-bottom:8px" }), ...BUILD.map((l) => row(l)), el("p", { className: "note", textContent: NOTE }));
  const panel = (v) => { $("layers").hidden = !v; $("bLayers").setAttribute("aria-expanded", v); if (v && innerWidth < 700) $("card").hidden = true; };
  // срез по высоте
  const h = $("h"), cut = () => { const v = +h.value; $("hv").value = v >= +h.max ? "нет" : v + " см"; plane.constant = v >= +h.max ? 1e4 : y0 + v / 100 + 1e-4; F.core.update(true); };
  h.max = Math.ceil(data.H) + 1; h.value = h.max; h.oninput = cut;
  // виды
  const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const fit = (dir, a) => {
    const c = W.camera.three, t = Math.tan((c.fov * Math.PI) / 360), f = dir.normalize().clone().negate(), r = f.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), u = r.clone().cross(f), kx = t * (innerWidth / innerHeight) * 0.93, ky = t * (1 - 150 / innerHeight); let d = 0;
    for (let i = 0; i < 8; i++) { const v = new THREE.Vector3(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).multiply(size).multiplyScalar(0.5); d = Math.max(d, Math.abs(v.dot(r)) / kx - v.dot(f), Math.abs(v.dot(u)) / ky - v.dot(f)); }
    const p = mid.clone().addScaledVector(dir, d); return cc.setLookAt(p.x, p.y, p.z, mid.x, mid.y, mid.z, a);
  };
  const home = (a) => fit(new THREE.Vector3(0.3, 1.1, 0.75), a);
  $("bHome").onclick = () => home(true); $("bTop").onclick = () => fit(new THREE.Vector3(0, 1, 0.001), true);
  $("bWalls").onclick = () => setWall((wall + 1) % 3); $("bLayers").onclick = () => panel($("layers").hidden);
  $("zin").onclick = () => cc.dolly(cc.distance * 0.3, true); $("zout").onclick = () => cc.dolly(-cc.distance * 0.4, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape") { select(null); panel(false); } });
  // нажатие: сначала электрика рядом с пальцем, потом остальное
  const RING = [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [10, 0], [-10, 0], [0, 10], [0, -10], [8, 8], [-8, 8], [8, -8], [-8, -8]];
  async function pick(x, y) {
    let first = null; const dom = R.domElement;
    for (const [a, b] of RING) {
      const r = ((await M.raycastAll({ camera: W.camera.three, mouse: new THREE.Vector2(x + a, y + b), dom })) ?? []).filter((q) => item.has(q.localId) && on[item.get(q.localId).l] && q.point.y <= plane.constant + 1e-3).sort((p, q) => p.distance - q.distance);
      if (!r.length) continue; first ??= r[0].localId;
      const e = r.find((q) => { const d = item.get(q.localId); return !BUILD.includes(d.l) && d.k !== "ElectricDistributionBoard"; }); if (e && (wall !== 1 || e === r[0])) return e.localId;
    }
    return first;
  }
  let dn = null; const cv = R.domElement;
  cv.addEventListener("pointerdown", (e) => { dn = dn && e.pointerType === "touch" && !e.isPrimary ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; });
  cv.addEventListener("pointerup", async (e) => { if (!dn || Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 8 || performance.now() - dn.t > 600) return void (dn = null); dn = null; await select(await pick(e.clientX, e.clientY)); });
  await M.setVisible(L["Потолок"], false); await home(false); cut(); await setWall(0); $("msg").hidden = true;
  window.viewer = { M, W, L, item, data, on, pick, select, show, plane, upd, y0, get wall() { return wall; } };
}
start().catch((e) => { console.error(e); $("msg").hidden = false; $("msg").textContent = "Модель не открылась. Обновите страницу. " + e.message; });
