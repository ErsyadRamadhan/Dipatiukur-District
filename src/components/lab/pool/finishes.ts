import * as THREE from 'three';
import { colors } from '../../../lab3d/forklikPool';
import layout from '../../../lab3d/forklikLayout.json';

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

// Only material maps use canvas. Generate them once per visit, never per frame.
export function paint(w: number, h: number, draw: Paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function random(seed: number) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
}

export function felt(red: boolean) {
  return paint(1024, 512, (c, w, h) => {
    const rng = random(28);
    const pixels = c.createImageData(w, h);
    for (let row = 0, i = 0; row < h; row++) {
      const z = row / h;
      for (let col = 0; col < w; col++) {
        const x = col / w;
        const edge = Math.min(x * 1.794, (1 - x) * 1.794, z, 1 - z);
        const light = 1.135 - .72 * ((z - .5) ** 2 + (x - .5) ** 2)
          - .5 * Math.exp(-Math.max(0, edge - .052) * 60);
        const fiber = (rng() + rng() - 1) * 15 + Math.sin(col * .74 + row * 1.6) * 1.8;
        pixels.data[i++] = (red ? 174 : 41) * light + fiber;
        pixels.data[i++] = (red ? 32 : 132) * light + fiber;
        pixels.data[i++] = (red ? 64 : 204) * light + fiber;
        pixels.data[i++] = 255;
      }
    }
    c.putImageData(pixels, 0, 0);
    c.fillStyle = 'rgba(222,255,234,.45)';
    for (const x of [.25, .75]) {
      c.beginPath();
      c.arc(w * x, h / 2, 4, 0, Math.PI * 2);
      c.fill();
    }
  });
}

// One map over the whole floor. The asymmetric daylight wash follows the
// glass walls at the west and south edges of the floor plan.
export function carpet() {
  return paint(1536, 832, (c, w, h) => {
    const rng = random(67);
    const data = c.createImageData(w,h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = x / w, b = y / h;
      const near = Math.min(a, 1-b);
      const daylight = .68 + .45 * Math.exp(-near*5);
      const falloff = 1 - .36 * Math.exp(-Math.min(a,1-a,b,1-b) * 75);
      const grain = (rng()+rng()-1)*23;
      const seam = x % 384 === 0 || y % 416 === 0 ? 5 : 0;
      const u = grain - seam + daylight * falloff * 151;
      data.data[i++] = u-18;
      data.data[i++] = u;
      data.data[i++] = u+1;
      data.data[i++] = 255;
    }
    c.putImageData(data,0,0);
    // Bake soft contact shadows into the carpet, using Blender's floor plan.
    function shadow(x: number, z: number, rx: number, rz: number, opacity: number) {
      c.save();
      c.scale(w/13.97,h/7.55);
      c.translate(x-.061,z-5.985);
      c.scale(rx,rz);
      const g = c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,'rgba(10,16,22,'+opacity+')');
      g.addColorStop(.46,'rgba(10,16,22,'+opacity*.68+')');
      g.addColorStop(1,'rgba(10,16,22,0)');
      c.fillStyle=g;
      c.fillRect(-1,-1,2,2);
      c.restore();
    }
    for (const [x,z] of layout.seats) {
      shadow(x,z,1.26,.63,.69);
      shadow(x+1.162,z,.54,.48,.4);
    }
    for (const [x,z] of layout.pillars) shadow(x,z,.69,.61,.61);
    for (const t of layout.tables) for (const i of [-1,1]) for (const j of [-1,1]) {
      shadow(t.x+i*(t.yaw===90 ? .603 : 1.10),t.z+j*(t.yaw===90 ? 1.10 : .603),.29,.28,.82);
    }
  });
}

// A small studio reflection map gives the rolled metal bright panel lights,
// dark beams and window highlights with no additional scene render.
export function steelFinish() {
  return paint(256,256,(c,w,h) => {
    const g=c.createLinearGradient(0,0,32,h);
    const colors=['#252830','#7f8690','#d9d5c9','#696361','#eceae8','#777978',
      '#363639','#c3c5bf','#585959','#302e2e','#aaa497','#ebe4d4','#5b5b57'];
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    c.fillStyle=g;
    c.fillRect(0,0,w,h);
    for (let i=0;i<9;i++) {
      c.fillStyle='rgba(253,251,240,.24)';
      c.fillRect(6+i*30,93,26,52);
    }
    c.translate(118,54);
    c.rotate(-.19);
    c.shadowBlur=12;
    c.shadowColor='#fff3d8';
    c.fillStyle='#fffef6';
    for (const dy of [-9,2]) c.fillRect(-48,dy,96,7);
  });
}

export function plate(name: string, subline: string) {
  return paint(512,128,(c,w) => {
    c.fillStyle = '#ebeae1';
    c.textAlign = 'center';
    c.font = 'italic bold 80px Arial';
    c.fillText(name,w/2,74);
    c.font = 'italic 31px Georgia';
    c.fillText(subline,w/2,114);
  });
}

export function ballAtlas() {
  return paint(2048, 1024, c => {
    for (let i = 0; i < 16; i++) {
      c.save();
      c.translate((i % 4) * 512, Math.floor(i / 4) * 256);
      printBall(c, i, 512, 256);
      c.restore();
    }
  });
}

function printBall(c: CanvasRenderingContext2D, id: number, w: number, h: number) {
  const ivory = '#fff8de';
  c.fillStyle = id > 8 ? ivory : colors[id];
  c.fillRect(0, 0, w, h);
  if (id > 8) {
    c.fillStyle = colors[id];
    c.fillRect(0, 80, w, 96);
  }
  for (const x of [128, 384]) {
    c.beginPath();
    c.fillStyle = id ? ivory : '#b93220';
    c.arc(x, h / 2, id ? 33 : 4.5, 0, Math.PI * 2);
    c.fill();
    if (!id) continue;
    c.fillStyle = '#13191c';
    c.font = id < 10 ? 'bold 48px Arial' : 'bold 39px Arial';
    c.textAlign = 'center';
    c.fillText(String(id), x, id < 10 ? 145 : 142);
    if (id === 6 || id === 9) c.fillRect(x - 9, 148, 18, 2);
  }
}

export function contactShade() {
  return paint(128, 128, c => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(6,9,8,.94)');
    g.addColorStop(.3, 'rgba(6,9,8,.54)');
    g.addColorStop(.65, 'rgba(6,9,8,.15)');
    g.addColorStop(1, 'rgba(6,9,8,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}


// Printed colour panels behind the tables, inspired by the wall near the lobby.
export function mural() {
  return paint(1024, 768, (c,w,h) => {
    const rng = random(76);
    c.fillStyle = '#172125';
    c.fillRect(0,0,w,h);
    const colours = ['#dc8632','#b13a23','#f5be47','#177c75','#38a68c','#883d2f'];
    for (let i=0;i<120;i++) {
      const x = rng()*w, y = rng()*h;
      c.fillStyle = colours[(rng()*colours.length)|0];
      c.globalAlpha = .28 + rng()*.42;
      c.beginPath();
      c.moveTo(x,y);
      for (let k=0;k<5;k++) c.lineTo(x+rng()*226-113,y+rng()*343-171);
      c.fill();
    }
    c.globalAlpha = 1;
    c.save();
    c.translate(506,333);
    c.rotate(-.43);
    c.fillStyle='#131e23';
    c.beginPath(); c.arc(0,0,155,0,Math.PI*2); c.fill();
    c.fillStyle='#f4ddb1';
    c.beginPath(); c.arc(32,-37,82,0,Math.PI*2); c.fill();
    c.fillStyle='#141e22';
    c.font='bold 151px Arial';
    c.textAlign='center';
    c.fillText('8',32,12);
    c.restore();
    c.fillStyle='#0a1319';
    c.fillRect(0,553,1024,128);
    c.font='italic 900 113px Arial';
    c.textAlign='center';
    c.fillStyle='#edc95e';
    c.fillText('F O R K L I K',w/2,659);
    for (let i=0;i<=w;i+=128) {
      c.fillStyle='#10151c';
      c.fillRect(i,0,10,h);
    }
  });
}
