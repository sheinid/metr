import { Color } from 'three';
import type { ColorRepresentation } from 'three';
import type { InteriorStyle } from '../interior.ts';
import type { Furniture } from '../model.ts';

export type BatchKind = 'box' | 'cylinder' | 'sphere' | 'finish' | 'rounded' | 'fabric' | 'timber' | 'brass';
export type AddSolid = (x: number, bottom: number, z: number, width: number, height: number, depth: number,
                        color: ColorRepresentation, kind?: BatchKind, rotationY?: number, rotationX?: number,
                        rotationZ?: number) => void;

const sides = [-1, 1];
const shade = (color: string, light: number) => new Color(color).multiplyScalar(light);
const porcelain = '#f5f6ef';
const glass = '#253037';

// Координаты в сантиметрах относительно центра предмета. Фасады смотрят вдоль +Z.
function supports(add: AddSolid, style: InteriorStyle, w: number, d: number, height: number) {
  const { id, metal, wood } = style;
  const leg = Math.min(5, w * .07, d * .1);
  if (id === 'deco') {
    add(0, 0, 0, w * .62, 3, d * .6, metal, 'cylinder');
    add(0, 3, 0, w * .35, height - 5, d * .37, wood, 'cylinder');
    add(0, height - 2, 0, w * .38, 2, d * .4, metal, 'cylinder');
  } else if (id === 'japandi') {
    for (const s of sides) add(s * w * .35, 0, 0, leg * 1.8, height, d * .76, wood, 'timber');
  } else {
    for (const s of sides) {
      const x = s * w * .4;
      if (id === 'loft') add(x, 0, 0, leg, 2, d * .76 + leg, metal, 'brass');
      for (const t of sides) {
        const z = t * d * .38;
        if (id === 'scandi') {
          const tilt = Math.min(.17, w * .08 / height);
          // Нижняя точка наклонной ножки должна остаться на полу.
          const length = (height - leg * Math.sin(tilt)) / Math.cos(tilt);
          add(x, (height - length) / 2, z, leg, length, leg, wood, 'cylinder', 0, 0, s * tilt);
        } else if (id === 'loft') add(x, 2, z, leg, height - 2, leg, metal, 'brass');
        else add(x, 0, z, leg, height, leg, wood, id === 'coastal' ? 'cylinder' : 'timber');
      }
    }
  }
}

function seating(item: Furniture, add: AddSolid, style: InteriorStyle) {
  const { width: w, depth: d, color } = item;
  const { id, accent, linen, wood, metal } = style;
  const sofa = item.kind === 'sofa';
  const low = id === 'japandi';
  const deco = id === 'deco';
  const feet = low ? 6 : id === 'scandi' ? 16 : deco ? 9 : 11;
  const seat = low ? 36 : 44;
  const top = low ? 72 : deco ? 94 : id === 'loft' ? 80 : 86;
  const arm = Math.min(id === 'scandi' ? 12 : 18, w * .14);
  const back = Math.min(24, d * .25);
  const inner = w - arm * 2;
  const n = !sofa ? 1 : deco ? 4 : id === 'scandi' ? 3 : 2;
  const panel = inner / n;
  const draped = sofa && (id === 'coastal' || id === 'scandi' || low);
  const throwX = inner * .19, throwWidth = inner * .2;
  const depth = (d - back) * .96;
  const seam = shade(color, .64);
  const stitch = (start: number, end: number) => {
    if (end > start) add((start + end) / 2, seat - 9, (back + depth) / 2, end - start, .8,
      Math.min(.8, d * .006), seam, 'rounded');
  };
  const cover = new Color(color).lerp(new Color(linen), deco ? .014 : .052);

  if (deco) {
    add(0, 0, 0, w * .85, feet, d * .86, metal, 'brass');
  } else supports(add, style, w, d, id === 'loft' ? feet - 2 : feet);
  add(0, feet, 0, w * .985, seat - feet - 14, d * .98, low ? wood : color, low ? 'timber' : 'fabric');
  if (id === 'loft') add(0, feet - 2, 0, w * .96, 2, d * .93, metal, 'brass');
  add(0, seat - 14, (back * .45 - d) / 2, w, top - seat + 6, back * .45, color, 'fabric');
  for (const s of sides) {
    const x = s * (w - arm) / 2;
    const h = low ? 24 : id === 'coastal' ? 31 : 35;
    const frame = low || id === 'coastal';
    add(x, seat - 14, back * .23, arm, h, d - back * .46, frame ? wood : color, frame ? 'timber' : 'fabric');
    if (deco) {
      const length = d - back * .5;
      add(x, seat + h - 14 - length / 2, back * .23, arm, length, arm, color, 'cylinder', 0, Math.PI / 2);
    } else {
      add(x, seat + h - 14, back * .23, arm * .98, frame ? 4 : 3, d - back * .49,
        frame ? color : id === 'loft' ? wood : cover, id === 'loft' ? 'timber' : 'fabric');
    }
  }
  for (let i = 0; i < n; i++) {
    const x = panel * (i + .5 - n / 2);
    add(x, seat - 14, back / 2, panel * .985, 14, depth, cover, 'fabric');
    // Под свисающей тканью канта нет, в том числе у скруглённых краёв пледа.
    const start = x - panel * .4, end = x + panel * .4;
    if (draped) {
      stitch(start, Math.min(end, throwX - throwWidth * .53));
      stitch(Math.max(start, throwX + throwWidth * .53), end);
    } else stitch(start, end);
    const rise = deco ? (n - Math.abs(2 * i + 1 - n)) * 2 : 0;
    add(x, seat - 12, -d / 2 + back * .75, panel * .98, top - seat + 12 + rise, back * .76,
      color, 'fabric', 0, -Math.min(.11, back * .45 / (top - seat + 12 + rise)));
  }

  const size = Math.min(38, inner * (sofa ? .39 : .57), d * .4);
  for (const s of sofa ? sides : [1]) {
    const x = sofa ? s * (inner / 2 - size * .62) : 0;
    const z = -d / 2 + back * 1.1 + size * .24;
    const fabric = s < 0 || !sofa ? linen : accent;
    if (deco && s > 0) {
      add(x, seat + size * .235, z, size, size * .47, size, fabric, 'cylinder', 0, Math.PI / 2);
      add(x, seat + size * .41, z + size * .24, size * .12, size * .12, size * .07, metal, 'sphere');
    } else {
      add(x, seat - size * .03, z, size, size * .95, size * .45, fabric, 'fabric', s * .23, -.22, -s * .15);
    }
  }
  if (sofa && inner > size * 3 && (id === 'original' || id === 'loft')) {
    add(-inner / 2 + size * .99, seat - size * .035, -d / 2 + back * 1.1 + size * .67,
      size * 1.04, size * .59, size * .4, id === 'loft' ? wood : style.fabric, 'fabric', -.18, -.28, .09);
  }
  if (draped) {
    add(throwX, seat - .4, d * .232, throwWidth, 2.4, d * .534, linen, 'fabric');
    add(throwX, seat - 22, d * .49, throwWidth * .99, 23.8, d * .02, linen, 'fabric');
    for (const offset of [.08, .125]) add(throwX, seat + 2, d * offset, throwWidth * .96, .35, d * .022, accent);
  }
}

function bed(item: Furniture, add: AddSolid, style: InteriorStyle) {
  const { width: w, depth: d, color } = item;
  const { id, wood, linen, metal, accent } = style;
  const low = id === 'japandi';
  const base = low ? 17 : 29;
  const top = base + 21;
  const feet = low ? 6 : 12;
  const height = low ? 77 : id === 'deco' ? 113 : 97;
  const frame = id === 'loft' ? metal : wood;
  supports(add, style, w, d * .9, feet);
  add(0, feet, d * .03, w, base - feet, d * .94, frame, id === 'loft' ? 'brass' : 'timber');
  add(0, feet, -d * .47, w, height - feet, d * .06, frame, 'timber');
  const panels = id === 'deco' ? 7 : low ? 4 : id === 'coastal' ? 9 : id === 'loft' ? 3 : 2;
  for (let i = 0; i < panels; i++) {
    const x = (i + .5 - panels / 2) * w * .94 / panels;
    const rise = id === 'deco' ? 12 - Math.abs(i - 3) * 5 : -5;
    add(x, top, -d * .43, w * .91 / panels, height - top + rise, d * .03,
      id === 'coastal' ? linen : low ? wood : color, low ? 'timber' : 'fabric');
  }
  if (id === 'deco' || id === 'loft') add(0, top + .8, -d * .414, w * .94, 2, d * .01, metal, 'brass');
  add(0, base, d * .024, w * .945, 21, d * .92, linen, 'fabric');
  for (const s of sides) {
    add(s * w * .225, top - 1, -d * .325, w * .405, 13, d * .17, porcelain, 'fabric',
      s * Math.min(.055, d * .035 / w, w * .3 / d), -Math.min(.11, d * .002, 44 / d));
  }
  add(0, top, d * .135, w * .96, 9, d * .69, color, 'fabric');
  add(0, top + 8, -d * .158, w * .95, 4, d * .095, new Color(color).lerp(new Color(linen), .24), 'fabric');
  add(0, top + 9, d * .304, w * .973, 3, d * .145, accent, 'fabric');
  for (const s of sides) {
    add(s * w * .484, top - 9, d * .304, w * .018, 20, d * .143, accent, 'fabric');
    add(0, top + 12, d * (.304 + s * .045), w * .954, .4, d * .009, linen);
  }
}

function books(add: AddSolid, style: InteriorStyle, x: number, y: number, z: number, size: number) {
  add(x, y, z, size, size * .12, size * .72, style.accent);
  add(x, y + size * .02, z + size * .04, size * .97, size * .08, size * .66, style.linen);
  add(x, y + size * .12, z, size * .84, size * .095, size * .64, style.metal, 'box', .19);
  add(x, y + size * .215, z, size * .78, size * .06, size * .59, style.linen, 'box', .2);
}

// Вытянутый эллипсоид растёт от стебля. Сначала наклоняем его, затем поворачиваем вокруг Y.
function leaf(add: AddSolid, x: number, y: number, z: number, length: number, breadth: number,
              yaw: number, tilt: number, color: ColorRepresentation) {
  const reach = length / 2 * Math.sin(tilt);
  add(x + reach * Math.cos(yaw), y + length / 2 * (Math.cos(tilt) - 1), z - reach * Math.sin(yaw),
    breadth * .24, length, breadth, color, 'sphere', yaw, 0, -tilt);
}

function vase(add: AddSolid, style: InteriorStyle, x: number, y: number, z: number, size: number, sprig = false) {
  const round = style.id !== 'loft' && style.id !== 'scandi';
  const glaze = style.id === 'coastal' ? style.accent : style.stone;
  add(x, y, z, size * .51, size * .16, size * .51, glaze, 'cylinder');
  add(x, y + size * .055, z, size, size * .99, size, glaze, round ? 'sphere' : 'cylinder');
  add(x, y + size * .9, z, size * .46, size * .45, size * .46, glaze, 'cylinder');
  add(x, y + size * 1.35, z, size * .36, size * .015, size * .36, style.metal, 'cylinder');
  if (sprig) {
    add(x, y + size * 1.36, z, size * .045, size * .97, size * .045, '#536348', 'cylinder');
    for (let i = 0; i < 4; i++) {
      leaf(add, x, y + size * (1.55 + i * .24), z, size * .94, size * .33, i * 2.8, 1.2 - i * .25,
        i % 2 ? '#829667' : '#496949');
    }
  }
}

function dining(item: Furniture, add: AddSolid, style: InteriorStyle) {
  const { width: w, depth: d } = item;
  const { id, fabric, linen, metal, wood } = style;
  // Габариты стульев повторяют FurnitureGlyph. Выступ 0.6 × 25 см меньше радиуса пешехода.
  const cw = Math.min(36, w * .35), cd = Math.min(25, d * .35);
  const post = Math.min(3.2, cw * .12, cd * .16);
  const frame = id === 'loft' || id === 'deco' ? metal : wood;
  const plate = 2 * Math.min(11, d * .13, w * .1);
  for (const s of sides) for (const t of sides) {
    const x = t * w / 4, z = s * (d / 2 + cd * .1);
    const rear = z + s * (cd / 2 - post * .7);
    const back = id === 'japandi' ? 74 : id === 'deco' ? 91 : 84;
    for (const side of sides) {
      const px = x + side * cw * .39;
      add(px, 0, rear, post, back - 3, post, frame, frame === metal ? 'brass' : 'timber');
      add(px, 0, z - s * cd * .37, post, 41, post, frame, frame === metal ? 'brass' : 'timber');
    }
    add(x, 41, z, cw, 5, cd, fabric, 'fabric');
    const rail = id === 'scandi' || id === 'japandi';
    add(x, back - (rail ? 9 : 20), rear - s * post * .46, cw * .98, rail ? 9 : 20, post * 1.75,
      rail ? wood : fabric, rail ? 'timber' : 'fabric');
    add(x, 75, s * d * .29, plate, 1.2, plate, linen, 'cylinder');
  }
  vase(add, style, 0, 75, 0, Math.min(16, w * .17, d * .17));
}

function lamp(add: AddSolid, style: InteriorStyle, size: number, y: number, h: number, color: string) {
  const { id, metal, wood } = style;
  const shadeHeight = Math.min(size * .82, h * .49);
  const post = h - shadeHeight;
  const globe = id === 'japandi' || id === 'deco';
  add(0, y, 0, size * .72, 3, size * .72, id === 'japandi' ? wood : metal, 'cylinder');
  if (id === 'scandi') {
    for (const s of sides) {
      const tilt = Math.atan(Math.min(size * .28, post * .3) / post);
      const leg = Math.min(size * .065, 4);
      const length = post / Math.cos(tilt);
      add(s * post * Math.tan(tilt) / 2, y + (post - length) / 2 + 1, 0, leg, length, leg, wood, 'timber', 0, 0, s * tilt);
    }
  } else add(0, y + 3, 0, size * .075, post - 1, size * .075, metal, 'cylinder');
  const drum = size * (id === 'coastal' ? .97 : 1);
  add(0, y + post, 0, drum, shadeHeight, drum, color, globe ? 'sphere' : 'cylinder');
  if (id === 'loft') {
    add(0, y + h, 0, size * .57, shadeHeight * .2, size * .57, metal, 'cylinder');
  } else if (id === 'deco') {
    add(0, y + post - 1, 0, size * .58, shadeHeight * .17, size * .58, metal, 'cylinder');
  } else if (id === 'coastal' || id === 'japandi') {
    for (const s of sides) {
      const ring = globe ? size * .87 : size;
      add(0, y + post + shadeHeight * (.47 + s * (globe ? .29 : .4)), 0,
        ring, shadeHeight * .06, ring, globe ? wood : style.linen, 'cylinder');
    }
  }
}

function screen(add: AddSolid, x: number, y: number, z: number, w: number, d: number) {
  const h = w * 9 / 16;
  const rim = Math.min(1.6, w * .014);
  add(x, y, z, w * .36, 1.7, d * .72, glass, 'rounded');
  add(x, y + 1.7, z, w * .085, 7, d * .16, '#414748', 'brass');
  add(x, y + 8, z, w, h, d * .13, '#171d22', 'rounded');
  add(x, y + 8 + rim, z + d * .066, w - rim * 2, h - rim * 2, d * .018, '#2b3b44');
}

function table(item: Furniture, add: AddSolid, style: InteriorStyle) {
  const { kind, width: w, depth: d, color } = item;
  const { id, wood, metal, linen } = style;
  const coffee = kind === 'table';
  if (coffee && w <= 55 && d <= 60) {
    supports(add, style, w, d, 12);
    add(0, 12, 0, w * .96, 35, d * .92, color, 'timber');
    add(0, 26, d * .47, w * .9, 18, d * .035, shade(color, .86), 'timber');
    add(0, 36, d * .49, w * .29, 1.5, d * .02, metal, 'brass');
    add(0, 47, 0, w, 3, d, color, 'timber');
    lamp(add, style, Math.min(24, w * .6, d * .6), 50, 36, linen);
    return;
  }
  const top = coffee ? (id === 'japandi' ? 34 : 44) : 75;
  const edge = id === 'japandi' ? 6 : id === 'scandi' ? 3 : 4;
  const oval = coffee && (id === 'deco' || id === 'coastal');
  supports(add, style, oval ? w * .83 : w, kind === 'dining' || oval ? d * .7 : d, top - edge);
  add(0, top - edge, 0, w, edge, d, color, oval ? 'cylinder' : id === 'scandi' ? 'rounded' : 'timber');
  if (coffee && id === 'coastal') add(0, 12, 0, w * .83, 3, d * .61, wood, 'timber');
  if (kind === 'dining') dining(item, add, style);
  else if (coffee) {
    books(add, style, -w * .17, top, d * .02, Math.min(30, w * .27, d * .57));
    vase(add, style, w * .18, top, -d * .04, Math.min(17, w * .16, d * .25), true);
  } else {
    screen(add, 0, top, -d * .24, Math.min(58, w * .45), d * .39);
    add(0, top, d * .14, Math.min(w * .36, 40), 1.4, d * .2, linen, 'rounded');
    add(w * .26, top, d * .14, Math.min(w * .08, 7), 3.2, d * .17, metal, 'sphere');
    books(add, style, -w * .34, top, d * .02, Math.min(22, w * .18, d * .5));
  }
}

function cabinet(item: Furniture, add: AddSolid, style: InteriorStyle) {
  const { width: w, depth: d, color } = item;
  const { id, metal, wood } = style;
  const tv = /(?:^|[\s-])(?:тв|tv)(?=$|[\s-])|телевиз/i.test(item.name);
  if (d < 42 || tv) {
    supports(add, style, w, d, 12);
    add(0, 12, 0, w, 4, d, color, 'timber');
    add(0, 54, 0, w, 4, d, color, 'timber');
    add(0, 16, -d * .465, w * .38, 38, d * .05, shade(wood, .36), 'timber');
    add(0, 34, 0, w * .38, 2, d * .88, color, 'timber');
    for (const s of sides) {
      add(s * w * .34, 16, -d * .02, w * .3, 38, d * .935, color, 'timber');
      add(s * w * .34, 17, d * .46, w * .292, 36, d * .035, shade(color, .83), 'timber');
      add(s * w * .23, 30, d * .485, w * .016, 10, d * .026, metal, 'brass');
    }
    books(add, style, -w * .035, 16, d * .07, Math.min(31, w * .24, d * .74));
    add(0, 36, d * .05, w * .28, 6, d * .64, glass, 'rounded');
    if (tv) screen(add, 0, 58, -d * .1, Math.min(144, w * .69), d * .8);
    else books(add, style, -w * .18, 58, 0, Math.min(31, w * .36, d * .75));
    vase(add, style, w * .41, 58, 0, Math.min(15, w * .12, d * .61));
    return;
  }
  const panels = Math.min(6, Math.max(1, Math.round(w / 60)));
  const width = w / panels;
  add(0, 0, 0, w * .93, 7, d * .85, shade(color, .47), 'timber');
  add(0, 7, -d * .045, w, 205, d * .91, shade(color, .69), 'timber');
  add(0, 212, 0, w, 3, d, color, 'timber');
  for (let i = 0; i < panels; i++) {
    const x = width * (i + .5 - panels / 2);
    const side = i % 2 ? -1 : 1;
    const inset = id === 'coastal' || id === 'deco';
    add(x, 8, d * .435, width * .983, 203, d * .05, color, 'timber');
    if (inset) add(x, 21, d * .466, width * .79, 177, d * .016, shade(color, .85), 'timber');
    if (id === 'japandi' || id === 'loft') {
      add(x, id === 'japandi' ? 77 : 163, d * .466, width * .98, 3, d * .015, metal, 'brass');
    }
    const pull = id === 'deco' ? 89 : id === 'scandi' ? 16 : id === 'loft' ? 49 : 32;
    add(x + side * width * .416, 106 - pull / 2, d * .48, Math.min(2.5, width * .05), pull, d * .04,
      id === 'japandi' ? wood : metal, id === 'japandi' ? 'timber' : 'brass');
  }
}

function shelf(item: Furniture, add: AddSolid, style: InteriorStyle) {
  const { width: w, depth: d, color } = item;
  const { id, wood, linen, accent, metal, fabric } = style;
  const side = Math.min(w * .07, 3);
  const open = id === 'loft' || id === 'deco';
  for (const s of sides) {
    const x = s * (w - side) / 2;
    if (open) {
      for (const t of sides) add(x, 0, t * d * .41, side, 155, d * .1, metal, 'brass');
    } else add(x, 0, 0, side, 155, d, color, 'timber');
  }
  for (const y of [6, 43, 80, 117, 152]) add(0, y, 0, w - side * 2, 3, d, color, 'timber');
  const book = Math.min(6, w * .071);
  const covers = [accent, linen, wood, fabric, metal, linen];
  for (const s of sides) {
    const y = s < 0 ? 83 : 120;
    for (let i = 0; i < covers.length; i++) {
      add(s * (w * .415 - book * (i + .5)), y, d * .06, book * .96, 20 + i * 7 % 11,
        d * (.61 + i % 3 * .04), covers[i]);
    }
  }
  add(-w * .19, 9, 0, w * .46, 26, d * .88, fabric, 'fabric');
  add(-w * .19, 25, d * .44, w * .13, 3, d * .01, metal, 'brass');
  if (id === 'japandi') {
    for (const [x, y] of [[.11, 9], [-.07, 46], [.13, 83]]) add(x * w, y, 0, side, 34, d * .98, color, 'timber');
  }
  if (id === 'coastal') {
    add(w * .24, 9, 0, w * .36, 22, d * .87, wood, 'timber');
    add(w * .24, 25, d * .436, w * .13, 3, d * .012, metal, 'brass');
  }
  books(add, style, w * .235, 46, 0, Math.min(31, w * .33, d * .95));
  vase(add, style, -w * .25, 120, 0, Math.min(20, w * .29, d * .83));
  vase(add, style, w * .29, 83, 0, Math.min(12, w * .18, d * .66));
  if (id === 'scandi' || id === 'deco') vase(add, style, -w * .23, 155, 0, Math.min(16, w * .24, d * .42), true);
}

function tap(add: AddSolid, style: InteriorStyle, x: number, y: number, z: number, reach: number, width: number) {
  const { id, metal } = style;
  const round = id === 'coastal' || id === 'original' || id === 'scandi';
  const pipe = Math.min(3, reach * .28, width * .16);
  const height = id === 'loft' ? 24 : id === 'deco' ? 21 : id === 'scandi' ? 20 : 18;
  add(x, y, z, pipe, height, pipe, metal, round ? 'cylinder' : 'brass');
  add(x, y + height, z + reach / 2, pipe, pipe, reach + pipe, metal, 'brass');
  add(x, y + height - 4, z + reach, pipe, 4, pipe, metal, round ? 'cylinder' : 'brass');
}

function kitchen(item: Furniture, add: AddSolid, style: InteriorStyle) {
  const { width: w, depth: d, color } = item;
  const { id, stone, metal, wood } = style;
  const n = Math.min(8, Math.max(1, Math.round(w / 58)));
  const panel = w / n;
  const high = id === 'japandi' || id === 'scandi';
  const slab = id === 'loft' ? 6 : id === 'deco' ? 3 : 4;
  add(0, 0, 0, w * .97, 9, d * .82, shade(color, .4), 'timber');
  add(0, 9, -d * .046, w * .994, 81 - slab, d * .884, shade(color, .66), 'timber');
  for (let i = 0; i < n; i++) {
    const x = panel * (i + .5 - n / 2);
    const oven = w > 100 && i === Math.floor(n * .73);
    const rows = oven ? 1 : (i % 3 === 1 ? 3 : 1);
    const height = (80 - slab) / rows;
    for (let j = 0; j < rows; j++) {
      const y = 9 + j * height;
      add(x, y, d * .426, panel * .977, height - 1, d * .06, oven ? glass : color, high ? 'timber' : 'box');
      if (id === 'coastal' && !oven) {
        add(x, y + 4, d * .46, panel * .8, height - 8, d * .01, shade(color, .82), 'timber');
      }
      add(x, y + height - (high ? 3 : 8), d * .476, panel * (high ? .92 : .49), 2.4, d * .04,
        high ? wood : oven ? '#acaea8' : metal, high ? 'timber' : 'brass');
    }
    if (oven) {
      add(x, 20, d * .46, panel * .83, 43, d * .013, '#121b22', 'rounded');
      for (const s of sides) add(x + s * panel * .32, 73, d * .47, panel * .083, 5, d * .05, stone, 'sphere');
    }
  }
  // Столешницу собираем вокруг чаши, чтобы стенки мойки были видны под углом.
  const sink = Math.min(45, w * .27), sx = -w * .27;
  const left = sx - sink / 2, right = sx + sink / 2;
  add((left - w / 2) / 2, 90 - slab, 0, left + w / 2, slab, d, stone);
  add((right + w / 2) / 2, 90 - slab, 0, w / 2 - right, slab, d, stone);
  add(sx, 90 - slab, -d * .405, sink, slab, d * .19, stone);
  add(sx, 90 - slab, d * .38, sink, slab, d * .24, stone);
  add(sx, 90 - slab, -d * .025, sink, .6, d * .57, '#8e9e9c', 'rounded');
  add(sx, 90.6 - slab, 0, Math.min(sink * .13, d * .1), .3, Math.min(sink * .13, d * .1), metal, 'cylinder');
  tap(add, style, sx, 90, -d * .382, d * .288, sink);
  if (w > 100) {
    const hob = Math.min(52, w * .24);
    const burner = Math.min(d * .23, hob * .28);
    add(w * .23, 90, -d * .025, hob, 1, d * .65, glass, 'rounded');
    for (const s of sides) for (const t of sides) {
      const x = w * .23 + hob * s * .24, z = d * (t * .16 - .025);
      add(x, 91, z, burner, .3, burner, '#969e9c', 'cylinder');
      add(x, 91.3, z, burner * .85, .2, burner * .85, glass, 'cylinder');
    }
    const board = Math.min(w * .18, d * .49, 37);
    add(0, 90, -d * .14, board, 2, board * .73, wood, 'timber');
    for (const s of sides) {
      const x = s * board * .2, height = s === 1 ? 15 : 10;
      add(x, 92, -d * .14, board * .31, height, board * .31, s === 1 ? style.accent : style.linen, 'cylinder');
      add(x, 92 + height, -d * .14, board * .32, 2, board * .32, wood, 'cylinder');
    }
  }
}

function plant(item: Furniture, add: AddSolid, style: InteriorStyle) {
  const { id, metal, wood, stone, accent } = style;
  const span = Math.min(78, item.width, item.depth);
  const height = span * (id === 'japandi' ? .48 : id === 'loft' ? .78 : .62);
  const pot = span * .55;
  const round = id === 'japandi' || id === 'deco';
  const clay = id === 'loft' ? metal : id === 'coastal' ? accent : id === 'original' ? '#b0704b' : stone;
  add(0, 0, 0, pot * .74, height * .24, pot * .74, id === 'deco' ? metal : wood, 'cylinder');
  add(0, height * .13, 0, pot, height * .87, pot, clay, round ? 'sphere' : 'cylinder');
  const mouth = round ? pot * .8 : pot * 1.07;
  add(0, height * .84, 0, mouth, height * .18, mouth, id === 'deco' ? metal : clay, 'cylinder');
  if (id === 'coastal') add(0, height * .64, 0, pot * 1.02, height * .09, pot * 1.02, style.linen, 'cylinder');
  add(0, height * 1.02, 0, mouth * .86, span * .012, mouth * .86, '#493d2d', 'cylinder');

  const trunk = span * (id === 'scandi' ? 1.54 : id === 'japandi' ? 1.14 : 1.42);
  const colors = [shade(item.color, .52), item.color, shade(item.color, .8), shade(item.color, .36)];
  for (const [offset, rise, count] of [[.045, trunk, 10], [-.105, trunk * .66, 6]]) {
    const x = span * offset;
    add(x, height * 1.03, 0, span * .038, rise, span * .038, '#53603e', 'cylinder');
    for (let i = 0; i < count; i++) {
      const level = i / (count - 1);
      const tilt = 1.3 - level * .77 + Math.sin(i * 2.7) * .12;
      const length = Math.min(span * .81, span * (.46 - Math.abs(offset)) / Math.sin(tilt));
      leaf(add, x, height * 1.03 + rise * (.2 + level * .8), 0,
        length, span * (.3 + i % 3 * .043), i * 2.4 + offset * 14, tilt, colors[i % 4]);
    }
  }
}

export function furnish(item: Furniture, add: AddSolid, style: InteriorStyle): void {
  const { width: w, depth: d, color } = item;
  const { id, metal, stone } = style;
  switch (item.kind) {
    case 'sofa': case 'chair': return seating(item, add, style);
    case 'bed': return bed(item, add, style);
    case 'table': case 'desk': case 'dining': return table(item, add, style);
    case 'wardrobe': return cabinet(item, add, style);
    case 'shelf': return shelf(item, add, style);
    case 'plant': return plant(item, add, style);
    case 'lamp': return lamp(add, style, Math.min(w, d), 0, 156, color);
    case 'kitchen': return kitchen(item, add, style);
    case 'fridge': {
      const split = id === 'deco' ? 114 : id === 'coastal' ? 121 : id === 'loft' ? 58 : id === 'japandi' ? 72 : 66;
      const round = id === 'coastal' || id === 'deco';
      add(0, 0, -d * .052, w, 176, d * .896, shade(color, .79), round ? 'rounded' : 'box');
      for (const [bottom, height] of [[4, split - 5], [split + 1, 175 - split]]) {
        add(0, bottom, d * .435, w * .99, height, d * .078, color, round ? 'rounded' : 'box');
        const bar = id === 'japandi' || id === 'scandi';
        add(bar ? 0 : w * .36, split + (bottom === 4 ? (bar ? -6 : -31) : 5), d * .487,
          w * (bar ? .84 : .05), bar ? 2 : 26, d * .026, metal, 'brass');
      }
      if (round) add(-w * .27, 154, d * .476, w * .18, 3, d * .012, metal, 'brass');
      break;
    }
    case 'bath': {
      const rim = id === 'deco' ? .12 : id === 'loft' ? .07 : .1;
      if (id === 'coastal') supports(add, style, w, d, 8);
      else add(0, 0, 0, w * .88, 8, d * .91, stone, id === 'scandi' ? 'timber' : 'rounded');
      add(0, 8, 0, w * .99, 15, d * .994, color, 'rounded');
      for (const s of sides) {
        add(s * w * (1 - rim) / 2, 22, 0, w * rim, 34, d, color, 'rounded');
        add(0, 22, s * d * .47, w * (1 - rim * 2), 34, d * .06, color, 'rounded');
      }
      add(0, 23, 0, w * (1 - rim * 2), 2, d * .88, porcelain, 'rounded');
      add(0, 25, -d * .35, w * .085, .7, d * .038, metal, 'cylinder');
      tap(add, style, 0, 56, -d * .47, d * .125, w);
      break;
    }
    case 'sink': {
      const counter = id === 'japandi' ? 72 : 77;
      supports(add, style, w, d, 17);
      add(0, 17, -d * .02, w * .94, counter - 17, d * .88, color, 'timber');
      for (const y of [20, 46]) {
        add(0, y, d * .44, w * .88, 24, d * .04, color, 'timber');
        add(0, y + 17, d * .475, w * .32, 2, d * .03, metal, 'brass');
      }
      add(0, counter, 0, w, 4, d, stone, 'rounded');
      add(0, counter + 4, d * .07, w * .72, 10, d * .63, color, id === 'loft' ? 'rounded' : 'cylinder');
      add(0, counter + 14, d * .07, w * .63, .7, d * .54, '#d6e2de', 'cylinder');
      add(0, counter + 14.7, d * .07, w * .09, .4, d * .09, metal, 'cylinder');
      tap(add, style, 0, counter + 4, -d * .35, d * .27, w);
      break;
    }
    case 'toilet': {
      const square = id === 'loft' || id === 'japandi';
      const tank = id === 'deco' ? 87 : id === 'japandi' ? 68 : square ? 74 : 79;
      add(0, 0, d * .04, w * .6, 32, d * .56, color, square ? 'rounded' : 'cylinder');
      add(0, 22, d * .11, w * .94, 21, d * .72, color, square ? 'rounded' : 'sphere');
      add(0, 40, d * .12, w * .9, 3.5, d * .69, porcelain, square ? 'rounded' : 'cylinder');
      add(0, 43.5, d * .12, w * .57, .5, d * .45, '#c7d7d4', square ? 'rounded' : 'cylinder');
      add(0, 20, -d * .36, w, tank - 20, d * .28, color, id === 'coastal' ? 'cylinder' : 'rounded');
      add(0, tank, -d * .36, w, 3, d * .28, color, id === 'coastal' ? 'cylinder' : 'rounded');
      if (id === 'scandi') {
        for (const s of sides) add(s * w * .056, tank + 3, -d * .36, w * .1, 1, d * .073, metal, 'brass');
      } else add(0, tank + 3, -d * .36, w * .16, 1, d * .09, metal, 'cylinder');
      break;
    }
  }
}
