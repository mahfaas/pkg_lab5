// Система координат: преобразование «мир ↔ экран», сетка, оси, подписи.
// Масштаб по осям X и Y одинаковый — геометрия не искажается.

export class Viewport {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cssW = 300;
    this.cssH = 300;
    this.scale = 4;   // пикселей на единицу мира
    this.cx = 50;     // центр экрана в мировых координатах
    this.cy = 50;
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.cssW = Math.max(60, Math.round(rect.width));
    this.cssH = Math.max(60, Math.round(rect.height));
    this.canvas.width = Math.round(this.cssW * dpr);
    this.canvas.height = Math.round(this.cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  toScreen(x, y) {
    return {
      x: this.cssW / 2 + (x - this.cx) * this.scale,
      y: this.cssH / 2 - (y - this.cy) * this.scale,
    };
  }

  toWorld(sx, sy) {
    return {
      x: this.cx + (sx - this.cssW / 2) / this.scale,
      y: this.cy - (sy - this.cssH / 2) / this.scale,
    };
  }

  // Допустимая погрешность наведения мыши в мировых единицах.
  pickTol(px = 8) {
    return px / this.scale;
  }

  visible() {
    const hx = this.cssW / 2 / this.scale;
    const hy = this.cssH / 2 / this.scale;
    return { xmin: this.cx - hx, xmax: this.cx + hx, ymin: this.cy - hy, ymax: this.cy + hy };
  }

  fit(xmin, xmax, ymin, ymax, margin = 0.12) {
    const w = Math.max(1e-9, xmax - xmin);
    const h = Math.max(1e-9, ymax - ymin);
    this.cx = (xmin + xmax) / 2;
    this.cy = (ymin + ymax) / 2;
    this.scale = Math.min(this.cssW / (w * (1 + 2 * margin)), this.cssH / (h * (1 + 2 * margin)));
  }

  zoomAt(sx, sy, factor) {
    const before = this.toWorld(sx, sy);
    this.scale = Math.min(1e5, Math.max(1e-4, this.scale * factor));
    this.cx = before.x - (sx - this.cssW / 2) / this.scale;
    this.cy = before.y + (sy - this.cssH / 2) / this.scale;
  }

  pan(dxPx, dyPx) {
    this.cx -= dxPx / this.scale;
    this.cy += dyPx / this.scale;
  }

  // Сетка, оси, стрелки и числовые метки. Крупные линии — «красивый» шаг
  // (1/2/5 × 10^k) примерно по 80 px, мелкие — шаг/5.
  drawGrid() {
    const ctx = this.ctx;
    const W = this.cssW;
    const H = this.cssH;
    const v = this.visible();

    ctx.fillStyle = '#0d1119';
    ctx.fillRect(0, 0, W, H);

    const raw = 80 / this.scale;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    let step = pow * 10;
    for (const m of [1, 2, 5, 10]) {
      if (pow * m >= raw) { step = pow * m; break; }
    }

    const drawLines = (interval, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const x0 = Math.ceil(v.xmin / interval);
      const x1 = Math.floor(v.xmax / interval);
      for (let i = x0; i <= x1; i++) {
        const sx = Math.round(this.toScreen(i * interval, 0).x) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, H);
      }
      const y0 = Math.ceil(v.ymin / interval);
      const y1 = Math.floor(v.ymax / interval);
      for (let i = y0; i <= y1; i++) {
        const sy = Math.round(this.toScreen(0, i * interval).y) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(W, sy);
      }
      ctx.stroke();
    };

    if ((step / 5) * this.scale > 9) drawLines(step / 5, '#141a26');
    drawLines(step, '#1d2738');

    // Оси (крайние мировые оси притягиваются к краю экрана, чтобы подписи были всегда видны)
    const ax = Math.min(Math.max(this.toScreen(0, 0).x, 10), W - 34);
    const ay = Math.min(Math.max(this.toScreen(0, 0).y, 24), H - 12);
    ctx.strokeStyle = '#5c7396';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, ay + 0.5);
    ctx.lineTo(W, ay + 0.5);
    ctx.moveTo(ax + 0.5, 0);
    ctx.lineTo(ax + 0.5, H);
    ctx.stroke();

    // Стрелки
    ctx.fillStyle = '#5c7396';
    ctx.beginPath();
    ctx.moveTo(W - 1, ay + 0.5);
    ctx.lineTo(W - 9, ay - 3.5);
    ctx.lineTo(W - 9, ay + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ax + 0.5, 1);
    ctx.lineTo(ax - 4, 9);
    ctx.lineTo(ax + 5, 9);
    ctx.closePath();
    ctx.fill();

    // Числовые метки по крупному шагу
    ctx.fillStyle = '#7488ab';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    const label = (val) => {
      let s = val.toFixed(decimals);
      if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
      return s === '-0' ? '0' : s;
    };
    for (let i = Math.ceil(v.xmin / step); i <= Math.floor(v.xmax / step); i++) {
      if (i === 0) continue;
      const sx = this.toScreen(i * step, 0).x;
      ctx.fillText(label(i * step), sx, Math.min(ay + 4, H - 14));
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = Math.ceil(v.ymin / step); i <= Math.floor(v.ymax / step); i++) {
      if (i === 0) continue;
      const sy = this.toScreen(0, i * step).y;
      ctx.fillText(label(i * step), Math.max(ax - 5, 30), sy);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('0', ax + 4, ay + 4);
    ctx.fillStyle = '#8fa0bd';
    ctx.font = 'italic 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('X', W - 16, Math.max(ay - 16, 2));
    ctx.fillText('Y', Math.min(ax + 8, W - 14), 4);
  }
}
