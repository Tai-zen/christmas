import * as THREE from 'three';

function parseRgba(input: string): [number, number, number, number] {
  const m = input.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return [255, 255, 255, 1];
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
}

export function makeGlowTexture(
  inner = 'rgba(255,255,255,1)',
  mid = 'rgba(255,240,200,0.45)'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const [ir, ig, ib, ia] = parseRgba(inner);
  const [mr, mg, mb, ma] = parseRgba(mid);

  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, `rgba(${ir},${ig},${ib},${ia})`);
  g.addColorStop(0.14, `rgba(${ir},${ig},${ib},${(ia * 0.82).toFixed(3)})`);
  g.addColorStop(0.3, `rgba(${mr},${mg},${mb},${(ma * 0.92).toFixed(3)})`);
  g.addColorStop(0.52, `rgba(${mr},${mg},${mb},${(ma * 0.34).toFixed(3)})`);
  g.addColorStop(0.76, `rgba(${mr},${mg},${mb},${(ma * 0.08).toFixed(3)})`);
  g.addColorStop(1, `rgba(${mr},${mg},${mb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeSnowBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 3 + Math.random() * 14;
    const lum = Math.floor(110 + Math.random() * 45);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${lum},${lum},${lum},0.4)`);
    grad.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 720; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.48)' : 'rgba(80,80,80,0.34)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

export function makeBarkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3f2617';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 256;
    const w = 2 + Math.random() * 7;
    ctx.fillStyle = Math.random() > 0.45 ? '#2b170d' : '#5b3822';
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, 0, w, 256);
  }
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = '#6e462d';
    ctx.fillRect(x, y, 3, 18 + Math.random() * 26);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

export function makePineBoughTexture(frosty = true): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Soft deep interior shadow bed along central stem for lush fullness
  const bedGrad = ctx.createRadialGradient(w / 2, h * 0.56, 12, w / 2, h * 0.56, w * 0.44);
  bedGrad.addColorStop(0, 'rgba(10, 42, 30, 0.85)');
  bedGrad.addColorStop(0.55, 'rgba(14, 58, 41, 0.52)');
  bedGrad.addColorStop(1, 'rgba(14, 58, 41, 0)');
  ctx.fillStyle = bedGrad;
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.56, w * 0.42, h * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Central woody stem
  ctx.strokeStyle = '#3b2416';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w / 2, h);
  ctx.lineTo(w / 2, 22);
  ctx.stroke();

  const pairs = 13;
  const palette = ['#0d3626', '#114530', '#16553b', '#1c6546', '#247350', '#2c7e58'];

  for (let p = 0; p < pairs; p++) {
    const u = p / (pairs - 1);
    const yBase = h - 14 - u * (h - 44);
    const span = (1 - Math.pow(u, 1.15) * 0.72) * 104 + 16;
    for (const side of [-1, 1]) {
      const xEnd = w / 2 + side * span;
      const yEnd = yBase - span * 0.42;

      ctx.strokeStyle = '#2d1c11';
      ctx.lineWidth = 3.2 * (1 - u * 0.45);
      ctx.beginPath();
      ctx.moveTo(w / 2, yBase);
      ctx.lineTo(xEnd, yEnd);
      ctx.stroke();

      const nCount = Math.floor(20 + (1 - u) * 20);
      for (let n = 0; n < nCount; n++) {
        const nu = n / nCount;
        const nx = w / 2 + (xEnd - w / 2) * nu;
        const ny = yBase + (yEnd - yBase) * nu;
        const baseAng = Math.atan2(yEnd - yBase, xEnd - w / 2);
        const nLen = (18 + Math.random() * 14) * (1 - nu * 0.22);

        for (const dir of [-1, 1]) {
          const ang = baseAng + dir * (0.5 + Math.random() * 0.44);
          const ex = nx + Math.cos(ang) * nLen;
          const ey = ny + Math.sin(ang) * nLen;

          // Subtle kiss of frost strictly at outer tip edges — keeps pine rich emerald
          const isFrostTip = frosty && nu > 0.78 && Math.random() < 0.2;
          if (isFrostTip) {
            ctx.strokeStyle = 'rgba(218, 236, 248, 0.78)';
          } else {
            const idx = Math.min(
              palette.length - 1,
              Math.floor(nu * 3.8 + u * 1.4 + Math.random() * 1.8)
            );
            ctx.strokeStyle = palette[idx];
          }
          ctx.lineWidth = 3.6 + Math.random() * 1.8;
          ctx.beginPath();
          ctx.moveTo(nx, ny);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
    }
  }

  for (let t = 0; t < 28; t++) {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
    const len = 18 + Math.random() * 24;
    ctx.strokeStyle =
      frosty && Math.random() < 0.16
        ? 'rgba(220, 238, 250, 0.8)'
        : palette[2 + Math.floor(Math.random() * 4)];
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(w / 2, 30);
    ctx.lineTo(w / 2 + Math.cos(ang) * len, 30 + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeTagTexture(numStr: string, accentHex = '#c8a15a'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 104;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fcf5f2';
  ctx.fillRect(0, 0, 160, 104);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 144, 88);
  ctx.strokeStyle = 'rgba(200, 161, 90, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 14, 132, 76);

  // Delicate blush wax eyelet
  ctx.fillStyle = '#c46c86';
  ctx.beginPath();
  ctx.arc(28, 52, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#382528';
  ctx.font = '700 40px "Genty", "Genty Demo", "Sour Gummy", "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numStr, 90, 54);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeIceSurfaceTextures(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#181818';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const cx = Math.random() * size;
    const cy = Math.random() * size;
    const sides = 4 + Math.floor(Math.random() * 3);
    const rad = 22 + Math.random() * 68;
    const lum = Math.floor(88 + Math.random() * 90);
    const rough = Math.floor(14 + Math.random() * 54);
    bCtx.fillStyle = `rgba(${lum},${lum},${lum},0.32)`;
    rCtx.fillStyle = `rgba(${rough},${rough},${rough},0.28)`;
    bCtx.beginPath();
    rCtx.beginPath();
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const sr = rad * (0.55 + Math.random() * 0.55);
      const px = cx + Math.cos(a) * sr;
      const py = cy + Math.sin(a) * sr;
      if (s === 0) {
        bCtx.moveTo(px, py);
        rCtx.moveTo(px, py);
      } else {
        bCtx.lineTo(px, py);
        rCtx.lineTo(px, py);
      }
    }
    bCtx.closePath();
    rCtx.closePath();
    bCtx.fill();
    rCtx.fill();
  }

  for (let i = 0; i < 85; i++) {
    let px = Math.random() * size;
    let py = Math.random() * size;
    let ang = Math.random() * Math.PI * 2;
    const segs = 3 + Math.floor(Math.random() * 5);
    bCtx.beginPath();
    rCtx.beginPath();
    bCtx.moveTo(px, py);
    rCtx.moveTo(px, py);
    for (let k = 0; k < segs; k++) {
      ang += (Math.random() - 0.5) * 0.9;
      const step = 12 + Math.random() * 36;
      px += Math.cos(ang) * step;
      py += Math.sin(ang) * step;
      bCtx.lineTo(px, py);
      rCtx.lineTo(px, py);
    }
    bCtx.strokeStyle = 'rgba(255,255,255,0.52)';
    bCtx.lineWidth = 0.8 + Math.random() * 1.4;
    bCtx.stroke();
    rCtx.strokeStyle = 'rgba(180,180,180,0.55)';
    rCtx.lineWidth = 1.2 + Math.random() * 1.6;
    rCtx.stroke();
  }

  for (let i = 0; i < 200; i++) {
    const sx = Math.random() * size;
    const sy = Math.random() * size;
    const sl = 18 + Math.random() * 56;
    bCtx.strokeStyle = 'rgba(215,215,215,0.2)';
    bCtx.lineWidth = 1;
    bCtx.beginPath();
    bCtx.moveTo(sx, sy);
    bCtx.lineTo(sx + sl * 0.35, sy + sl);
    bCtx.stroke();
  }

  for (let i = 0; i < 900; i++) {
    const bx = Math.random() * size;
    const by = Math.random() * size;
    const br = 0.5 + Math.random() * 1.6;
    bCtx.fillStyle = `rgba(245,245,245,${0.18 + Math.random() * 0.28})`;
    bCtx.beginPath();
    bCtx.arc(bx, by, br, 0, Math.PI * 2);
    bCtx.fill();
  }

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  return { bumpMap, roughnessMap };
}

export function makeSnowflakeTexture(size = 512): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.48);
  glow.addColorStop(0, 'rgba(205, 244, 255, 0.56)');
  glow.addColorStop(0.24, 'rgba(130, 214, 255, 0.34)');
  glow.addColorStop(0.55, 'rgba(232, 188, 216, 0.14)');
  glow.addColorStop(0.78, 'rgba(100, 168, 245, 0.06)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f2fdff';
  ctx.shadowColor = '#7fe8ff';
  ctx.shadowBlur = 12;

  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * size * 0.16;
    const py = Math.sin(a) * size * 0.16;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(218, 246, 255, 0.85)';
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(a) * size * 0.25;
    const py = Math.sin(a) * size * 0.25;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * Math.PI * 2);

    ctx.strokeStyle = '#f6feff';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size * 0.44);
    ctx.stroke();

    const branches = [
      { y: -size * 0.17, len: size * 0.08, w: 4.5 },
      { y: -size * 0.25, len: size * 0.115, w: 4.2 },
      { y: -size * 0.33, len: size * 0.075, w: 3.4 },
      { y: -size * 0.39, len: size * 0.042, w: 2.6 },
    ];
    branches.forEach((b) => {
      ctx.lineWidth = b.w;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, b.y);
        ctx.lineTo(side * b.len * 0.86, b.y - b.len * 0.56);
        ctx.stroke();

        if (b.len > size * 0.07) {
          ctx.lineWidth = b.w * 0.55;
          ctx.beginPath();
          ctx.moveTo(side * b.len * 0.46, b.y - b.len * 0.3);
          ctx.lineTo(side * b.len * 0.46, b.y - b.len * 0.62);
          ctx.stroke();
          ctx.lineWidth = b.w;
        }
      }
    });

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.475);
    ctx.lineTo(8, -size * 0.435);
    ctx.lineTo(0, -size * 0.405);
    ctx.lineTo(-8, -size * 0.435);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeRockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#506b8d');
  grad.addColorStop(0.45, '#2b3e5b');
  grad.addColorStop(1, '#1a263b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Faceted alpine granite patches & snow-frosted seams (no harsh zebra stripes)
  for (let i = 0; i < 180; i++) {
    const cx = Math.random() * 512;
    const cy = Math.random() * 512;
    const rx = 18 + Math.random() * 54;
    const ry = 22 + Math.random() * 68;
    const tones = ['#182438', '#253651', '#314768', '#3e597e', '#6f91b8'];
    ctx.fillStyle = tones[Math.floor(Math.random() * tones.length)];
    ctx.globalAlpha = 0.22 + Math.random() * 0.28;
    ctx.beginPath();
    const sides = 5 + Math.floor(Math.random() * 3);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const px = cx + Math.cos(a) * rx * (0.65 + Math.random() * 0.45);
      const py = cy + Math.sin(a) * ry * (0.65 + Math.random() * 0.45);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Soft diagonal glacial frost veins
  for (let i = 0; i < 55; i++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 512;
    const dx = (Math.random() - 0.5) * 90;
    const dy = 40 + Math.random() * 110;
    ctx.strokeStyle = Math.random() < 0.45 ? 'rgba(205, 228, 248, 0.28)' : 'rgba(13, 20, 34, 0.38)';
    ctx.lineWidth = 1.5 + Math.random() * 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + dx * 0.5 + (Math.random() - 0.5) * 18, sy + dy * 0.5);
    ctx.lineTo(sx + dx, sy + dy);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  return tex;
}

export function makeBlushSkirtTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const cx = 256;
  const cy = 256;

  const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 250);
  grad.addColorStop(0, '#f4ebe9');
  grad.addColorStop(0.68, '#ebd5da');
  grad.addColorStop(0.92, '#d8b4bf');
  grad.addColorStop(1, '#f4d38c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle stitched gold-champagne filigree ring
  ctx.strokeStyle = 'rgba(244, 211, 140, 0.72)';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 250, 246, 0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 9]);
  ctx.beginPath();
  ctx.arc(cx, cy, 185, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildArcticEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture | null {
  try {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, 512);
    skyGrad.addColorStop(0.0, '#050b1c');
    skyGrad.addColorStop(0.28, '#0f294d');
    skyGrad.addColorStop(0.49, '#28466b');
    skyGrad.addColorStop(0.54, '#c2c8df');
    skyGrad.addColorStop(1.0, '#24314a');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 1024, 512);

    const drawBand = (cx: number, cy: number, rx: number, ry: number, color: string) => {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawBand(310, 130, 260, 75, 'rgba(65, 250, 210, 0.72)');
    drawBand(490, 108, 220, 62, 'rgba(95, 210, 255, 0.68)');
    drawBand(690, 148, 210, 70, 'rgba(180, 118, 245, 0.54)');
    // Whisper of blush rose along the twilight horizon for warm metallic glints
    drawBand(560, 232, 240, 55, 'rgba(244, 172, 198, 0.34)');
    drawBand(790, 155, 65, 65, 'rgba(255, 255, 255, 0.96)');
    drawBand(790, 155, 160, 130, 'rgba(195, 232, 255, 0.45)');
    drawBand(620, 315, 185, 95, 'rgba(255, 200, 125, 0.5)');

    const eqTex = new THREE.CanvasTexture(c);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.colorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(eqTex);
    eqTex.dispose();
    pmrem.dispose();
    return envRT.texture;
  } catch {
    return null;
  }
}
