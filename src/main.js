// Просмотрщик: That Open Components + Fragments на three.js. Модель готовит convert.mjs, свойства лежат в data.json.
import * as THREE from "three"; import * as OBC from "@thatopen/components"; import { LodMode } from "@thatopen/fragments";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js"; import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js"; import { LineMaterial } from "three/addons/lines/LineMaterial.js";
const $ = (i) => document.getElementById(i), el = (t, a = {}, ...c) => { const e = Object.assign(document.createElement(t), a); e.append(...c); return e; };
const BUILD_ALL = ["Стены", "Стены под снос", "Пол", "Потолок", "Двери", "Поддон душа"], NOTE = "Проектный вариант. Толщина стен, высота дверей, корпус щита и место тёплого пола показаны условно. Места распаек утверждает электротехник.";
const ico = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, X = ico("M6 6l12 12M18 6 6 18");
// цвета сцены: тёплый светлый макет, цветом выделены только кабели и точки
const SCENE = "#f5f1ea", INK = "#34424b", HALO = "#fffdf9", SELECT = "#d6336c", TONE = { Стены: "#fbf7f0", Пол: "#ead9bd", Потолок: "#f4efe6", Двери: "#d3ae84", "Поддон душа": "#cfe4ea", Щит: "#8d9aa1" }, calm = matchMedia("(prefers-reduced-motion: reduce)");
const WET = ["Баня", "Туалет"], OUT = ["Верхний балкон", "Нижний балкон"], FLOOR = (n) => (WET.includes(n) ? "#d5e4e6" : OUT.includes(n) ? "#e3e0d8" : TONE.Пол);
async function start() {
  const get = async (u) => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw Error(u + ": " + r.status); return r; };
  const [data, frag] = await Promise.all([get("data.json").then((r) => r.json()), get("model.frag").then((r) => r.arrayBuffer())]);
  const C = new OBC.Components(), W = C.get(OBC.Worlds).create();
  W.scene = new OBC.SimpleScene(C); W.renderer = new OBC.SimpleRenderer(C, $("view")); W.camera = new OBC.OrthoPerspectiveCamera(C);
  C.init(); W.scene.setup(); for (const [, l] of W.scene.ambientLights ?? []) l.intensity = 2.1; W.scene.three.background = new THREE.Color(SCENE);
  const R = W.renderer.three, cc = W.camera.controls; R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.localClippingEnabled = true;
  cc.minDistance = 0.4; cc.maxDistance = 60; cc.dollyToCursor = true; cc.maxPolarAngle = Math.PI * 0.95;
  const F = C.get(OBC.FragmentsManager); F.init("worker.mjs");
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), side4 = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => new THREE.Plane(new THREE.Vector3(x, 0, z), 1e4)), planes = [plane, ...side4];
  const M = await F.core.load(frag, { modelId: "m", camera: W.camera.three });
  R.clippingPlanes = planes; M.getClippingPlanesEvent = () => planes; W.scene.three.add(M.object); await M.setLodMode(LodMode.ALL_VISIBLE ?? 1);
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
  // линия и объёмный кабель лежат в одном месте и спорят за глубину: это и мигало. Линия сдвинута на 4 см к глазу и глубину не пишет, выделенная рисуется поверх всего
  const NEAR = "vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );", lift = (s) => { if (!s.vertexShader.includes(NEAR)) throw new Error("LineMaterial изменился"); s.vertexShader = s.vertexShader.replace(NEAR, NEAR + " if ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ) { start.xyz *= 1.0 - min( 0.04 / length( start.xyz ), 0.5 ); end.xyz *= 1.0 - min( 0.04 / length( end.xyz ), 0.5 ); } else { start.z += 0.04; end.z += 0.04; }"); };
  const one = (geo, color, w, o, top = false) => { const m = new LineMaterial({ color, linewidth: w, clipping: true, transparent: true, depthWrite: false, depthTest: !top }); m.onBeforeCompile = lift; const s = new LineSegments2(geo, m); s.renderOrder = o; return s; };
  const line = (ls, color, w, o = 2, halo = true) => { const geo = new LineSegmentsGeometry().setPositions(pts(ls)), s = one(geo, color, w, o, halo); if (halo) s.add(one(geo, HALO, w + 3, o - 1, true)); W.scene.three.add(s); return s; };
  // магистраль толстая, ответвления к точкам тонкие, цвет один на всю группу
  const TW = 5.5, BW = 2.2;
  for (const l of EL) { const q = data.ln[l], a = q.v.length ? line(q.v, data.colors[l], BW, 2, false) : null, b = q.m.length ? line(q.m, data.colors[l], TW, 3, false) : null; axis[l] = { see(m, v = m) { if (b) b.visible = m; if (a) a.visible = v; }, op(m, v = m) { if (b) b.material.opacity = m; if (a) a.material.opacity = v; } }; }
  const CAB = {}; for (const l of EL) CAB[l] = [L[l].filter((i) => item.get(i).a), L[l].filter((i) => !item.get(i).a)];
  // рёбра стен тонкой линией, как на чертеже
  const tone = (d) => (d.l === "Пол" ? FLOOR(d.n.slice(5)) : TONE[d.l]);
  for (const l in TONE) if (l !== "Щит" && L[l]) for (const c of new Set(L[l].map((i) => tone(item.get(i))))) await M.setColor(L[l].filter((i) => tone(item.get(i)) === c), new THREE.Color(c));
  const E = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]], edges = one(new LineSegmentsGeometry().setPositions((await M.getBoxes(L["Стены"])).flatMap(({ min: a, max: b }) => { const c = [...Array(8)].map((_, i) => [i & 1 ? b.x : a.x, i & 2 ? b.y : a.y, i & 4 ? b.z : a.z]); return E.flatMap(([i, j]) => [...c[i], ...c[j]]); })), "#b9ad9c", 1.2, 0); W.scene.three.add(edges);
  // подписи: обычные кнопки поверх модели, место пересчитывается при каждом движении камеры
  const V = (p) => new THREE.Vector3(p[0] + O.x, p[2] + O.y, O.z - p[1]), pins = [], lab = $("lab");
  lab.innerHTML = '<svg width="100%" height="100%" style="position:absolute;inset:0"><path fill="none" stroke="#7b878d" stroke-width="1.2"/></svg>'; const lead = lab.querySelector("path");
  const pin = (e, p, prio, vis, r) => { lab.append(e); pins.push({ e, p, prio, vis, r }); return e; };
  // зона нажатия номера 44 px, при соседних номерах берём ближайший к пальцу
  const near = (v) => +pins.filter((q) => q.prio === 1 && !q.e.hidden).map((q) => { const r = q.e.getBoundingClientRect(); return [Math.hypot(r.x + r.width / 2 - v.clientX, r.y + r.height / 2 - v.clientY), q.e.textContent]; }).sort((a, b) => a[0] - b[0])[0][1];
  for (const [n, x, y] of data.rooms) pin(el("span", { className: "tagl room", textContent: n }), V([x, y, 0.05]), 3, () => tool.rooms && box_ == null && !room);
  const LT = ["Гр.11", "Гр.12"], razm = (k) => (/^Р/.test(k) ? 1 : /^(С|В\d)/.test(k) ? 3 : 2); // шаг разметки точки
  for (const b of data.boxes) { const e = el("button", { className: "pin", textContent: b.n, onclick: (v) => pickBox(v.detail ? near(v) : b.n) }); e.setAttribute("aria-label", "Распайка " + b.n); e.style.setProperty("--c", data.colors[b.g]); pin(e, V(b.p), 1, () => (box_ != null ? box_ === b.n || near_.has(b.n) : step ? (step === 2 && !LT.includes(b.g)) || (step === 3 && LT.includes(b.g)) || step === 9 || step === 10 : tool.boxes && on[b.g] !== false), b.r); }
  for (const [id, q] of Object.entries(data.points)) pin(el("span", { className: "tagl t", textContent: q.k, style: "--c:" + data.colors[q.g] }), V(q.p), 2, () => (box_ != null ? boxPts.has(id) : step ? step === razm(q.k) || (room && ((step >= 6 && step <= 8) || step === 13)) : tool.points && on[q.g] !== false), q.r);
  const lay = el("div"), stp = el("div", { hidden: true }); $("side").append(lay, stp);
  let room = null; const inRoom = (p) => !room || (p.x > room.x0 && p.x < room.x1 && p.z > room.z0 && p.z < room.z1);
  data.holes.forEach((q) => pin(el("span", { className: "tagl hole", textContent: `${q[3]} каб.` }), V(q), 2, () => step === 4 && box_ == null));
  let step = 0; const tool = { rooms: true, boxes: false, points: false }; let near_ = new Set(), box_ = null, boxPts = new Map(), over = [], sel = null, mark = null, dirty = true;
  function place() {
    const r = R.domElement.getBoundingClientRect(), used = [], v = new THREE.Vector3(), cam = W.camera.three; let path = "";
    for (const q of [...pins].sort((a, b) => a.prio - b.prio)) {
      let ok = q.vis() && (q.r ? !room || q.r === room.n : inRoom(q.p)) && q.p.y <= plane.constant + 0.3; if (ok) { v.copy(q.p).project(cam); ok = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; }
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
  let wo = 0.35; const walls = [...(L["Стены"] ?? []), ...(L["Двери"] ?? [])], board = L["Щит"].filter((i) => item.get(i).k === "ElectricDistributionBoard");
  async function show(l, v) { on[l] = v; if (axis[l]) axis[l].see(v); if (L[l]) await M.setVisible(L[l], v && !((l === "Стены" || l === "Двери") && wo === 0)); if (l === "Стены") edges.visible = v && wo > 0; }
  async function setWall(n) { wo = n; $("wo").value = Math.round(n * 100); $("wv").value = n === 0 ? "нет" : Math.round(n * 100) + " %"; if (n >= 1) await M.resetOpacity(walls); else await M.setOpacity(walls, Math.max(n, 0.02)); await M.setOpacity(board, 0.35); if (L["Стены под снос"]) await M.setOpacity(L["Стены под снос"], Math.max(0.1, Math.min(n + 0.1, 1))); await show("Стены", on["Стены"]); await show("Двери", on["Двери"]); edges.visible = on["Стены"] && n > 0; await upd(); }
  async function clear() {
    if (sel != null) { await M.resetHighlight([sel]); const d = item.get(sel); if (TONE[d.l] && d.l !== "Щит") await M.setColor([sel], new THREE.Color(tone(d))); sel = null; if (BUILD.includes(d.l) || d.k === "ElectricDistributionBoard") await setWall(wo); }
    for (const m of [mark, ...over]) if (m) { W.scene.three.remove(m); m.geometry.dispose(); m.material.dispose(); m.children[0]?.material.dispose(); } mark = null; over = [];
    if (box_ != null) { box_ = null; boxPts = new Map(); const back = step; for (const l of EL) { axis[l].op(1); axis[l].see(on[l]); await M.setVisible(L[l] ?? [], on[l]); } if (back) queueMicrotask(() => step === back && setStep(back)); for (const q of pins) { q.e.classList.remove("on"); if (q.tone) q.e.style.setProperty("--c", q.tone); } nums(); }
    $("card").hidden = true; document.body.classList.remove("open"); relabel();
  }
  function card(title, ...body) { const x = el("button", { innerHTML: X, onclick: async () => { await clear(); await upd(); } }); x.setAttribute("aria-label", "Закрыть"); $("card").replaceChildren(el("div", { className: "head" }, el("h2", { textContent: title }), x), ...body); $("card").hidden = false; document.body.classList.add("open"); $("card").scrollTop = 0; if (small()) panel(false); }
  const dot = (c) => el("span", { className: "dot", style: "--c:" + c }), mod = (n, c) => el("span", { className: "mod", textContent: n, style: "--c:" + c }), dl = (p) => el("dl", {}, ...p.flatMap(([a, b]) => [el("dt", { textContent: a }), el("dd", { textContent: b })]));
  async function select(id) {
    if (id == null && room && $("card").hidden) return; await clear(); if (id == null) return upd(); const d = item.get(id), bx = d.n.match(/^Коробка (\d+)$/); if (bx) return pickBox(+bx[1]);
    sel = id; await M.highlight([id], { color: new THREE.Color(SELECT), opacity: 1, transparent: false, renderedFaces: 1 }); if (d.a) mark = line([d.a], SELECT, 6);
    const go = d.l === "Щит" ? [el("a", { className: "tab", href: "shchit.html", textContent: "Открыть щит в 3D", style: "margin-top:12px" })] : []; card(d.n, dl(d.p), ...go); await upd();
  }
  // распайка: откуда пришло питание и куда уходит каждая ветвь
  async function pickBox(n) {
    if (room) await setRoom(null, false); await clear(); box_ = n; const b = data.boxes[n - 1], q = pins.find((p) => p.e.textContent === String(n) && p.prio === 1); q.e.classList.add("on");
    for (const l of EL) { const me = l === b.g; axis[l].see(me); axis[l].op(0.35); const [cab, rest] = CAB[l]; if (cab.length) await M.setVisible(cab, false); if (rest.length) await M.setVisible(rest, me); }
    const tone_ = data.colors[b.g]; over.push(line(b.i, tone_, TW + 1.5, 21)); b.b.forEach((z) => { over.push(line(z.l, tone_, z.k ? TW + 1.5 : BW + 1.3, z.k ? 23 : 25)); if (!z.k) z.t.forEach((t) => boxPts.set(t, 1)); });
    near_ = new Set([b.o, ...b.b.map((z) => z.k)].filter(Number.isInteger));
    const tag = (s, num) => el("span", { className: num ? "pin in" : "tagl t in", textContent: s, style: "--c:" + tone_ }), row = (c, a, s) => el("div", { className: "br" }, c, el("div", {}, a, ...(s ? [el("small", { textContent: s })] : [])));
    const g = G.find((x) => x.id === b.g);
    card("Распайка " + n, el("p", { className: "note", textContent: `${b.r}. ${b.g}, ${g.имя}` }), row(b.o == null ? tag("Щит") : tag(b.o, typeof b.o === "number"), "Питание", b.o == null ? `от щита, автомат ${g.автомат} А` : typeof b.o === "number" ? `от распайки ${b.o}, отдельного кабеля от щита нет` : `от выключателя ${b.o}`), ...b.b.map((z) => z.k ? row(tag(z.k, true), `К распайке ${z.k}, один кабель`, "дальше: " + z.t.map((t) => data.points[t].k).join(", ")) : row(tag(z.t.map((t) => data.points[t].k).join(", ")), z.t.map((t) => data.points[t].n).join("; "))), ...b.ry.map((r) => el("p", { className: "note", textContent: `Рядом распайка ${r}, группа ${data.boxes[r - 1].g.slice(3)}. Это другая линия, жилы с ней не соединять.` })), el("p", { className: "note", textContent: `Кабелей в коробке: ${b.b.length + 1}.` }), el("a", { className: "tab", href: "korobki.html#" + n, textContent: "Что с чем соединить" }));
    const bb = new THREE.Box3().setFromPoints([V(b.p), ...[...boxPts.keys()].map((t) => V(data.points[t].p)), ...[b.o, ...b.b.map((z) => z.k)].filter(Number.isInteger).map((n) => V(data.boxes[n - 1].p)), ...(typeof b.o === "string" ? [V(Object.values(data.points).find((q) => q.k === b.o).p)] : [])]).expandByVector(new THREE.Vector3(0.5, 0.1, 0.5)); fit(new THREE.Vector3(0.15, 1.3, 0.55), true, bb);
    nums(); relabel(); await upd();
  }
  // комната: всё, что за её границами, срезано; в карточке точки, распайки и метры
  const near0 = 0.13;
  async function setRoom(n, move = true) {
    await clear(); const q = data.rm.find((r) => r.n === n); $("room").value = n ?? ""; room = q ? { n, x0: q.b[0] + O.x - near0, x1: q.b[1] + O.x + near0, z0: q.b[2] + O.z - near0, z1: q.b[3] + O.z + near0 } : null;
    side4[0].constant = room ? -room.x0 : 1e4; side4[1].constant = room ? room.x1 : 1e4; side4[2].constant = room ? -room.z0 : 1e4; side4[3].constant = room ? room.z1 : 1e4;
    if (room && !step) tool.points = tool.boxes = true; else if (!room && !step) [, tool.boxes, tool.points] = MODES[mode]; sync();
    if (room && !step) {
      const P = Object.values(data.points).filter((p) => p.r === n), B = data.boxes.filter((b) => b.r === n), of = (a) => P.filter((p) => a.some((k) => p.k.startsWith(k))), H = (p) => Math.round(p.p[2] * 100), nat = (a, b) => a.k.localeCompare(b.k, "ru", { numeric: true });
      const part = (t, l) => (l.length ? [el("h2", { className: "sub", textContent: t }), ...l] : []), line_ = (p) => el("div", { className: "br" }, el("span", { className: "tagl t in", textContent: p.k, style: "--c:" + data.colors[p.g] }), el("div", {}, p.n, el("small", { textContent: `${/^С/.test(p.k) ? "на потолке" : "высота " + H(p) + " см"}, группа ${p.g.slice(3)}` })));
      const mt = Object.entries(q.m).map(([g, m]) => el("div", { className: "br" }, dot(data.colors[g === "УП" ? "Уравнивание потенциалов" : g]), el("div", {}, g === "УП" ? "Уравнивание" : `Группа ${g.slice(3)}`, el("small", { textContent: `${String(m).replace(".", ",")} м` }))));
      card(n, ...part("Точки", [...of(["Р", "П", "Б", "К"]).sort(nat), ...of(["В", "Т"]).sort(nat), ...of(["С"]).sort(nat)].map(line_)), ...part("Распайки", B.length ? [el("div", { className: "set" }, ...B.map((b) => el("button", { textContent: b.n, onclick: () => pickBox(b.n) })))] : []), ...part("Кабель в комнате", mt), el("p", { className: "note", textContent: "Метры по модели, без запаса. Сюда входят и кабели, которые идут через комнату дальше." }));
    }
    if (step) await setStep(step); if (move) room ? fit(new THREE.Vector3(0.12, 1.15, 0.7), true, new THREE.Box3(new THREE.Vector3(room.x0, y0, room.z0), new THREE.Vector3(room.x1, y0 + data.H / 100, room.z1))) : home(true);
    relabel(); await upd();
  }
  $("room").append(el("option", { value: "", textContent: "Вся квартира" }), ...data.rm.map((r) => el("option", { value: r.n, textContent: r.n }))); $("room").onchange = () => setRoom($("room").value || null);
  // очерёдность монтажа: что появилось на каком шаге
  const UP = "Уравнивание потенциалов", at = (d) => (d.l === "Щит" ? (d.k === "ProtectiveDevice" ? 14 : 0) : /^Коробка \d/.test(d.n) ? 9 : d.k === "CableSegment" ? 99 : d.l === UP || d.k === "SpaceHeater" ? 11 : d.k === "Outlet" ? 1 : /^Выключатель/.test(d.n) || d.k === "LightFixture" ? 3 : 2), stage = {}; for (const [i, d] of item) if (!BUILD.includes(d.l)) (stage[at(d)] ??= []).push(i);
  const LIT = { 6: [1, 2, 3], 7: [1, 2, 3], 8: [1, 2, 3], 10: [9], 13: [1, 2, 3], 14: [0, 14], 15: [0, 14], 16: [0, 1, 2, 3, 9, 11, 14] };
  // линии: [магистраль, ответвление] на шаге, 0 не видно
  const LN = { 4: [0.45, 0], 5: [1, 0], 6: [0.3, 0.5], 7: [0.3, 0.7], 8: [0.4, 1], 9: [0.7, 0.7], 10: [0.7, 0.7], 11: [0.2, 0.2], 12: [1, 1], 13: [0.3, 0.3], 14: [0.3, 0.3], 15: [0.2, 0.2], 16: [1, 1] };
  // что из шага есть в выбранной комнате
  const here = (n) => {
    const r = data.rm.find((q) => q.n === room.n), P = Object.values(data.points).filter((p) => p.r === r.n), pk = (f) => P.filter((p) => f(p.k)).map((p) => p.k), B = data.boxes.filter((b) => b.r === r.n), H = data.holes.filter((q) => inRoom(V(q))), li = (a, t) => (a.length ? t + a.join(", ") : "ничего"), nb = (f) => { const l = B.filter(f).map((b) => b.n); return l.length ? ["распайки " + l.join(", ")] : []; };
    if (n === 1) return li(pk((k) => razm(k) === 1), ""); if (n === 2) return li([...pk((k) => razm(k) === 2), ...nb((b) => !LT.includes(b.g)), ...(r.n === "Коридор у входа" ? ["щит"] : []), ...(r.n === "Баня" ? ["коробка уравнивания"] : [])], ""); if (n === 3) return li([...pk((k) => razm(k) === 3), ...nb((b) => LT.includes(b.g))], "");
    if (n === 4) return H.length ? `проходов в её стенах ${H.length}` : "проходов в её стенах нет"; if (n >= 6 && n <= 8) return li(pk(() => true), "точки "); if (n === 9 || n === 10) return li(B.map((b) => b.n), "распайки "); if (n === 13) return li(pk((k) => !k.startsWith("С")), "точки ");
    if (n === 14 || n === 15) return r.n === "Коридор у входа" ? "здесь щит" : "ничего"; if (n === 11) return r.n === "Баня" ? "мат и коробка уравнивания" : r.n === "Туалет" ? "мат" : r.m["УП"] ? `провод уравнивания ${String(r.m["УП"]).replace(".", ",")} м` : "ничего"; return "";
  };
  async function setStep(n) {
    await clear(); step = n; const lit = LIT[n] ?? [n];
    for (const s in stage) { const v = +s <= n && (n > 3 || +s === n || +s === 0); await M.setVisible(stage[s], v); if (v) lit.includes(+s) ? await M.resetOpacity(stage[s]) : await M.setOpacity(stage[s], 0.25); }
    await M.setOpacity(board, 0.45); const [m_, v_] = LN[n] ?? [0, 0]; for (const l of EL) { if (l === UP) { axis[l].see(n >= 11); axis[l].op(n === 11 || n === 16 ? 1 : 0.3); } else { axis[l].see(m_ > 0, v_ > 0); axis[l].op(m_, v_); } }
    const [t, x] = data.steps[n - 1], a = el("button", { innerHTML: ico("M15 5l-7 7 7 7"), disabled: n === 1, onclick: () => setStep(n - 1) }), b = el("button", { innerHTML: ico("M9 5l7 7-7 7"), disabled: n === data.steps.length, onclick: () => setStep(n + 1) }), tk = el("div", { className: "ticks" }, ...data.steps.map((_, i) => el("i", { className: i < n ? "on" : "" }))); tk.style.gridTemplateColumns = `repeat(${data.steps.length},1fr)`;
    a.setAttribute("aria-label", "Предыдущий шаг"); b.setAttribute("aria-label", "Следующий шаг"); const p = el("p", { textContent: x + " " }); const hr = room && here(n); if (hr) p.prepend(el("b", { textContent: `${room.n}: ${hr}. ` }), "По всей квартире: "); if (n === 10) p.append(el("a", { href: "korobki.html", textContent: "Открыть коробки" })); if (n === 14) p.append(el("a", { href: "shchit.html", textContent: "Открыть щит" })); [...stp.querySelectorAll(".st")].forEach((e, i) => e.setAttribute("aria-pressed", i + 1 === n)); $("step").replaceChildren(a, el("div", {}, el("h2", { textContent: `${n} из ${data.steps.length}. ${t}` }), tk), b, p);
    relabel(); await upd();
  }
  async function route() {
    const m = location.hash === "#montazh"; if (m === !!step && ready) return; document.body.classList.toggle("montazh", m); $("tFlat").toggleAttribute("aria-current", !m); $("tMont").toggleAttribute("aria-current", m); panel(false); $("step").hidden = !m; $("ctl").hidden = m; lay.hidden = m; stp.hidden = !m; $("bMenu").lastChild.textContent = m ? "Шаги" : "Слои";
    if (m) { await setRoom(room?.n ?? null, false); await setWall(0.35); await setStep(1); } else { step = 0; for (const s in stage) { await M.setVisible(stage[s], true); await M.resetOpacity(stage[s]); } for (const l of EL) axis[l].op(1); await setMode(mode); }
    dispatchEvent(new Event("resize")); if (ready) room ? await setRoom(room.n) : home(true);
  }
  stp.append(el("h2", { textContent: "Очерёдность монтажа" }), ...data.steps.map(([t], i) => el("button", { className: "st", onclick: () => { if (small()) panel(false); setStep(i + 1); } }, el("b", { textContent: i + 1 }), t)), el("p", { className: "note", textContent: "Порядок шагов 1–10 задан. Дальше вариант, утверждает электротехник. Номера точек в шагах 6–8 и 13 видны, когда выбрана комната. Шаги можно смотреть по одной комнате: выберите её над моделью." }));
  addEventListener("hashchange", route);
  // режимы
  const MODES = { Всё: [0.35, false, false], Кабели: [0, false, true], Распайки: [0.2, true, false] }; let mode = "Всё", ready = false;
  async function setMode(m) { mode = m; [...$("modes").children].forEach((b) => b.setAttribute("aria-pressed", b.textContent === m)); await clear(); [, tool.boxes, tool.points] = MODES[m]; for (const l of EL) await show(l, true); await setWall(MODES[m][0]); sync(); if (room) return setRoom(room.n); if (ready) m === "Распайки" ? over_(true) : home(true); relabel(); await upd(); }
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
  lay.append(el("h2", { textContent: "Распайки" }), numBox, el("p", { className: "note", textContent: "Нажмите номер: увидите, откуда питание и куда уходит каждый кабель. Толстая линия: магистраль, тонкая: ответвление к точке." }),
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
  const go = (f) => () => { if (small()) panel(false); f(); };
  views.append(el("button", { textContent: "Общий", onclick: go(() => home(true)) }), el("button", { textContent: "Сверху", onclick: go(() => over_(true)) }));
  $("bMenu").onclick = () => panel(!$("side").classList.contains("open"));
  $("zin").onclick = () => cc.dolly(cc.distance * 0.3, !calm.matches); $("zout").onclick = () => cc.dolly(-cc.distance * 0.4, !calm.matches);
  addEventListener("keydown", (e) => { if (e.key === "Escape") { select(null); panel(false); } });
  // нажатие: сначала электрика рядом с пальцем, потом остальное
  const RING = [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [10, 0], [-10, 0], [0, 10], [0, -10], [8, 8], [-8, 8], [8, -8], [-8, -8]];
  async function pick(x, y) {
    let first = null; const dom = R.domElement;
    for (const [a, b] of RING) {
      const r = ((await M.raycastAll({ camera: W.camera.three, mouse: new THREE.Vector2(x + a, y + b), dom })) ?? []).filter((q) => item.has(q.localId) && (step ? BUILD.includes(item.get(q.localId).l) || at(item.get(q.localId)) <= step : on[item.get(q.localId).l]) && inRoom(q.point) && q.point.y <= plane.constant + 1e-3).sort((p, q) => p.distance - q.distance);
      if (!r.length) continue; first ??= r[0].localId;
      const e = r.find((q) => { const d = item.get(q.localId); return !BUILD.includes(d.l) && d.k !== "ElectricDistributionBoard"; }); if (e && (wo < 1 || e === r[0])) return e.localId;
    }
    return first;
  }
  let dn = null; const cv = R.domElement;
  cv.addEventListener("pointerdown", (e) => { dn = dn && e.pointerType === "touch" && !e.isPrimary ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; });
  cv.addEventListener("pointerup", async (e) => { if (!dn || Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 8 || performance.now() - dn.t > 600) return void (dn = null); dn = null; await select(await pick(e.clientX, e.clientY)); });
  if (L["Потолок"]) await M.setVisible(L["Потолок"], false); await home(false); cut(); await setMode("Всё"); await route(); ready = true; const hk = location.hash.match(/^#k(\d+)$/); if (hk && data.boxes[hk[1] - 1]) await pickBox(+hk[1]); $("msg").hidden = true;
  window.viewer = { M, W, L, item, data, on, pick, select, pickBox, setMode, setRoom, setStep, show, plane, upd, y0, get box() { return box_; }, get step() { return step; } };
}
start().catch((e) => { console.error(e); $("msg").hidden = false; $("msg").textContent = "Модель не открылась. Обновите страницу. " + e.message; });
