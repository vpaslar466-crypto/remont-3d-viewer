// Просмотрщик: That Open Components + Fragments на three.js. Модель готовит convert.mjs, свойства лежат в data.json.
import * as THREE from "three"; import * as OBC from "@thatopen/components"; import { LodMode } from "@thatopen/fragments";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js"; import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js"; import { LineMaterial } from "three/addons/lines/LineMaterial.js";
const $ = (i) => document.getElementById(i), el = (t, a = {}, ...c) => { const e = Object.assign(document.createElement(t), a); e.append(...c); return e; };
const BUILD_ALL = ["Стены", "Стены под снос", "Пол", "Потолок", "Двери", "Поддон душа"], NOTE = "Проектный вариант. Толщина стен, высота дверей, корпус щита и место тёплого пола показаны условно. Места распаек утверждает электротехник.";
const ico = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, X = ico("M6 6l12 12M18 6 6 18");
// цвета сцены: светлый фон, у каждой трассы тёмный контур, чтобы на солнце читался любой цвет группы
const SCENE = "#e3e8e9", INK = "#14212b", SELECT = "#c4007a", TONE = { Стены: "#93a6ae", Пол: "#c2cbcd", Потолок: "#9fb0b7", Двери: "#a08a6c", Щит: "#5b6670" }, calm = matchMedia("(prefers-reduced-motion: reduce)");
async function start() {
  const get = async (u) => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw Error(u + ": " + r.status); return r; };
  const [data, frag] = await Promise.all([get("data.json").then((r) => r.json()), get("model.frag").then((r) => r.arrayBuffer())]);
  const C = new OBC.Components(), W = C.get(OBC.Worlds).create();
  W.scene = new OBC.SimpleScene(C); W.renderer = new OBC.SimpleRenderer(C, $("view")); W.camera = new OBC.OrthoPerspectiveCamera(C);
  C.init(); W.scene.setup(); W.scene.three.background = new THREE.Color(SCENE);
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
  const BUILD = BUILD_ALL.filter((l) => L[l]?.length); // пустой слой в список не попадает
  const G = data.groups, EL = [...G.map((g) => g.id), "Уравнивание потенциалов"].filter((l) => L[l]?.length), all = [...EL, "Щит", ...BUILD]; all.forEach((l) => (on[l] = l !== "Потолок"));
  // сдвиг начала координат: центр пола каждой комнаты известен из модели и из data.json
  const fl = L["Пол"].map((i) => [i, item.get(i).n.slice(5)]), r0 = data.rooms[0], b0 = (await M.getMergedBox([fl.find((q) => q[1] === r0[0])[0]])).getCenter(new THREE.Vector3()), O = new THREE.Vector3(b0.x - r0[1], y0, b0.z + r0[2]);
  // оси кабелей линиями постоянной толщины, чтобы трассы читались издали
  const axis = {}, pts = (ls) => ls.flatMap(([x, y, z, u, v, w]) => [x + O.x, z + O.y, y + O.z, u + O.x, w + O.y, v + O.z]);
  const one = (geo, color, w, o) => { const s = new LineSegments2(geo, new LineMaterial({ color, linewidth: w, clipping: true, clippingPlanes: [plane] })); s.renderOrder = o; return s; };
  const line = (ls, color, w, o = 2) => { const geo = new LineSegmentsGeometry().setPositions(pts(ls)), s = one(geo, color, w, o); s.add(one(geo, INK, w + 1.7, o - 1)); W.scene.three.add(s); return s; };
  for (const l of EL) axis[l] = line((L[l] ?? []).map((i) => item.get(i).a).filter(Boolean), data.colors[l], 2.5);
  // рёбра стен тонкой линией, как на чертеже
  for (const l in TONE) if (l !== "Щит" && L[l]) await M.setColor(L[l], new THREE.Color(TONE[l]));
  const E = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]], edges = one(new LineSegmentsGeometry().setPositions((await M.getBoxes(L["Стены"])).flatMap(({ min: a, max: b }) => { const c = [...Array(8)].map((_, i) => [i & 1 ? b.x : a.x, i & 2 ? b.y : a.y, i & 4 ? b.z : a.z]); return E.flatMap(([i, j]) => [...c[i], ...c[j]]); })), "#5d727c", 1, 0); W.scene.three.add(edges);
  // подписи: обычные кнопки поверх модели, место пересчитывается при каждом движении камеры
  const V = (p) => new THREE.Vector3(p[0] + O.x, p[2] + O.y, O.z - p[1]), pins = [], lab = $("lab");
  lab.innerHTML = '<svg width="100%" height="100%" style="position:absolute;inset:0"><path fill="none" stroke="#14212b" stroke-width="1.5"/></svg>'; const lead = lab.querySelector("path");
  const pin = (e, p, prio, vis) => { lab.append(e); pins.push({ e, p, prio, vis }); return e; };
  // зона нажатия номера 44 px, при соседних номерах берём ближайший к пальцу
  const near = (v) => +pins.filter((q) => q.prio === 1 && !q.e.hidden).map((q) => { const r = q.e.getBoundingClientRect(); return [Math.hypot(r.x + r.width / 2 - v.clientX, r.y + r.height / 2 - v.clientY), q.e.textContent]; }).sort((a, b) => a[0] - b[0])[0][1];
  for (const [n, x, y] of data.rooms) pin(el("span", { className: "tagl room", textContent: n }), V([x, y, 0.05]), 3, () => tool.rooms && box_ == null);
  for (const b of data.boxes) { const e = el("button", { className: "pin", textContent: b.n, onclick: (v) => pickBox(v.detail ? near(v) : b.n) }); e.setAttribute("aria-label", "Распайка " + b.n); e.style.setProperty("--c", data.colors[b.g]); pin(e, V(b.p), 1, () => (box_ != null ? box_ === b.n : tool.boxes && on[b.g] !== false)); }
  for (const [id, q] of Object.entries(data.points)) pin(el("span", { className: "tagl t", textContent: q.k, style: "--c:" + data.colors[q.g] }), V(q.p), 2, () => (box_ != null ? boxPts.has(id) : tool.points && on[q.g] !== false));
  const tool = { rooms: true, boxes: false, points: false }; let box_ = null, boxPts = new Map(), over = [], sel = null, mark = null, dirty = true;
  function place() {
    const r = R.domElement.getBoundingClientRect(), used = [], v = new THREE.Vector3(), cam = W.camera.three; let path = "";
    for (const q of [...pins].sort((a, b) => a.prio - b.prio)) {
      let ok = q.vis() && q.p.y <= plane.constant + 0.3; if (ok) { v.copy(q.p).project(cam); ok = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; }
      q.e.hidden = !ok; if (!ok) continue;
      const ax = ((v.x + 1) / 2) * r.width, ay = ((1 - v.y) / 2) * r.height;
      const w = q.w ??= q.e.offsetWidth, h = q.hh ??= q.e.offsetHeight; let x = q.prio === 3 ? ax - w / 2 : Math.min(Math.max(ax - w / 2, 2), r.width - w - 2), y = ay - (q.prio === 3 ? h / 2 : h + 4), k = 0; const x0 = x, y0_ = y;
      const hit = () => (q.prio < 3 && (x < 1 || y < 1 || x + w > r.width - 1 || y + h > r.height - 1)) || used.some((u) => x < u[0] + u[2] && u[0] < x + w && y < u[1] + u[3] && u[1] < y + h);
      while (hit() && k < 72) { const rad = 14 + 13 * Math.floor(k / 8), an = (k % 8) * (Math.PI / 4) + 0.3; x = x0 + rad * Math.cos(an) * 1.2; y = y0_ - rad * Math.sin(an); k++; }
      if (q.prio === 3 && (k || x < 2 || x + w > r.width - 2)) { q.e.hidden = true; continue; } used.push([x, y, w, h]); if (q.prio < 3) path += `M${ax.toFixed(1)} ${ay.toFixed(1)}L${(x + w / 2).toFixed(1)} ${(y + h / 2).toFixed(1)}`; q.e.style.transform = `translate(${x}px,${y}px)`;
    }
    lead.setAttribute("d", path);
  }
  const relabel = () => (dirty = true); W.renderer.onAfterUpdate.add(() => { if (dirty) { dirty = false; place(); } }); cc.addEventListener("update", relabel); addEventListener("resize", relabel);
  // видимость и прозрачность
  let wo = 0.2; const walls = [...(L["Стены"] ?? []), ...(L["Двери"] ?? [])], board = L["Щит"].filter((i) => item.get(i).k === "ElectricDistributionBoard");
  async function show(l, v) { on[l] = v; if (axis[l]) axis[l].visible = v; if (L[l]) await M.setVisible(L[l], v && !((l === "Стены" || l === "Двери") && wo === 0)); if (l === "Стены") edges.visible = v && wo > 0; }
  async function setWall(n) { wo = n; $("wo").value = Math.round(n * 100); $("wv").value = n === 0 ? "нет" : Math.round(n * 100) + " %"; if (n >= 1) await M.resetOpacity(walls); else await M.setOpacity(walls, Math.max(n, 0.02)); await M.setOpacity(board, 0.35); if (L["Стены под снос"]) await M.setOpacity(L["Стены под снос"], Math.max(0.1, Math.min(n + 0.1, 1))); await show("Стены", on["Стены"]); await show("Двери", on["Двери"]); edges.visible = on["Стены"] && n > 0; await upd(); }
  async function clear() {
    if (sel != null) { await M.resetHighlight([sel]); const d = item.get(sel); if (TONE[d.l] && d.l !== "Щит") await M.setColor([sel], new THREE.Color(TONE[d.l])); sel = null; if (BUILD.includes(d.l) || d.k === "ElectricDistributionBoard") await setWall(wo); }
    for (const m of [mark, ...over]) if (m) { W.scene.three.remove(m); m.geometry.dispose(); m.material.dispose(); m.children[0].material.dispose(); } mark = null; over = [];
    if (box_ != null) { box_ = null; boxPts = new Map(); for (const l of EL) { if (axis[l]) axis[l].visible = on[l]; await M.setVisible(L[l] ?? [], on[l]); } for (const q of pins) { q.e.classList.remove("on"); if (q.tone) q.e.style.setProperty("--c", q.tone); } nums(); }
    $("card").hidden = true; document.body.classList.remove("open"); relabel();
  }
  function card(title, ...body) { const x = el("button", { innerHTML: X, onclick: async () => { await clear(); await upd(); } }); x.setAttribute("aria-label", "Закрыть"); $("card").replaceChildren(el("div", { className: "head" }, el("h2", { textContent: title }), x), ...body); $("card").hidden = false; document.body.classList.add("open"); $("card").scrollTop = 0; if (small()) panel(false); }
  const dot = (c) => el("span", { className: "dot", style: "--c:" + c }), mod = (n, c) => el("span", { className: "mod", textContent: n, style: "--c:" + c }), dl = (p) => el("dl", {}, ...p.flatMap(([a, b]) => [el("dt", { textContent: a }), el("dd", { textContent: b })]));
  async function select(id) {
    await clear(); if (id == null) return upd(); const d = item.get(id), bx = d.n.match(/^Коробка (\d+)$/); if (bx) return pickBox(+bx[1]);
    sel = id; await M.highlight([id], { color: new THREE.Color(SELECT), opacity: 1, transparent: false, renderedFaces: 1 }); if (d.a) mark = line([d.a], SELECT, 6);
    const go = d.l === "Щит" ? [el("a", { className: "tab", href: "shchit.html", textContent: "Открыть щит в 3D", style: "margin-top:12px" })] : []; card(d.n, dl(d.p), ...go); await upd();
  }
  // распайка: откуда пришло питание и куда уходит каждая ветвь
  const BR = ["#ffc400", "#e0246e", "#00a3d9", "#5fae1a", "#f26a00", "#8250e6"];
  async function pickBox(n) {
    await clear(); box_ = n; const b = data.boxes[n - 1], q = pins.find((p) => p.e.textContent === String(n) && p.prio === 1); q.e.classList.add("on");
    for (const l of EL) { if (axis[l]) axis[l].visible = false; await M.setVisible(L[l] ?? [], l === b.g); }
    over.push(line(b.i, INK, 4, 4)); b.b.forEach((z, i) => { over.push(line(z.l, BR[i], 6, 6 + 2 * i)); z.t.forEach((t) => boxPts.set(t, BR[i])); });
    pins.filter((p) => p.prio === 2).forEach((p) => { const k = Object.keys(data.points).find((t) => data.points[t].k === p.e.textContent); if (boxPts.has(k)) { p.tone ??= p.e.style.getPropertyValue("--c"); p.e.style.setProperty("--c", boxPts.get(k)); } });
    const row = (c, a, s) => el("div", { className: "br" }, dot(c), el("div", {}, a, ...(s ? [el("small", { textContent: s })] : [])));
    const g = G.find((x) => x.id === b.g);
    card("Распайка " + n, el("p", { className: "note", textContent: `${b.r}. ${b.g}, ${g.имя}` }), row(INK, "Питание", b.a === "питание" ? `от щита, автомат ${g.автомат} А` : "от выключателя или распайки у него"), ...b.b.map((z, i) => row(BR[i], z.t.map((t) => data.points[t].k).join(", "), z.t.map((t) => data.points[t].n).join("; "))), el("p", { className: "note", textContent: `Кабелей в коробке: ${b.b.length + 1}.` }));
    const bb = new THREE.Box3().setFromPoints([V(b.p), ...[...boxPts.keys()].map((t) => V(data.points[t].p))]).expandByVector(new THREE.Vector3(0.5, 0.1, 0.5)); fit(new THREE.Vector3(0.15, 1.3, 0.55), true, bb);
    nums(); relabel(); await upd();
  }
  // режимы
  const MODES = { Всё: [0.2, false, false], Кабели: [0, false, true], Распайки: [0.08, true, false] }; let mode = "Всё", ready = false;
  async function setMode(m) { mode = m; [...$("modes").children].forEach((b) => b.setAttribute("aria-pressed", b.textContent === m)); await clear(); [, tool.boxes, tool.points] = MODES[m]; for (const l of EL) await show(l, true); await setWall(MODES[m][0]); sync(); if (ready) m === "Распайки" ? over_(true) : home(true); relabel(); await upd(); }
  $("modes").append(...Object.keys(MODES).map((m) => el("button", { textContent: m, onclick: () => setMode(m) })));
  $("wo").oninput = () => setWall(+$("wo").value / 100);
  // боковая панель
  const boxes = {}, tools = {}, sum = el("span"), numBox = el("div", { className: "nums" }), small = () => matchMedia("(max-width:820px),(max-height:500px)").matches;
  const sync = () => { all.forEach((l) => (boxes[l].checked = on[l])); for (const k in tools) tools[k].setAttribute("aria-pressed", tool[k]); const m = G.filter((g) => on[g.id]).reduce((s, g) => s + g.м, 0); sum.textContent = `Включено ${m} м кабеля`; relabel(); };
  const nums = () => [...numBox.children].forEach((b, i) => b.setAttribute("aria-pressed", box_ === i + 1));
  async function many(ls, f) { await clear(); for (const l of ls) await show(l, f(l)); sync(); await upd(); }
  function row(l, sub, solo) {
    const i = (boxes[l] = el("input", { type: "checkbox", checked: on[l], onchange: async () => { await clear(); await show(l, i.checked); sync(); await upd(); } }));
    const t = el("span", {}, sub ? sub.имя : l); if (sub) t.append(el("small", { textContent: `${sub.кабель} мм², автомат ${sub.автомат} А, ${sub.м} м` }));
    const r = el("div", { className: "row" }, el("label", {}, i, sub ? mod(l.slice(3), data.colors[l]) : dot(TONE[l] ?? data.colors[l]), t)); if (solo) r.append(el("button", { textContent: "Одна", onclick: () => many(EL, (x) => x === l) })); return r;
  }
  const tb = (k, t) => (tools[k] = el("button", { textContent: t, onclick: () => { tool[k] = !tool[k]; sync(); } }));
  numBox.append(...data.boxes.map((b) => el("button", { textContent: b.n, onclick: () => { tool.boxes = true; sync(); pickBox(b.n); } })));
  const views = el("div", { className: "set" });
  $("side").append(el("h2", { textContent: "Распайки" }), numBox, el("p", { className: "note", textContent: "Нажмите номер: увидите, откуда питание и куда уходит каждый кабель." }),
    el("h2", { textContent: "Виды" }), views, el("h2", { textContent: "Подписи" }), el("div", { className: "set" }, tb("boxes", "Распайки"), tb("points", "Точки"), tb("rooms", "Комнаты")),
    el("h2", { textContent: "Группы" }), el("p", { className: "note", style: "margin:0 0 8px" }, sum), el("div", { className: "set", style: "margin-bottom:10px" }, el("button", { textContent: "Включить все", onclick: () => many(EL, () => true) }), el("button", { textContent: "Выключить все", onclick: () => many(EL, () => false) })),
    ...G.filter((g) => L[g.id]).map((g) => row(g.id, g, true)), ...(L["Уравнивание потенциалов"] ? [row("Уравнивание потенциалов")] : []), row("Щит"), el("h2", { textContent: "Квартира" }), ...BUILD.map((l) => row(l)), el("p", { className: "note", textContent: NOTE + " Обозначения точек те же, что на листах комплекта: Р розетка, В выключатель, С светильник, Вт вентилятор, Т терморегулятор, К вывод под кондиционер. Кабель 4×1,5 к двухклавишным и проходным выключателям и уравнивание в метры групп не входят." }));
  const panel = (v) => { $("side").classList.toggle("open", v); $("bMenu").setAttribute("aria-expanded", v); };
  // срез по высоте
  const h = $("h"), cut = () => { const v = +h.value; $("hv").value = v >= +h.max ? "нет" : v + " см"; plane.constant = v >= +h.max ? 1e4 : y0 + v / 100 + 1e-4; relabel(); F.core.update(true); };
  h.max = Math.ceil(data.H) + 1; h.value = h.max; h.oninput = cut;
  // виды
  // камера: вся область b помещается в свободное место между кнопками и карточкой
  const fit = (dir, a, b = box) => {
    const mid = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()), c = W.camera.three, H = R.domElement.clientHeight, w = R.domElement.clientWidth, op = !$("card").hidden, cd = $("card").getBoundingClientRect(), vr = R.domElement.getBoundingClientRect(), low = op && cd.width > vr.width * 0.8;
    if (calm.matches) a = false; const top = 34, bot = low ? Math.max(0, vr.bottom - cd.top) + 16 : 16, lef = op && !low ? cd.right - vr.left + 24 : 16, rig = 16, t = Math.tan((c.fov * Math.PI) / 360), f = dir.normalize().clone().negate(), r = f.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), u = r.clone().cross(f), ky = t * ((H - top - bot) / H) * 0.95, kx = t * ((w - lef - rig) / H) * 0.95; let d = 1.5;
    for (let i = 0; i < 8; i++) { const v = new THREE.Vector3(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).multiply(size).multiplyScalar(0.5); d = Math.max(d, Math.abs(v.dot(r)) / kx - v.dot(f), Math.abs(v.dot(u)) / ky - v.dot(f)); }
    const px = (2 * t * d) / H, m = mid.clone().addScaledVector(u, ((top - bot) / 2) * px).addScaledVector(r, ((rig - lef) / 2) * px), p = m.clone().addScaledVector(dir, d); return cc.setLookAt(p.x, p.y, p.z, m.x, m.y, m.z, a);
  };
  // длинная сторона квартиры ложится вдоль длинной стороны экрана
  const home = (a) => fit(innerWidth < innerHeight ? new THREE.Vector3(0.1, 1.1, 0.5) : new THREE.Vector3(0.75, 1.1, 0.15), a), over_ = (a) => fit(innerHeight > 500 ? new THREE.Vector3(0, 1, 0.001) : new THREE.Vector3(0.001, 1, 0), a);
  const roomView = (n) => async () => { const b = await M.getMergedBox([fl.find((q) => q[1] === n)[0]]); b.max.y = y0 + data.H / 100; fit(new THREE.Vector3(0.12, 1.2, 0.5), true, b); };
  const go = (f) => () => { if (small()) panel(false); f(); };
  views.append(el("button", { textContent: "Общий", onclick: go(() => home(true)) }), el("button", { textContent: "Сверху", onclick: go(() => over_(true)) }), ...["Кухня", "Гостиная", "Коридор у входа", "Коридор у спален", "Баня", "Туалет", "Спальня 1", "Спальня 2"].map((n) => el("button", { textContent: n, onclick: roomView(n) })));
  $("bMenu").onclick = () => panel(!$("side").classList.contains("open"));
  $("zin").onclick = () => cc.dolly(cc.distance * 0.3, !calm.matches); $("zout").onclick = () => cc.dolly(-cc.distance * 0.4, !calm.matches);
  addEventListener("keydown", (e) => { if (e.key === "Escape") { select(null); panel(false); } });
  // нажатие: сначала электрика рядом с пальцем, потом остальное
  const RING = [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [10, 0], [-10, 0], [0, 10], [0, -10], [8, 8], [-8, 8], [8, -8], [-8, -8]];
  async function pick(x, y) {
    let first = null; const dom = R.domElement;
    for (const [a, b] of RING) {
      const r = ((await M.raycastAll({ camera: W.camera.three, mouse: new THREE.Vector2(x + a, y + b), dom })) ?? []).filter((q) => item.has(q.localId) && on[item.get(q.localId).l] && q.point.y <= plane.constant + 1e-3).sort((p, q) => p.distance - q.distance);
      if (!r.length) continue; first ??= r[0].localId;
      const e = r.find((q) => { const d = item.get(q.localId); return !BUILD.includes(d.l) && d.k !== "ElectricDistributionBoard"; }); if (e && (wo < 1 || e === r[0])) return e.localId;
    }
    return first;
  }
  let dn = null; const cv = R.domElement;
  cv.addEventListener("pointerdown", (e) => { dn = dn && e.pointerType === "touch" && !e.isPrimary ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; });
  cv.addEventListener("pointerup", async (e) => { if (!dn || Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 8 || performance.now() - dn.t > 600) return void (dn = null); dn = null; await select(await pick(e.clientX, e.clientY)); });
  if (L["Потолок"]) await M.setVisible(L["Потолок"], false); await home(false); cut(); await setMode("Всё"); ready = true; $("msg").hidden = true;
  window.viewer = { M, W, L, item, data, on, pick, select, pickBox, setMode, show, plane, upd, y0, get box() { return box_; } };
}
start().catch((e) => { console.error(e); $("msg").hidden = false; $("msg").textContent = "Модель не открылась. Обновите страницу. " + e.message; });
