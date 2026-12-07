import { clipSegmentCohenSutherland, clipAllCohenSutherland } from '../js/algo/cohenSutherland.js';
import { clipSegmentCyrusBeck, clipAllCyrusBeck } from '../js/algo/cyrusBeck.js';
import { outcode, isConvex, signedArea } from '../js/core/geometry.js';
import { parseInput, formatInput } from '../js/core/inputData.js';

let failures = 0;
let passed = 0;
function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`ok    ${name}${detail ? '  [' + detail + ']' : ''}`);
  } else {
    failures++;
    console.error(`FAIL  ${name}${detail ? '  [' + detail + ']' : ''}`);
  }
}

function close(a, b, tol = 1e-9) {
  return Math.abs(a - b) <= tol;
}

// Детерминированный ГПСЧ (mulberry32).
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RECT = { xmin: 20, ymin: 20, xmax: 80, ymax: 80 };
const cs = (x1, y1, x2, y2, rect = RECT) => clipSegmentCohenSutherland(x1, y1, x2, y2, rect);

// ------------------- Коэн-Сазерленд: базовые случаи -------------------

{
  const r = cs(30, 30, 70, 60);
  check('CS: тривиальный приём (целиком внутри)', r.visible && r.kind === 'inside'
    && r.x1 === 30 && r.y1 === 30 && r.x2 === 70 && r.y2 === 60);
}
{
  const r = cs(-20, 40, 10, 70);
  check('CS: тривиальная отбраковка (оба слева)', !r.visible && r.trace.length === 0);
}
{
  const r = cs(0, 90, 10, 110);
  check('CS: отбраковка по общим битам (сверху+слева)', !r.visible && r.trace.length === 0
    && (r.initCode1 & r.initCode2) !== 0);
}
{
  const r = cs(0, 50, 60, 50);
  check('CS: пересечение левой границы', r.visible && r.x1 === 20 && r.y1 === 50 && r.x2 === 60 && r.y2 === 50);
}
{
  const r = cs(0, 0, 100, 100);
  check('CS: диагональ через окно', r.visible
    && close(r.x1, 20) && close(r.y1, 20) && close(r.x2, 80) && close(r.y2, 80));
}
{
  // Прямая y = 1.25x + 72.5 над окном: на левой границе x=20 -> y=97.5 > 80.
  const r = cs(-10, 60, 30, 110);
  check('CS: проходит мимо угла (после первого отсечения общий бит)', !r.visible && r.trace.length >= 1);
}
{
  const r = cs(50, -20, 50, 120);
  check('CS: вертикальный отрезок насквозь', r.visible
    && close(r.x1, 50) && close(r.y1, 20) && close(r.x2, 50) && close(r.y2, 80));
}
{
  const r = cs(-20, 45, 120, 45);
  check('CS: горизонтальный отрезок насквозь', r.visible
    && close(r.x1, 20) && close(r.y1, 45) && close(r.x2, 80) && close(r.y2, 45));
}
{
  const r = cs(30, 80, 70, 80);
  check('CS: отрезок ровно на границе окна', r.visible && r.kind === 'inside');
}
{
  const r = cs(20, 20, 20, 20);
  check('CS: нулевой отрезок в вершине окна', r.visible && r.kind === 'inside');
}
{
  const r = cs(0, 0, 0, 0);
  check('CS: нулевой отрезок вне окна', !r.visible);
}
{
  const r = cs(0, 90, 40, 90);
  check('CS: параллельный границе снаружи', !r.visible);
}
{
  // k = 7/6, b = -70: нижняя граница y=20 -> x = 540/7; правая x=80 -> y = 70/3.
  const r = cs(60, 0, 120, 70);
  const expX1 = 540 / 7;
  const expY2 = 70 / 3;
  check('CS: два отсечения у угла (низ + право)', r.visible && r.kind === 'partial'
    && close(r.x1, expX1, 1e-9) && close(r.y1, 20, 1e-9)
    && close(r.x2, 80, 1e-9) && close(r.y2, expY2, 1e-9));
}

// ------------------- Коэн-Сазерленд: свойства на случайных данных -------------------

{
  const rnd = mulberry32(20251207);
  let okInside = true;
  let okCollinear = true;
  let okIterations = true;
  let nVisible = 0;
  for (let i = 0; i < 5000; i++) {
    const x1 = Math.round((rnd() * 260 - 90) * 10) / 10;
    const y1 = Math.round((rnd() * 260 - 90) * 10) / 10;
    const x2 = Math.round((rnd() * 260 - 90) * 10) / 10;
    const y2 = Math.round((rnd() * 260 - 90) * 10) / 10;
    const r = cs(x1, y1, x2, y2);
    if (r.iterations > 4) okIterations = false;
    if (r.visible) {
      nVisible++;
      if (outcode(r.x1, r.y1, RECT) !== 0 || outcode(r.x2, r.y2, RECT) !== 0) okInside = false;
      // концы результата лежат на прямой исходного отрезка
      const k = x2 === x1 ? null : (y2 - y1) / (x2 - x1);
      const cross = Math.abs((x2 - x1) * (r.y1 - y1) - (y2 - y1) * (r.x1 - x1))
        + Math.abs((x2 - x1) * (r.y2 - y1) - (y2 - y1) * (r.x2 - x1));
      if (cross > 1e-6 * (Math.abs(x2 - x1) + Math.abs(y2 - y1) + 1)) okCollinear = false;
    }
  }
  check('CS: 5000 случайных — концы результата внутри окна', okInside);
  check('CS: 5000 случайных — концы результата на прямой отрезка', okCollinear);
  check('CS: 5000 случайных — не более 4 итераций', okIterations, `видимых: ${nVisible}`);
  check('CS: 5000 случайных — есть и видимые, и невидимые', nVisible > 500 && nVisible < 4500, `видимых: ${nVisible}`);
}

// ------------------- Сайрус-Бек -------------------

const SQUARE = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
const TRIANGLE = [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 4, y: 6 }];
const cb = (x1, y1, x2, y2, poly = SQUARE) => clipSegmentCyrusBeck(x1, y1, x2, y2, poly);

{
  const r = cb(1, 1, 3, 2);
  check('CB: целиком внутри', r.visible && r.kind === 'inside' && r.t0 === 0 && r.t1 === 1);
}
{
  const r = cb(5, 5, 6, 6);
  check('CB: целиком снаружи', !r.visible);
}
{
  const r = cb(-2, 2, 6, 2);
  check('CB: горизонтальный насквозь (t0=0.25, t1=0.75)', r.visible
    && close(r.t0, 0.25) && close(r.t1, 0.75)
    && close(r.x1, 0) && close(r.y1, 2) && close(r.x2, 4) && close(r.y2, 2));
}
{
  const r = cb(2, -3, 6, -3);
  check('CB: параллелен стороне и вне её полуплоскости', !r.visible && r.reason === 'parallel');
}
{
  const r = cb(1, 0, 3, 0);
  check('CB: лежит на стороне многоугольника', r.visible
    && close(r.x1, 1) && close(r.y1, 0) && close(r.x2, 3) && close(r.y2, 0));
}
{
  const r = cb(0, 0, 0, 0);
  check('CB: нулевой отрезок в вершине', r.visible);
}
{
  const r = cb(9, 9, 9, 9);
  check('CB: нулевой отрезок снаружи', !r.visible);
}
{
  // Треугольник (0,0)-(8,0)-(4,6); вертикальный отрезок (4,-1)->(4,4):
  // вход через нижнюю сторону при t=0.2, выход за пределами отрезка (t=1.4>1).
  const r = cb(4, -1, 4, 4, TRIANGLE);
  check('CB: треугольник — вход через сторону, конец внутри', r.visible
    && close(r.t0, 0.2) && close(r.t1, 1)
    && close(r.x1, 4) && close(r.y1, 0) && close(r.x2, 4) && close(r.y2, 4));
}
{
  // То же при обратном (CW) обходе многоугольника — результат тот же.
  const rCW = cb(4, -1, 4, 4, [...TRIANGLE].reverse());
  check('CB: обход по часовой стрелке даёт тот же результат', rCW.visible
    && close(rCW.t0, 0.2) && close(rCW.t1, 1));
}
{
  let threw = false;
  try { cb(0, 0, 1, 1, [{ x: 0, y: 0 }, { x: 1, y: 0 }]); } catch { threw = true; }
  check('CB: вырожденный многоугольник — ошибка', threw);
}
{
  // Отрезок, пересекающий квадрат точно через вершину (0,4) по диагонали.
  const r = cb(-2, 6, 2, 2);
  check('CB: проход через вершину', r.visible
    && close(r.x1, 0) && close(r.y1, 4) && close(r.x2, 2) && close(r.y2, 2));
}

// ------------------- Сверка Коэн-Сазерленда и Сайруса-Бека -------------------

{
  // Прямоугольник как многоугольник: оба алгоритма обязаны давать
  // одинаковый ответ на одних и тех же отрезках.
  const polyRect = [
    { x: RECT.xmin, y: RECT.ymin }, { x: RECT.xmax, y: RECT.ymin },
    { x: RECT.xmax, y: RECT.ymax }, { x: RECT.xmin, y: RECT.ymax },
  ];
  const rnd = mulberry32(987654321);
  let agree = true;
  let mismatch = '';
  for (let i = 0; i < 3000; i++) {
    const x1 = Math.round((rnd() * 240 - 70) * 4) / 4;
    const y1 = Math.round((rnd() * 240 - 70) * 4) / 4;
    const x2 = Math.round((rnd() * 240 - 70) * 4) / 4;
    const y2 = Math.round((rnd() * 240 - 70) * 4) / 4;
    const a = cs(x1, y1, x2, y2);
    const b = cb(x1, y1, x2, y2, polyRect);
    if (a.visible !== b.visible) {
      agree = false; mismatch = `видимость: (${x1},${y1})-(${x2},${y2})`; break;
    }
    if (a.visible) {
      const d = Math.abs(a.x1 - b.x1) + Math.abs(a.y1 - b.y1)
        + Math.abs(a.x2 - b.x2) + Math.abs(a.y2 - b.y2);
      if (d > 1e-9) { agree = false; mismatch = `точки: (${x1},${y1})-(${x2},${y2}), Δ=${d}`; break; }
    }
  }
  check('CS/CB: 3000 случайных отрезков — одинаковый результат', agree, mismatch);
}

// ------------------- Геометрия -------------------

{
  check('isConvex: квадрат — выпуклый', isConvex(SQUARE));
  check('isConvex: стрелка (вогнутый) — нет', !isConvex([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 2, y: 1 }, { x: 4, y: 4 }, { x: 0, y: 4 }]));
  check('signedArea: CCW положительна', signedArea(SQUARE) > 0);
  check('signedArea: CW отрицательна', signedArea([...SQUARE].reverse()) < 0);
}

// ------------------- Входной файл -------------------

{
  const text = `2 * число отрезков
0 50 60 50
30 30 70 60
20 20 80 80 * окно
4 * многоугольник
0 0
10 0
10 10
0 10`;
  const d = parseInput(text);
  check('parseInput: отрезки', d.segments.length === 2 && d.segments[1].x2 === 70);
  check('parseInput: окно', d.rect.xmin === 20 && d.rect.ymax === 80);
  check('parseInput: многоугольник', d.polygon && d.polygon.length === 4 && d.polygon[2].y === 10);
}
{
  const d = parseInput('1\n0 0 10 10\n0 0 100 100');
  check('parseInput: без секции многоугольника', d.segments.length === 1 && d.polygon === null);
}
{
  let threw = false;
  try { parseInput('3\n0 0 1 1\n2 2 3 3\n0 0 10 10'); } catch { threw = true; }
  check('parseInput: несовпадение числа отрезков — ошибка', threw);
}
{
  let threw = false;
  try { parseInput('1\n0 0 1 1\n50 50 10 10'); } catch { threw = true; }
  check('parseInput: вырожденное окно — ошибка', threw);
}
{
  const d = parseInput('1\n0 0 1 1\n0 0 100 100\n3\n1 2\n3 4\n5 6');
  const text = formatInput(d);
  const d2 = parseInput(text);
  check('formatInput/parseInput: туда-обратно', d2.segments.length === 1
    && d2.polygon.length === 3 && d2.polygon[1].x === 3);
}

// ------------------- пакетные функции -------------------

{
  const segs = [{ x1: 0, y1: 50, x2: 60, y2: 50 }, { x1: 30, y1: 30, x2: 70, y2: 60 }];
  const polyRect = [
    { x: RECT.xmin, y: RECT.ymin }, { x: RECT.xmax, y: RECT.ymin },
    { x: RECT.xmax, y: RECT.ymax }, { x: RECT.xmin, y: RECT.ymax },
  ];
  const a = clipAllCohenSutherland(segs, RECT);
  const b = clipAllCyrusBeck(segs, polyRect);
  check('clipAll: оба возвращают по результату на отрезок', a.results.length === 2 && b.results.length === 2
    && a.results[0].visible && b.results[0].visible);
}

console.log(`\nИтого: ${passed} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
