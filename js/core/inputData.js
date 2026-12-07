// Разбор и форматирование входного файла.
//
// Формат (по заданию, расширен необязательной секцией многоугольника):
//   n                        * число отрезков
//   X1_1 Y1_1 X2_1 Y2_1
//   ...
//   X1_n Y1_n X2_n Y2_n      * координаты отрезков
//   Xmin Ymin Xmax Ymax      * координаты отсекающего прямоугольного окна
//   m                        * (необязательно) число вершин многоугольника
//   Px_1 Py_1
//   ...
//   Px_m Py_m
//
// Всё после «*» в строке считается комментарием.

export function parseInput(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\*.*$/, '').trim())
    .filter((l) => l.length > 0);

  const vals = [];
  for (const line of lines) {
    for (const tok of line.split(/\s+/)) {
      const v = Number(tok);
      if (!Number.isFinite(v)) throw new Error(`не удалось прочитать число: «${tok}»`);
      vals.push(v);
    }
  }

  if (vals.length < 5) throw new Error('данных мало: нужно n, координаты отрезков и окно');
  const n = Math.round(vals[0]);
  if (n < 0 || !Number.isFinite(n)) throw new Error('число отрезков n должно быть целым неотрицательным');
  const need = 1 + 4 * n + 4;
  if (vals.length < need) {
    throw new Error(`для ${n} отрезков и окна нужно ${need} чисел, найдено ${vals.length}`);
  }

  const segments = [];
  for (let i = 0; i < n; i++) {
    const o = 1 + 4 * i;
    segments.push({ x1: vals[o], y1: vals[o + 1], x2: vals[o + 2], y2: vals[o + 3] });
  }

  const o = 1 + 4 * n;
  const rect = { xmin: vals[o], ymin: vals[o + 1], xmax: vals[o + 2], ymax: vals[o + 3] };
  if (rect.xmax <= rect.xmin || rect.ymax <= rect.ymin) {
    throw new Error('некорректное окно: требуется Xmax > Xmin и Ymax > Ymin');
  }

  let polygon = null;
  if (vals.length > o + 4) {
    if (vals.length < o + 5) throw new Error('после окна неполная секция многоугольника');
    const m = Math.round(vals[o + 4]);
    if (m < 3) throw new Error('многоугольник должен иметь минимум 3 вершины');
    if (vals.length !== o + 5 + 2 * m) {
      throw new Error(`для многоугольника из ${m} вершин нужно ${o + 5 + 2 * m} чисел, найдено ${vals.length}`);
    }
    polygon = [];
    for (let i = 0; i < m; i++) {
      polygon.push({ x: vals[o + 5 + 2 * i], y: vals[o + 6 + 2 * i] });
    }
  }

  return { segments, rect, polygon };
}

export function formatInput({ segments, rect, polygon = null }) {
  const lines = [`${segments.length} * число отрезков`];
  for (const s of segments) {
    lines.push(`${num(s.x1)} ${num(s.y1)} ${num(s.x2)} ${num(s.y2)}`);
  }
  lines.push(`${num(rect.xmin)} ${num(rect.ymin)} ${num(rect.xmax)} ${num(rect.ymax)} * окно`);
  if (polygon && polygon.length >= 3) {
    lines.push(`${polygon.length} * многоугольник`);
    for (const p of polygon) lines.push(`${num(p.x)} ${num(p.y)}`);
  }
  return lines.join('\n') + '\n';
}

function num(v) {
  return fmtForFile(v);
}

function fmtForFile(v) {
  const r = Math.round(v * 100) / 100;
  if (Number.isInteger(r)) return String(r);
  return String(r);
}
