// Алгоритм Сайруса-Бека: отсечение отрезка произвольным ВЫПУКЛЫМ
// многоугольником через параметрическое задание отрезка P(t) = P0 + t·D.
//
// Каждая сторона многоугольника с внутренней нормалью N задаёт
// полуплоскость. Подстановка P(t) в уравнение N·(P − V) = 0 даёт
// момент t пересечения прямой со стороной:
//     t = −(N·(P0 − V)) / (N·D).
// Знак N·D определяет, входит отрезок в полуплоскость (PE, нижняя
// граница t0 = max) или выходит из неё (PL, верхняя граница t1 = min).
// Границы сливаются в видимый интервал [t0, t1] ∩ [0, 1].
import { signedArea } from '../core/geometry.js';

export function clipSegmentCyrusBeck(x1, y1, x2, y2, polygon) {
  const n = polygon.length;
  if (n < 3) throw new Error('многоугольник должен иметь минимум 3 вершины');

  const trace = [];
  const s = signedArea(polygon) >= 0 ? 1 : -1; // нормализуем обход к CCW
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  let rejected = false;

  for (let i = 0; i < n && !rejected; i++) {
    const v = polygon[i];
    const w = polygon[(i + 1) % n];
    // Направление стороны (при CCW-обходе) и внутренняя нормаль.
    const ex = (w.x - v.x) * s;
    const ey = (w.y - v.y) * s;
    const nx = -ey;
    const ny = ex;
    // W = P0 − V: вектор из вершины стороны в начало отрезка.
    const wx = x1 - v.x;
    const wy = y1 - v.y;
    const num = nx * wx + ny * wy; // N·W — сторона P0 относительно стороны
    const den = nx * dx + ny * dy; // N·D — направление пересечения полуплоскости

    const row = {
      i,
      v, w,
      normal: { x: nx, y: ny },
      num, den,
      t: null,
      cls: null,
      note: '',
    };

    if (den === 0) {
      // Отрезок параллелен стороне.
      if (num < 0) {
        rejected = true;
        row.cls = 'PAR-OUT';
        row.note = 'параллелен стороне и вне её полуплоскости';
      } else {
        row.cls = 'PAR-IN';
        row.note = 'параллелен стороне, полуплоскость не мешает';
      }
    } else {
      const t = -num / den;
      row.t = t;
      if (den > 0) {
        // Вход (PE): пересечение ограничивает снизу.
        row.cls = 'PE';
        row.note = 'вход';
        if (t > t0) t0 = t;
      } else {
        // Выход (PL): пересечение ограничивает сверху.
        row.cls = 'PL';
        row.note = 'выход';
        if (t < t1) t1 = t;
      }
    }
    row.t0 = t0;
    row.t1 = t1;
    trace.push(row);
  }

  if (rejected || t0 > t1) {
    return { visible: false, kind: 'outside', t0, t1, x1, y1, x2, y2, trace, reason: rejected ? 'parallel' : 'interval' };
  }

  const kind = t0 === 0 && t1 === 1 ? 'inside' : 'partial';
  return {
    visible: true,
    kind,
    t0, t1,
    x1: x1 + t0 * dx,
    y1: y1 + t0 * dy,
    x2: x1 + t1 * dx,
    y2: y1 + t1 * dy,
    trace,
  };
}

export function clipAllCyrusBeck(segments, polygon) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = now();
  const results = segments.map((s) => clipSegmentCyrusBeck(s.x1, s.y1, s.x2, s.y2, polygon));
  return { results, ms: now() - t0 };
}
