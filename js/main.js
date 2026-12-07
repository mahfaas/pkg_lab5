// Связка интерфейса с алгоритмами отсечения.
import { Viewport } from './core/viewport.js';
import { outcode, codeToString, isConvex, pointInConvexPolygon, distToSegment, fmt } from './core/geometry.js';
import { parseInput, formatInput } from './core/inputData.js';
import { clipAllCohenSutherland } from './algo/cohenSutherland.js';
import { clipAllCyrusBeck } from './algo/cyrusBeck.js';

const $ = (id) => document.getElementById(id);

const COLORS = {
  window: '#4da3ff',
  windowFill: 'rgba(77,163,255,0.10)',
  source: '#c98a4b',
  visible: '#7ee0a3',
  selected: '#ff7ad9',
  label: '#dce4f2',
  vertex: '#4da3ff',
};

// ----------------------------- состояние -----------------------------

const state = {
  segments: [],
  rect: { xmin: 20, ymin: 20, xmax: 80, ymax: 80 },
  polygon: [],
  selected: -1,
  cs: { results: [], ms: 0 },
  cb: { results: [], ms: 0, error: null },
  showSource: true,
  showCodes: true,
  showNormals: false,
};

const DEFAULT_DATA = `12 * число отрезков
30 30 70 60 * целиком внутри
-20 40 10 70 * целиком слева от окна
0 50 60 50 * пересекает левую границу
0 0 100 100 * диагональ через окно
-10 60 30 110 * проходит мимо левого верхнего угла
-20 45 120 45 * горизонтальный насквозь
50 -20 50 120 * вертикальный насквозь
30 80 70 80 * лежит точно на верхней границе
20 20 20 20 * точка ровно в вершине окна
0 0 0 0 * точка снаружи
0 90 40 90 * параллелен границе, снаружи
60 0 120 70 * видимый кусочек у правого нижнего угла
20 20 80 80 * координаты отсекающего прямоугольного окна
5 * отсекающий выпуклый многоугольник
50 92
10.1 63
25.3 16
74.7 16
89.9 63`;

// ----------------------------- вкладки -----------------------------

const views = { cs: $('csView'), cb: $('cbView'), docs: $('docsTab') };
const panels = { cs: $('csPanel'), cb: $('cbPanel') };
let activeTab = 'cs';

for (const btn of document.querySelectorAll('#tabs button')) {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
}

function switchTab(name) {
  activeTab = name;
  for (const btn of document.querySelectorAll('#tabs button')) {
    btn.classList.toggle('active', btn.dataset.tab === name);
  }
  for (const [key, view] of Object.entries(views)) {
    view.hidden = key !== name;
  }
  for (const [key, panel] of Object.entries(panels)) {
    panel.hidden = key !== name;
  }
  if (name === 'cs' || name === 'cb') {
    scenes[name].vp.resize();
    refitIfStale(name);
    redraw();
  }
}

// ----------------------------- сцены -----------------------------

const scenes = {
  cs: { canvas: $('csCanvas'), vp: null, mode: null, last: null, dragged: false },
  cb: { canvas: $('cbCanvas'), vp: null, mode: null, last: null, dragged: false },
};
scenes.cs.vp = new Viewport(scenes.cs.canvas);
scenes.cb.vp = new Viewport(scenes.cb.canvas);

function redraw() {
  if (activeTab === 'cs') drawCS();
  else if (activeTab === 'cb') drawCB();
}

// ----------------------------- отрисовка -----------------------------

function drawSegment(ctx, vp, s, color, width) {
  const a = vp.toScreen(s.x1, s.y1);
  const b = vp.toScreen(s.x2, s.y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawDot(ctx, sx, sy, color, r = 3) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawLabel(ctx, sx, sy, text, color = COLORS.label) {
  ctx.font = '11px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const w = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(13,17,25,0.82)';
  ctx.fillRect(sx - 4, sy - 8, w + 8, 16);
  ctx.fillStyle = color;
  ctx.fillText(text, sx, sy);
}

function drawVisible(ctx, vp, results, labelPoints) {
  for (const r of results) {
    if (!r.visible) continue;
    drawSegment(ctx, vp, r, COLORS.visible, 3);
    if (labelPoints) {
      const a = vp.toScreen(r.x1, r.y1);
      const b = vp.toScreen(r.x2, r.y2);
      drawDot(ctx, a.x, a.y, COLORS.visible, 3.5);
      drawDot(ctx, b.x, b.y, COLORS.visible, 3.5);
      drawLabel(ctx, a.x + 8, a.y - 12, `(${fmt(r.x1)}; ${fmt(r.y1)})`, COLORS.visible);
      drawLabel(ctx, b.x + 8, b.y + 12, `(${fmt(r.x2)}; ${fmt(r.y2)})`, COLORS.visible);
    }
  }
}

function drawSelectedSegment(ctx, vp, s) {
  drawSegment(ctx, vp, s, COLORS.selected, 2);
  const a = vp.toScreen(s.x1, s.y1);
  const b = vp.toScreen(s.x2, s.y2);
  drawDot(ctx, a.x, a.y, COLORS.selected, 4);
  drawDot(ctx, b.x, b.y, COLORS.selected, 4);
  drawLabel(ctx, a.x + 9, a.y - 14, 'P1', COLORS.selected);
  drawLabel(ctx, b.x + 9, b.y + 14, 'P2', COLORS.selected);
}

function drawCS() {
  const { vp } = scenes.cs;
  const ctx = vp.ctx;
  vp.drawGrid();

  const r = state.rect;
  const a = vp.toScreen(r.xmin, r.ymax);
  const b = vp.toScreen(r.xmax, r.ymin);
  ctx.fillStyle = COLORS.windowFill;
  ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.strokeStyle = COLORS.window;
  ctx.lineWidth = 2;
  ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  for (const [cx, cy] of [
    [r.xmin, r.ymax], [r.xmax, r.ymax],
    [r.xmax, r.ymin], [r.xmin, r.ymin],
  ]) {
    const p = vp.toScreen(cx, cy);
    ctx.fillStyle = COLORS.window;
    ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
  }

  if (state.showSource) {
    for (const s of state.segments) drawSegment(ctx, vp, s, COLORS.source, 1.5);
  }
  drawVisible(ctx, vp, state.cs.results, false);

  if (state.selected >= 0 && state.selected < state.segments.length) {
    const s = state.segments[state.selected];
    drawSelectedSegment(ctx, vp, s);
    if (state.showCodes) {
      const p1 = vp.toScreen(s.x1, s.y1);
      const p2 = vp.toScreen(s.x2, s.y2);
      drawLabel(ctx, p1.x + 9, p1.y + 10, `код: ${codeToString(outcode(s.x1, s.y1, r))}`, '#ffd27a');
      drawLabel(ctx, p2.x + 9, p2.y - 16, `код: ${codeToString(outcode(s.x2, s.y2, r))}`, '#ffd27a');
    }
  }
}

function drawCB() {
  const { vp } = scenes.cb;
  const ctx = vp.ctx;
  vp.drawGrid();

  const poly = state.polygon;
  if (poly.length >= 3) {
    ctx.beginPath();
    poly.forEach((p, i) => {
      const sp = vp.toScreen(p.x, p.y);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    });
    ctx.closePath();
    ctx.fillStyle = COLORS.windowFill;
    ctx.fill();
    ctx.strokeStyle = COLORS.window;
    ctx.lineWidth = 2;
    ctx.stroke();

    poly.forEach((p, i) => {
      const sp = vp.toScreen(p.x, p.y);
      drawDot(ctx, sp.x, sp.y, COLORS.vertex, 4.5);
      drawLabel(ctx, sp.x + 7, sp.y - 13, `V${i + 1}`, '#8fa0bd');
    });

    if (state.showNormals) {
      ctx.strokeStyle = '#7ea4d6';
      ctx.lineWidth = 1;
      const s = poly === state.polygon && signedAreaSafe(poly) >= 0 ? 1 : -1;
      for (let i = 0; i < poly.length; i++) {
        const v = poly[i];
        const w = poly[(i + 1) % poly.length];
        let ex = (w.x - v.x) * s;
        let ey = (w.y - v.y) * s;
        const nx = -ey;
        const ny = ex;
        const len = Math.hypot(nx, ny) || 1;
        const mx = (v.x + w.x) / 2;
        const my = (v.y + w.y) / 2;
        const m = vp.toScreen(mx, my);
        const dx = (nx / len) * 18;
        const dy = (-ny / len) * 18;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x + dx, m.y + dy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(m.x + dx, m.y + dy);
        ctx.lineTo(m.x + dx - Math.sign(dx) * 4 - dy * 0.35, m.y + dy + Math.sign(dy) * 4 + dx * 0.35);
        ctx.lineTo(m.x + dx - Math.sign(dx) * 4 + dy * 0.35, m.y + dy + Math.sign(dy) * 4 - dx * 0.35);
        ctx.closePath();
        ctx.fillStyle = '#7ea4d6';
        ctx.fill();
      }
    }
  }

  if (state.showSource) {
    for (const s of state.segments) drawSegment(ctx, vp, s, COLORS.source, 1.5);
  }
  drawVisible(ctx, vp, state.cb.results, false);

  if (state.selected >= 0 && state.selected < state.segments.length) {
    const s = state.segments[state.selected];
    drawSelectedSegment(ctx, vp, s);
    const p1 = vp.toScreen(s.x1, s.y1);
    const p2 = vp.toScreen(s.x2, s.y2);
    drawLabel(ctx, p1.x + 9, p1.y + 10, 'P0 (t=0)', COLORS.selected);
    drawLabel(ctx, p2.x + 9, p2.y - 16, 'P1 (t=1)', COLORS.selected);
  }
}

function signedAreaSafe(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

// ----------------------------- пересчёт и таблицы -----------------------------

function recomputeAll(full = true) {
  state.cs = clipAllCohenSutherland(state.segments, state.rect);
  if (state.polygon.length >= 3) {
    state.cb = clipAllCyrusBeck(state.segments, state.polygon);
  } else {
    state.cb = { results: state.segments.map(() => ({ visible: false, kind: 'outside' })), ms: 0, error: 'многоугольник не задан' };
  }
  updatePolyMeta();
  updateStatus();
  if (full) {
    buildTable('cs');
    buildTable('cb');
    buildTrace('cs');
    buildTrace('cb');
  }
  redraw();
}

function counts(which) {
  const res = which === 'cs' ? state.cs.results : state.cb.results;
  let inside = 0;
  let partial = 0;
  let outside = 0;
  for (const r of res) {
    if (r.visible && r.kind === 'inside') inside++;
    else if (r.visible) partial++;
    else outside++;
  }
  return { inside, partial, outside };
}

function updateStatus(cursor) {
  const which = activeTab === 'cb' ? 'cb' : 'cs';
  const { inside, partial, outside } = counts(which);
  const data = which === 'cs' ? state.cs : state.cb;
  const name = which === 'cs' ? 'окном (Коэн-Сазерленд)' : 'многоугольником (Сайрус-Бек)';
  let text = `Отрезков: ${state.segments.length} · видны целиком: ${inside} · частично: ${partial} · невидимы: ${outside} · отсечение ${name}: ${data.ms.toFixed(3)} мс`;
  if (cursor) text += ` · курсор: (${fmt(cursor.x)}; ${fmt(cursor.y)})`;
  $('status').textContent = text;
}

function statusError(msg) {
  $('status').textContent = `Ошибка: ${msg}`;
}

function buildTable(which) {
  const table = $(which === 'cs' ? 'csTable' : 'cbTable');
  const res = which === 'cs' ? state.cs.results : state.cb.results;
  let html = '<thead><tr><th>№</th><th>Отрезок (X1 Y1 → X2 Y2)</th><th>Статус</th><th>Видимая часть</th></tr></thead><tbody>';
  state.segments.forEach((s, i) => {
    const r = res[i];
    if (!r) return;
    const cls = !r.visible ? 'st-outside' : r.kind === 'inside' ? 'st-inside' : 'st-partial';
    const st = !r.visible ? 'невидим' : r.kind === 'inside' ? 'виден целиком' : 'виден частично';
    const vis = r.visible ? `${fmt(r.x1)} ${fmt(r.y1)} → ${fmt(r.x2)} ${fmt(r.y2)}` : '—';
    html += `<tr data-i="${i}" class="${i === state.selected ? 'sel' : ''}"><td>${i + 1}</td><td>${fmt(s.x1)} ${fmt(s.y1)} → ${fmt(s.x2)} ${fmt(s.y2)}</td><td class="${cls}">${st}</td><td>${vis}</td></tr>`;
  });
  html += '</tbody>';
  table.innerHTML = html;
  for (const tr of table.querySelectorAll('tbody tr')) {
    tr.addEventListener('click', () => {
      state.selected = Number(tr.dataset.i);
      buildTable('cs');
      buildTable('cb');
      buildTrace('cs');
      buildTrace('cb');
      redraw();
    });
  }
}

function buildTrace(which) {
  const box = $(which === 'cs' ? 'csTrace' : 'cbTrace');
  if (state.selected < 0 || state.selected >= state.segments.length) {
    box.innerHTML = '<div class="hint">Кликните по отрезку на холсте или по строке таблицы результатов.</div>';
    return;
  }
  const i = state.selected;
  const s = state.segments[i];
  const r = (which === 'cs' ? state.cs : state.cb).results[i];
  if (!r) return;
  const head = `<div class="trace-head">Отрезок №${i + 1}: (${fmt(s.x1)}, ${fmt(s.y1)}) → (${fmt(s.x2)}, ${fmt(s.y2)})</div>`;

  if (which === 'cs') {
    let html = head;
    html += `<div class="codes">Начальные коды: <b>c1 = ${codeToString(r.initCode1)}</b>, <b>c2 = ${codeToString(r.initCode2)}</b>. Прямая, содержащая отрезок: y = k·x + b.</div>`;
    if (r.trace.length) {
      html += '<table><thead><tr><th>Шаг</th><th>Конец</th><th>Код до</th><th>Граница</th><th>Точка пересечения</th><th>Код после</th></tr></thead><tbody>';
      for (const t of r.trace) {
        html += `<tr><td>${t.step}</td><td>P${t.endpoint}</td><td>${t.codeStr}</td><td>${t.edgeName} (${t.edgeAxis})</td><td>(${fmt(t.x, 3)}; ${fmt(t.y, 3)})</td><td>${t.newCodeStr}</td></tr>`;
      }
      html += '</tbody></table>';
    } else {
      html += '<div class="hint">Пересечения с границами не понадобились.</div>';
    }
    if (r.visible) {
      html += `<div class="verdict yes">Результат: отрезок видим${r.kind === 'partial' ? ' частично' : ' целиком'} (${r.iterations} итер.) — (${fmt(r.x1, 3)}, ${fmt(r.y1, 3)}) → (${fmt(r.x2, 3)}, ${fmt(r.y2, 3)}).</div>`;
    } else if (r.trace.length) {
      // Общий бит ищется у кодов УЖЕ обновлённых концов — как в момент отбраковки.
      const common = outcode(r.x1, r.y1, state.rect) & outcode(r.x2, r.y2, state.rect);
      html += `<div class="verdict no">Результат: отрезок вне окна — после отсечения общий бит кодов концов (${codeToString(common)}) показал, что оба конца по одну сторону границы.</div>`;
    } else {
      html += `<div class="verdict no">Результат: отрезок вне окна — тривиальная отбраковка по общим битам кодов (${codeToString(r.initCode1 & r.initCode2)}).</div>`;
    }
    box.innerHTML = html;
  } else {
    let html = head;
    html += '<div class="codes">Отрезок задан параметрически: P(t) = P0 + t·D, t ∈ [0; 1]. Для каждой стороны — уравнение N·(P(t) − V) = 0.</div>';
    html += '<table><thead><tr><th>Сторона</th><th>N (внутр. нормаль)</th><th>N·W</th><th>N·D</th><th>Класс</th><th>t</th><th>t0</th><th>t1</th></tr></thead><tbody>';
    for (const t of r.trace) {
      const cls = t.cls === 'PE' ? 'cls-PE' : t.cls === 'PL' ? 'cls-PL' : t.cls === 'PAR-OUT' ? 'cls-PAR-OUT' : 'cls-PAR-IN';
      const label = t.cls === 'PE' ? 'вход' : t.cls === 'PL' ? 'выход' : t.cls === 'PAR-OUT' ? 'парал. вне' : 'парал. внутри';
      html += `<tr><td>V${t.i + 1}→V${((t.i + 1) % state.polygon.length) + 1}</td><td>(${fmt(t.normal.x, 1)}, ${fmt(t.normal.y, 1)})</td><td>${fmt(t.num, 2)}</td><td>${fmt(t.den, 2)}</td><td class="${cls}">${label}</td><td>${t.t === null ? '—' : fmt(t.t, 4)}</td><td>${fmt(t.t0, 4)}</td><td>${fmt(t.t1, 4)}</td></tr>`;
    }
    html += '</tbody></table>';
    if (r.visible) {
      html += `<div class="verdict yes">Результат: t ∈ [${fmt(r.t0, 4)}; ${fmt(r.t1, 4)}] — видимая часть (${fmt(r.x1, 3)}, ${fmt(r.y1, 3)}) → (${fmt(r.x2, 3)}, ${fmt(r.y2, 3)}).</div>`;
    } else if (r.reason === 'parallel') {
      html += '<div class="verdict no">Результат: отрезок параллелен стороне и лежит вне её полуплоскости — вне многоугольника.</div>';
    } else {
      html += `<div class="verdict no">Результат: интервал пуст (t0 = ${fmt(r.t0, 4)} > t1 = ${fmt(r.t1, 4)}) — отрезок вне многоугольника.</div>`;
    }
    box.innerHTML = html;
  }
}

function updatePolyMeta() {
  const el = $('polyMeta');
  const n = state.polygon.length;
  if (n < 3) {
    el.textContent = 'Многоугольник не задан';
    el.className = 'img-meta warn';
    return;
  }
  if (isConvex(state.polygon)) {
    el.textContent = `Вершин: ${n} · выпуклый — алгоритм применим`;
    el.className = 'img-meta ok';
  } else {
    el.textContent = `Вершин: ${n} · НЕвыпуклый — результаты Сайруса-Бека недостоверны!`;
    el.className = 'img-meta warn';
  }
}

// ----------------------------- взаимодействие -----------------------------

function eventPos(canvas, e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function nearestSegment(world, vp, tolPx = 7) {
  const tol = tolPx / vp.scale;
  let best = -1;
  let bestD = Infinity;
  state.segments.forEach((s, i) => {
    const d = distToSegment(world.x, world.y, s.x1, s.y1, s.x2, s.y2);
    if (d < bestD) { bestD = d; best = i; }
  });
  return bestD <= tol ? best : -1;
}

function rectCorners() {
  const r = state.rect;
  return [
    { x: r.xmin, y: r.ymax }, { x: r.xmax, y: r.ymax },
    { x: r.xmax, y: r.ymin }, { x: r.xmin, y: r.ymin },
  ];
}

function hitCS(world, pos, vp) {
  const r = state.rect;
  const corners = rectCorners();
  for (let i = 0; i < 4; i++) {
    const c = vp.toScreen(corners[i].x, corners[i].y);
    if (Math.hypot(c.x - pos.x, c.y - pos.y) <= 9) return { type: 'corner', idx: i };
  }
  const seg = nearestSegment(world, vp);
  if (seg >= 0) return { type: 'select', idx: seg };
  if (world.x > r.xmin && world.x < r.xmax && world.y > r.ymin && world.y < r.ymax) {
    return { type: 'rect', off: { dx: world.x - r.xmin, dy: world.y - r.ymin } };
  }
  return { type: 'pan' };
}

function dragCS(mode, world, pos, vp) {
  const r = state.rect;
  const EPS = 1e-3;
  if (mode.type === 'corner') {
    const x = mode.idx === 0 || mode.idx === 3 ? 'xmin' : 'xmax';
    const y = mode.idx === 0 || mode.idx === 1 ? 'ymax' : 'ymin';
    const xOpp = x === 'xmin' ? 'xmax' : 'xmin';
    const yOpp = y === 'ymin' ? 'ymax' : 'ymin';
    if (x === 'xmin') r.xmin = Math.min(world.x, r[xOpp] - EPS);
    else r.xmax = Math.max(world.x, r[xOpp] + EPS);
    if (y === 'ymin') r.ymin = Math.min(world.y, r[yOpp] - EPS);
    else r.ymax = Math.max(world.y, r[yOpp] + EPS);
    syncRectInputs();
  } else if (mode.type === 'rect') {
    const w = r.xmax - r.xmin;
    const h = r.ymax - r.ymin;
    r.xmin = world.x - mode.off.dx;
    r.ymin = world.y - mode.off.dy;
    r.xmax = r.xmin + w;
    r.ymax = r.ymin + h;
    syncRectInputs();
  }
}

function hitCB(world, pos, vp) {
  const tol = 9 / vp.scale;
  for (let i = 0; i < state.polygon.length; i++) {
    const p = state.polygon[i];
    if (Math.hypot(p.x - world.x, p.y - world.y) <= tol) return { type: 'vertex', idx: i };
  }
  const seg = nearestSegment(world, vp);
  if (seg >= 0) return { type: 'select', idx: seg };
  if (pointInConvexPolygon(world.x, world.y, state.polygon)) {
    return { type: 'poly', off: { dx: world.x, dy: world.y } };
  }
  return { type: 'pan' };
}

function dragCB(mode, world) {
  if (mode.type === 'vertex') {
    state.polygon[mode.idx] = { x: world.x, y: world.y };
  } else if (mode.type === 'poly') {
    const dx = world.x - mode.off.dx;
    const dy = world.y - mode.off.dy;
    for (const p of state.polygon) {
      p.x += dx;
      p.y += dy;
    }
    mode.off.dx = world.x;
    mode.off.dy = world.y;
  }
}

function attachScene(scene, hit, drag) {
  const cv = scene.canvas;
  const vp = scene.vp;

  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    const pos = eventPos(cv, e);
    scene.last = pos;
    scene.dragged = false;
    const world = vp.toWorld(pos.x, pos.y);
    scene.mode = hit(world, pos, vp);
    if (scene.mode.type === 'select') {
      state.selected = scene.mode.idx;
      buildTable('cs');
      buildTable('cb');
      buildTrace('cs');
      buildTrace('cb');
      redraw();
    }
  });

  cv.addEventListener('pointermove', (e) => {
    const pos = eventPos(cv, e);
    const world = vp.toWorld(pos.x, pos.y);
    if (scene.mode) {
      scene.dragged = true;
      if (scene.mode.type === 'pan') {
        vp.pan(pos.x - scene.last.x, pos.y - scene.last.y);
      } else {
        drag(scene.mode, world, pos, vp);
      }
      scene.last = pos;
      recomputeAll(false);
    } else {
      updateStatus(world);
      const mode = hit(world, pos, vp);
      cv.style.cursor =
        mode.type === 'corner' || mode.type === 'vertex' ? 'nwse-resize' :
        mode.type === 'rect' || mode.type === 'poly' ? 'move' :
        mode.type === 'select' ? 'pointer' : 'crosshair';
    }
  });

  cv.addEventListener('pointerup', () => {
    if (scene.mode) {
      scene.mode = null;
      recomputeAll(true);
    }
  });

  cv.addEventListener('pointerleave', () => {
    if (!scene.mode) updateStatus();
  });

  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const pos = eventPos(cv, e);
    vp.zoomAt(pos.x, pos.y, e.deltaY < 0 ? 1.15 : 1 / 1.15);
    redraw();
  }, { passive: false });
}

attachScene(scenes.cs, hitCS, dragCS);
attachScene(scenes.cb, hitCB, dragCB);

window.addEventListener('resize', () => {
  const name = activeTab === 'cb' ? 'cb' : 'cs';
  scenes[name].vp.resize();
  refitIfStale(name);
  redraw();
});

// ----------------------------- входные данные -----------------------------

function loadData(text, { keepPolygon = false } = {}) {
  try {
    const data = parseInput(text);
    state.segments = data.segments;
    state.rect = data.rect;
    if (data.polygon) state.polygon = data.polygon;
    else if (!keepPolygon && state.polygon.length === 0) state.polygon = regularPolygon(5, 50, 50, 42);
    state.selected = state.segments.length ? 0 : -1;
    syncRectInputs();
    fitAll();
    recomputeAll(true);
    return true;
  } catch (err) {
    statusError(err.message);
    return false;
  }
}

function bboxOfState() {
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  const acc = (x, y) => {
    xmin = Math.min(xmin, x); xmax = Math.max(xmax, x);
    ymin = Math.min(ymin, y); ymax = Math.max(ymax, y);
  };
  for (const s of state.segments) { acc(s.x1, s.y1); acc(s.x2, s.y2); }
  const r = state.rect;
  acc(r.xmin, r.ymin); acc(r.xmax, r.ymax);
  for (const p of state.polygon) acc(p.x, p.y);
  if (!Number.isFinite(xmin)) return { xmin: 0, xmax: 100, ymin: 0, ymax: 100 };
  return { xmin, xmax, ymin, ymax };
}

function fitScene(name) {
  const vp = scenes[name].vp;
  const b = bboxOfState();
  vp.fit(b.xmin, b.xmax, b.ymin, b.ymax);
  vp.lastFitW = vp.cssW;
  vp.lastFitH = vp.cssH;
}

// Если холст сменил размер (вкладка была скрыта, изменилось окно браузера),
// а масштаб считался под другой размер — вписать данные заново.
function refitIfStale(name) {
  const vp = scenes[name].vp;
  if (vp.lastFitW !== vp.cssW || vp.lastFitH !== vp.cssH) fitScene(name);
}

function fitAll() {
  fitScene('cs');
  fitScene('cb');
}

$('applyData').addEventListener('click', () => loadData($('dataText').value, { keepPolygon: true }));

$('fileInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    $('dataText').value = reader.result;
    loadData(reader.result);
    $('status').textContent = `Загружен файл: ${file.name} — отрезков: ${state.segments.length}`;
  };
  reader.readAsText(file);
});

$('fitView').addEventListener('click', () => {
  fitAll();
  redraw();
});

$('randCount').addEventListener('input', () => {
  $('randOut').textContent = $('randCount').value;
});

$('genRandom').addEventListener('click', () => {
  const n = Number($('randCount').value);
  const r = state.rect;
  const w = r.xmax - r.xmin;
  const h = r.ymax - r.ymin;
  const xmin = r.xmin - 0.6 * w;
  const xmax = r.xmax + 0.6 * w;
  const ymin = r.ymin - 0.6 * h;
  const ymax = r.ymax + 0.6 * h;
  const segs = [];
  for (let i = 0; i < n; i++) {
    if (i % 6 === 0) {
      // каждый шестой — целиком внутри окна
      segs.push({
        x1: r.xmin + Math.random() * w, y1: r.ymin + Math.random() * h,
        x2: r.xmin + Math.random() * w, y2: r.ymin + Math.random() * h,
      });
    } else {
      segs.push({
        x1: xmin + Math.random() * (xmax - xmin), y1: ymin + Math.random() * (ymax - ymin),
        x2: xmin + Math.random() * (xmax - xmin), y2: ymin + Math.random() * (ymax - ymin),
      });
    }
  }
  state.segments = segs;
  state.selected = segs.length ? 0 : -1;
  $('dataText').value = formatInput({ segments: state.segments, rect: state.rect, polygon: state.polygon });
  fitAll();
  recomputeAll(true);
});

// ----------------------------- окно -----------------------------

function syncRectInputs() {
  $('rectXmin').value = fmt(state.rect.xmin);
  $('rectYmin').value = fmt(state.rect.ymin);
  $('rectXmax').value = fmt(state.rect.xmax);
  $('rectYmax').value = fmt(state.rect.ymax);
}

$('applyRect').addEventListener('click', () => {
  const xmin = Number($('rectXmin').value);
  const ymin = Number($('rectYmin').value);
  const xmax = Number($('rectXmax').value);
  const ymax = Number($('rectYmax').value);
  if (![xmin, ymin, xmax, ymax].every(Number.isFinite) || xmax <= xmin || ymax <= ymin) {
    statusError('некорректное окно: нужны числа и Xmax > Xmin, Ymax > Ymin');
    return;
  }
  state.rect = { xmin, ymin, xmax, ymax };
  recomputeAll(true);
});

$('csShowSource').addEventListener('change', (e) => {
  state.showSource = e.target.checked;
  redraw();
});
$('csShowCodes').addEventListener('change', (e) => {
  state.showCodes = e.target.checked;
  redraw();
});

// ----------------------------- многоугольник -----------------------------

function regularPolygon(m, cx, cy, r) {
  const pts = [];
  for (let i = 0; i < m; i++) {
    const a = (Math.PI / 2) + (2 * Math.PI * i) / m;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

function polygonBBox() {
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (const p of state.polygon) {
    xmin = Math.min(xmin, p.x); xmax = Math.max(xmax, p.x);
    ymin = Math.min(ymin, p.y); ymax = Math.max(ymax, p.y);
  }
  if (!Number.isFinite(xmin)) return { cx: 50, cy: 50, r: 42 };
  return { cx: (xmin + xmax) / 2, cy: (ymin + ymax) / 2, r: Math.max(xmax - xmin, ymax - ymin) / 2 };
}

function convexHull(pts) {
  const n = pts.length;
  if (n < 3) return pts.slice();
  let start = 0;
  for (let i = 1; i < n; i++) {
    if (pts[i].x < pts[start].x || (pts[i].x === pts[start].x && pts[i].y < pts[start].y)) start = i;
  }
  const hull = [];
  let cur = start;
  do {
    hull.push(pts[cur]);
    let next = (cur + 1) % n;
    for (let i = 0; i < n; i++) {
      const cross =
        (pts[next].x - pts[cur].x) * (pts[i].y - pts[cur].y) -
        (pts[next].y - pts[cur].y) * (pts[i].x - pts[cur].x);
      const dNext = (pts[next].x - pts[cur].x) ** 2 + (pts[next].y - pts[cur].y) ** 2;
      const dI = (pts[i].x - pts[cur].x) ** 2 + (pts[i].y - pts[cur].y) ** 2;
      if (cross < 0 || (cross === 0 && dI > dNext)) next = i;
    }
    cur = next;
  } while (cur !== start && hull.length <= n);
  return hull;
}

$('applyPreset').addEventListener('click', () => {
  const kind = $('polyPreset').value;
  const { cx, cy, r } = polygonBBox();
  if (kind === 'random') {
    const pts = [];
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * 2 * Math.PI;
      const rad = r * (0.35 + 0.65 * Math.random());
      pts.push({ x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a) });
    }
    const hull = convexHull(pts);
    state.polygon = hull.length >= 3 ? hull : regularPolygon(5, cx, cy, r);
  } else {
    const m = { triangle: 3, diamond: 4, pentagon: 5, hexagon: 6, octagon: 8 }[kind];
    state.polygon = regularPolygon(m, cx, cy, r);
  }
  recomputeAll(true);
});

$('cbShowNormals').addEventListener('change', (e) => {
  state.showNormals = e.target.checked;
  redraw();
});

// ----------------------------- запуск -----------------------------

$('dataText').value = DEFAULT_DATA;
loadData(DEFAULT_DATA);
