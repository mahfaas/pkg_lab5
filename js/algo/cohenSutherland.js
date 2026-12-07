// Алгоритм Коэна-Сазерленда: отсечение отрезка прямоугольным окном.
// Прямая, содержащая отрезок, задаётся ЯВНО: y = k·x + b.
// Точки пересечения с границами окна вычисляются подстановкой
// x = Xmin / Xmax (или y = Ymin / Ymax) в это уравнение.
import { LEFT, RIGHT, BOTTOM, TOP, outcode, codeToString } from '../core/geometry.js';

const EDGES = [
  { bit: TOP, name: 'верхняя', axis: 'y = Ymax' },
  { bit: BOTTOM, name: 'нижняя', axis: 'y = Ymin' },
  { bit: RIGHT, name: 'правая', axis: 'x = Xmax' },
  { bit: LEFT, name: 'левая', axis: 'x = Xmin' },
];

export function clipSegmentCohenSutherland(x1, y1, x2, y2, rect) {
  const initCode1 = outcode(x1, y1, rect);
  const initCode2 = outcode(x2, y2, rect);
  let c1 = initCode1;
  let c2 = initCode2;
  const trace = [];

  // Явное задание прямой, содержащей отрезок: y = k·x + b.
  const dx = x2 - x1;
  const dy = y2 - y1;
  const vertical = dx === 0;            // вертикальный отрезок: k не определено
  const k = vertical ? Infinity : dy / dx;
  const b = vertical ? NaN : y1 - k * x1;

  let ax = x1, ay = y1, bx = x2, by = y2;
  let iterations = 0;

  while (true) {
    // Тривиальный приём: оба конца внутри окна.
    if ((c1 | c2) === 0) {
      return {
        visible: true,
        kind: iterations === 0 ? 'inside' : 'partial',
        x1: ax, y1: ay, x2: bx, y2: by,
        initCode1, initCode2, iterations, trace,
      };
    }
    // Тривиальная отбраковка: оба конца по одну сторону от окна.
    if ((c1 & c2) !== 0) {
      return {
        visible: false,
        kind: 'outside',
        x1: ax, y1: ay, x2: bx, y2: by,
        initCode1, initCode2, iterations, trace,
      };
    }
    if (++iterations > 8) {
      return {
        visible: false,
        kind: 'outside',
        x1: ax, y1: ay, x2: bx, y2: by,
        initCode1, initCode2, iterations, trace,
        note: 'превышен предел итераций',
      };
    }

    // Отсекаем тот конец, который вне окна (сначала первый).
    const clipFirst = c1 !== 0;
    const c = clipFirst ? c1 : c2;
    const edge = EDGES.find((e) => (c & e.bit) !== 0);

    // Пересечение с границей подстановкой в y = k·x + b.
    // Вертикальный отрезок до этапа LEFT/RIGHT не доходит (иначе общий бит),
    // а для TOP/BOTTOM его x просто постоянен.
    let nx, ny;
    if (edge.bit === TOP) {
      ny = rect.ymax;
      nx = vertical ? x1 : (rect.ymax - b) / k;
    } else if (edge.bit === BOTTOM) {
      ny = rect.ymin;
      nx = vertical ? x1 : (rect.ymin - b) / k;
    } else if (edge.bit === RIGHT) {
      nx = rect.xmax;
      ny = k * rect.xmax + b;
    } else {
      nx = rect.xmin;
      ny = k * rect.xmin + b;
    }

    let newCode;
    if (clipFirst) {
      ax = nx; ay = ny;
      c1 = outcode(ax, ay, rect);
      newCode = c1;
    } else {
      bx = nx; by = ny;
      c2 = outcode(bx, by, rect);
      newCode = c2;
    }

    trace.push({
      step: iterations,
      endpoint: clipFirst ? 1 : 2,
      code: c,
      codeStr: codeToString(c),
      edgeName: edge.name,
      edgeAxis: edge.axis,
      x: nx, y: ny,
      newCode,
      newCodeStr: codeToString(newCode),
    });
  }
}

export function clipAllCohenSutherland(segments, rect) {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = now();
  const results = segments.map((s) => clipSegmentCohenSutherland(s.x1, s.y1, s.x2, s.y2, rect));
  return { results, ms: now() - t0 };
}
