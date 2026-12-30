import type { LiftButton } from '../../../lab3d/ForklikLift';
import type { ForklikFloor } from '../../../lab3d/forklikFloors';

type Context = CanvasRenderingContext2D;

function steel(c: Context, size: number, colors: string[]) {
  const gradient = c.createLinearGradient(0, 0, size, 0);
  colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
  return gradient;
}

// Up and down arrows are separate lamps. Keep the same order on both sides
// of the car, including the reversed mesh above the inside of the doors.
function lamp(c: Context, x: number, up: boolean, active: boolean) {
  c.save();
  c.translate(x, 96);
  c.scale(1, up ? 1 : -1);
  c.beginPath();
  c.moveTo(0, -52);
  c.lineTo(45, 53);
  c.lineTo(0, 28);
  c.lineTo(-45, 53);
  c.closePath();
  c.lineWidth = 4;
  c.lineJoin = 'round';
  c.strokeStyle = '#433e3f';
  c.stroke();
  c.fillStyle = active ? '#ff2447' : '#fffefa';
  if (active) {
    c.shadowBlur = 9;
    c.shadowColor = '#ff102f88';
  }
  c.fill();
  c.restore();
}

const segments: Record<ForklikFloor, string> = { 1:'bc', 2:'abdeg', 3:'abcdg', 4:'bcfg' };

function digit(c: Context, floor: ForklikFloor) {
  c.save();
  c.translate(floor === 1 ? 263 : 288, 96);
  c.transform(1, 0, -.12, 1, 0, 0);
  function segment(id: string, x: number, y: number, vertical = false) {
    c.save();
    c.translate(x, y);
    if (vertical) c.rotate(Math.PI / 2);
    const half = vertical ? 21 : 24;
    c.beginPath();
    c.moveTo(-half, 0);
    c.lineTo(-half + 5, -4.6);
    c.lineTo(half - 5, -4.6);
    c.lineTo(half, 0);
    c.lineTo(half - 5, 4.6);
    c.lineTo(-half + 5, 4.6);
    c.closePath();
    const lit = segments[floor].includes(id);
    c.fillStyle = lit ? '#ff2949' : '#210d12';
    if (lit) {
      c.shadowBlur = 6;
      c.shadowColor = '#ff0b35ad';
    }
    c.fill();
    c.restore();
  }
  segment('a', 0, -44);
  segment('b', 25, -22, true);
  segment('c', 25, 22, true);
  segment('d', 0, 44);
  segment('e', -25, 22, true);
  segment('f', -25, -22, true);
  segment('g', 0, 0);
  c.restore();
}

// Draw once per floor/direction change into one shared texture.
export function drawIndicator(c: Context, floor: ForklikFloor, direction: number) {
  c.fillStyle = steel(c, 576, ['#777270','#e2dfdc','#aaa4a2','#cec9c5','#827c79']);
  c.fillRect(0, 0, 576, 192);
  for (let i=0; i<640; i++) {
    c.fillStyle = i%3 ? '#2f1d190b' : '#ffffff1a';
    c.fillRect(i*197%644-68, i*73%192, 75+i%91, 1);
  }
  c.fillStyle = '#f1eee5';
  c.fillRect(0, 0, 576, 2);
  c.fillStyle = '#514c4a';
  c.fillRect(0, 190, 576, 2);
  c.beginPath();
  c.roundRect(208, 39, 160, 114, 8);
  c.lineWidth = 3;
  c.strokeStyle = '#6a6261';
  c.stroke();
  c.fillStyle = '#080608';
  c.fill();
  lamp(c, 112, true, direction > 0);
  lamp(c, 464, false, direction < 0);
  digit(c, floor);
}

export function drawKey(c: Context, label: LiftButton | 'call', level: ForklikFloor, active: boolean) {
  function disc(radius: number, fill: string | CanvasGradient) {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(64, 64, radius, 0, 2*Math.PI);
    c.fill();
  }
  c.fillStyle = '#18191c';
  c.fillRect(0, 0, 128, 128);
  disc(60, active ? '#ff1a35' : '#868589');
  disc(53, '#3a3839');
  disc(51, steel(c, 128, ['#797979','#d2d1cb','#fffefa','#bdbcb9','#8e8b89']));
  c.save();
  c.translate(64, 64);
  c.fillStyle = active ? '#b40821' : '#16181b';
  function triangle(x: number, sign: number) {
    c.beginPath();
    c.moveTo(x+sign*12, 0);
    c.lineTo(x-sign*11, -23);
    c.lineTo(x-sign*11, 23);
    c.fill();
  }
  if (typeof label === 'number') {
    c.font = 'bold 71px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(label), 0, 4);
  } else if (label === 'call') {
    c.rotate(Math.PI/2);
    if (level < 4) triangle(level === 1 ? 0 : -16, -1);
    if (level > 1) triangle(level === 4 ? 0 : 16, 1);
  } else {
    c.fillRect(-2, -26, 4, 52);
    const dir = label === 'open' ? 1 : -1;
    triangle(-20, -dir);
    triangle(20, dir);
  }
  c.restore();
}
