// Базовые геометрические примитивы и утилиты.
// Система координат — математическая: ось Y направлена вверх.

export const LEFT = 1;   // точка левее окна (x < Xmin)
export const RIGHT = 2;  // точка правее окна (x > Xmax)
export const BOTTOM = 4; // точка ниже окна (y < Ymin)
export const TOP = 8;    // точка выше окна (y > Ymax)

// 4-битный код области точки относительно прямоугольного окна.
export function outcode(x, y, rect) {
  let c = 0;
  if (x < rect.xmin) c |= LEFT;
  else if (x > rect.xmax) c |= RIGHT;
  if (y < rect.ymin) c |= BOTTOM;
  else if (y > rect.ymax) c |= TOP;
  return c;
}

// Читаемая расшифровка кода для интерфейса и трассировки.
export function codeToString(code) {
  const bits = code.toString(2).padStart(4, '0');
  if (code === 0) return `${bits} — внутри`;
  const parts = [];
  if (code & TOP) parts.push('сверху');
  if (code & BOTTOM) parts.push('снизу');
  if (code & RIGHT) parts.push('справа');
  if (code & LEFT) parts.push('слева');
  return `${bits} — ${parts.join(', ')}`;
}

// Ориентированная площадь (формула шнурования). > 0 — обход против часовой стрелки.
export function signedArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

// Выпуклость: знаки векторных произведений соседних рёбер должны совпадать.
export function isConvex(pts) {
  const n = pts.length;
  if (n < 3) return false;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const c = pts[(i + 2) % n];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) > 1e-12) {
      const s = Math.sign(cross);
      if (sign === 0) sign = s;
      else if (s !== sign) return false;
    }
  }
  return true;
}

// Расстояние от точки до отрезка (для выбора отрезка мышью).
export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Точка внутри выпуклого многоугольника (включая границу).
export function pointInConvexPolygon(px, py, poly) {
  const n = poly.length;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
    if (Math.abs(cross) > 1e-12) {
      const s = Math.sign(cross);
      if (sign === 0) sign = s;
      else if (s !== sign) return false;
    }
  }
  return true;
}

// Форматирование числа: без хвостовых нулей.
export function fmt(v, digits = 2) {
  if (!Number.isFinite(v)) return '—';
  const r = Math.round(v * 10 ** digits) / 10 ** digits;
  if (Number.isInteger(r)) return String(r);
  return r.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '');
}
