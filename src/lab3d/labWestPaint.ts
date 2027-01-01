import * as THREE from 'three';

// Canvas maps are generated once with the rest of the courtyard. No external
// images or per-frame painting, and the geometry works in headless tests too.
type Ctx = CanvasRenderingContext2D;
export function westTexture(width: number, height: number, draw: (ctx: Ctx) => void) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function labPlate(lines: string[]) {
  return westTexture(256, 96, ctx => {
    ctx.fillStyle = '#142f75';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#aec1cb';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f9fbff';
    ctx.font = lines.length === 1 ? 'bold 73px Arial' : 'bold 34px Georgia';
    lines.forEach((label, i) => ctx.fillText(label, 128, 50 + 38 * (i - (lines.length - 1) / 2), 220));
  });
}

export function indigoPlaster(ctx: Ctx, random: () => number) {
  const fade = ctx.createRadialGradient(315, 182, 32, 340, 199, 475);
  fade.addColorStop(0, '#1656ad');
  fade.addColorStop(.64, '#0c3e93');
  fade.addColorStop(1, '#062563');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 768, 512);
  for (let i = 0; i < 7500; i++) {
    ctx.fillStyle = random() > .55 ? '#79b5e615' : '#091c4a14';
    ctx.fillRect(random() * 768, random() * 512, 1 + random() * 2, 1 + random() * 3);
  }

  // Old chalk lettering, ghosted palm prints and chipped paint along the base.
  ctx.strokeStyle = '#dae4fb39';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(62, 142);
  ctx.bezierCurveTo(115, 43, 280, 52, 341, 94);
  ctx.stroke();
  for (const [x, y, angle, ink] of [
    [51, 165, -.33, '#eeede4'], [57, 212, .21, '#ea6e64'], [48, 264, -.22, '#d86464'],
  ] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = ink;
    for (let j = 0; j < 460; j++) {
      const f = j % 6;
      const dx = f === 5 ? 10 * (random() - .5) : (f - 2) * 5.6;
      const dy = f === 5 ? 1 : -15 + (f - 2) ** 2 * 2;
      ctx.globalAlpha = random() * .85;
      ctx.fillRect(dx + (random() - .5) * (f === 5 ? 13 : 3), dy + 13 * (random() - .5), 2, 2);
    }
    ctx.restore();
  }
  for (const [cx, cy, radius] of [
    [147, 267, 35], [200, 246, 12], [128, 180, 8], [210, 478, 23], [665, 442, 19], [587, 409, 7],
  ]) {
    for (let i = 0; i < 95; i++) {
      const angle = random() * 2 * Math.PI;
      const r = random() ** 2 * radius;
      const x = cx + Math.cos(angle) * r, y = cy + Math.sin(angle) * r * 1.21;
      ctx.fillStyle = r > radius * .5 ? '#b9c9d69a' : random() < .5 ? '#7d725b' : '#ab9b83';
      ctx.fillRect(x, y, 1 + random() * 5, 1 + random() * 7);
    }
  }
  for (let i = 0; i < 1260; i++) {
    const x = random() * 768;
    const y = 508 - random() ** 5 * 220;
    ctx.fillStyle = random() < .6 ? '#dcd6bc5a' : '#06205466';
    ctx.fillRect(x, y, 1 + 6 * random(), 1 + 4 * random());
  }
}

export function mosaic(ctx: Ctx, random: () => number) {
  ctx.fillStyle = '#928f84';
  ctx.fillRect(0, 0, 512, 512);
  for (let v = 0; v < 8; v++) {
    for (let u = 0; u < 8; u++) {
      const shade = Math.floor(213 + random() * 19);
      ctx.fillStyle = 'rgb(' + shade + ',' + (shade + 2) + ',' + (shade - 4) + ')';
      ctx.fillRect(u * 64, v * 64, 62.6, 62.6);
      ctx.fillStyle = '#ffffff44';
      ctx.fillRect(u * 64, v * 64, 62.6, 1.5);
    }
  }
}

// A low-contrast tint on the glazing keeps the frame, transom and handle
// distinguishable even under the canopy without a live reflection pass.
export function courtyardGlass(ctx: Ctx, random: () => number) {
  const tint = ctx.createLinearGradient(0, 0, 48, 512);
  tint.addColorStop(0, '#465053');
  tint.addColorStop(.42, '#253035');
  tint.addColorStop(.59, '#384135');
  tint.addColorStop(.65, '#5a6059');
  tint.addColorStop(1, '#969588');
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#131d24ba';
  ctx.fillRect(6, 0, 21, 512);
  ctx.fillRect(219, 0, 5, 427);
  for (let i = 0; i < 230; i++) {
    ctx.fillStyle = random() > .7 ? '#a4aa8573' : '#16282699';
    ctx.beginPath();
    ctx.ellipse(random() * 256, random() ** 1.6 * 277, 3 + random() * 17, 3 + random() * 9, random() * 5, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.fillStyle = '#fff6d415';
  ctx.beginPath();
  ctx.moveTo(118, 0);
  ctx.lineTo(169, 0);
  ctx.lineTo(97, 512);
  ctx.lineTo(18, 512);
  ctx.fill();
}

export function studentNotices(ctx: Ctx, random: () => number) {
  ctx.fillStyle = '#e9dfc8';
  ctx.fillRect(0, 0, 256, 384);
  const palette = ['#162131', '#a72f2a', '#2468a3', '#e6b441', '#ece7dd'];
  for (let i = 0; i < 23; i++) {
    ctx.save();
    ctx.translate(random() * 256, random() * 384);
    ctx.rotate(random() - .5);
    ctx.fillStyle = palette[i % palette.length];
    ctx.fillRect(-49, -36, 98, 72);
    ctx.fillStyle = i % 5 < 3 ? '#fef6df' : '#22232a';
    ctx.font = 'bold 21px Arial';
    ctx.fillText(['HIMA', 'STUDIO', 'RADIO', 'KAM', 'UNIKOM'][i % 5], -39, 0, 80);
    for (let j = 1; j < 4; j++) ctx.fillRect(-38, 6 * j, 60 + random() * 16, 2.5);
    ctx.restore();
  }
}
