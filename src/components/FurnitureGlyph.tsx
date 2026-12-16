import type { Furniture } from '../model';
import { furnitureColor } from '../interior';
import type { InteriorStyle } from '../interior';

export function FurnitureGlyph({ item, style }: { item: Furniture; style: InteriorStyle }) {
  const { width: w, depth: h } = item, x = -w / 2, y = -h / 2;
  const fill = furnitureColor(style, item);
  const stroke = style.id === 'original' ? '#665f53' : style.planWall;
  const common = { stroke, strokeWidth: 1.5, fill, strokeLinejoin: 'round' as const };
  const accent = style.accent;
  const linen = style.linen;
  const radius = Math.min(w, h) * (style.id === 'loft' ? .025 : style.id === 'deco' ? .24 : .105);
  const side = Math.min(w, h);
  const small = Math.min(1, side / 32);
  let shape;
  switch (item.kind) {
    case 'sofa': case 'chair': {
      const arm = Math.min(18, w * .14), back = Math.min(20, h * .22);
      const n = item.kind === 'chair' ? 1 : style.id === 'deco' ? 4 : style.id === 'scandi' ? 3 : 2;
      const seat = (w - 2 * arm) / n;
      const pillow = Math.min(h * .31, seat * .62);
      shape = <>
        <rect x={x} y={y} width={w} height={h} rx={radius} {...common} />
        {Array.from({ length: n }, (_, i) => <g key={i}>
          <rect x={x + arm + seat * (i + .012)} y={y + back} width={seat * .976} height={(h - back) * .96}
            rx={radius * .55} stroke={stroke} strokeWidth={1} fill="#ffffff" fillOpacity={.13} />
          <rect x={x + arm + seat * (i + .022)} y={y + back * .22} width={seat * .956} height={back * .86}
            rx={radius * .5} stroke={stroke} strokeWidth={.9} fill={fill} />
        </g>)}
        {item.kind === 'sofa' && [-1, 1].map(s => (
          <g key={s} transform={`translate(${s * (w / 2 - arm - pillow * .64)} ${y + back + pillow * .42}) rotate(${s * 18})`}>
            <rect x={-pillow / 2} y={-pillow / 2} width={pillow} height={pillow} rx={pillow * .18}
              fill={s > 0 ? accent : linen} stroke={stroke} strokeWidth={.8} />
            <path d={`M${-pillow * .35} ${pillow * .17}h${pillow * .7}`} stroke={stroke} opacity={.45} />
          </g>
        ))}
      </>;
      break;
    }
    case 'bed':
      shape = <>
        <rect x={x} y={y} width={w} height={h} rx={radius * .4} {...common} fill={style.wood} />
        <rect x={x * .94} y={y * .91} width={w * .94} height={h * .93} rx={radius * .36} fill={linen} stroke={stroke} />
        <rect x={x * .96} y={y + h * .29} width={w * .96} height={h * .69} rx={radius * .28} {...common} />
        <rect x={x * .95} y={y + h * .3} width={w * .95} height={h * .085} rx={2} fill="#fff" fillOpacity={.17} />
        <rect x={x * .97} y={h * .23} width={w * .97} height={h * .145} fill={accent} rx={2} />
        {[-1, 1].map(s => <rect key={s} x={w * (.224 * s - .203)} y={y + h * .08}
          width={w * .406} height={h * .17} rx={radius * .32} fill="#fffdf7" stroke={stroke} strokeWidth={.8} />)}
      </>;
      break;
    case 'dining': {
      const cw = Math.min(36, w * .35), ch = Math.min(25, h * .35);
      shape = <>
        {[-1, 1].flatMap(s => [-.25, .25].map(pos => <rect key={`${s}-${pos}`}
          x={w * pos - cw / 2} y={s * (h / 2 + ch * .1) - ch / 2} width={cw} height={ch}
          rx={ch * .26} fill={style.fabric} stroke={stroke} />))}
        <rect x={x} y={y} width={w} height={h} rx={radius} {...common} />
        {[-1, 1].flatMap(s => [-.25, .25].map(pos => <circle key={`${s}-${pos}`}
          cx={w * pos} cy={s * h * .29} r={Math.min(11, h * .13, w * .1)} fill={linen} stroke={stroke} strokeWidth={.7} />))}
        <circle r={side * .085} fill={accent} />
      </>;
      break;
    }
    case 'desk':
      shape = <>
        <rect x={x} y={y} width={w} height={h} rx={3} {...common} />
        <rect x={-w * .2} y={y + h * .16} width={w * .4} height={h * .18} rx={2} fill={style.metal} />
        <rect x={-w * .15} y={h * .05} width={w * .3} height={h * .18} rx={1} fill={linen} stroke={stroke} />
      </>;
      break;
    case 'lamp':
      shape = <><circle r={side * .48} {...common} /><circle r={side * .32} fill={linen} stroke={stroke} /><circle r={side * .11} fill={style.metal} /></>;
      break;
    case 'shelf':
    case 'wardrobe': {
      const count = Math.min(15, Math.max(1, Math.round(w / (item.kind === 'shelf' ? 32 : 60))));
      shape = <>
        <rect x={x} y={y} width={w} height={h} rx={2} {...common} />
        {Array.from({ length: count }, (_, i) => <g key={i} transform={`translate(${x + w * i / count} 0)`}>
          {i > 0 && <path d={`M0 ${y}v${h}`} stroke={stroke} strokeOpacity={.65} />}
          <rect x={w / count * .12} y={h * .32} width={w / count * .76} height={h * .08} fill={style.metal} opacity={.78} />
        </g>)}
      </>;
      break;
    }
    case 'table':
      shape = <>
        <rect x={x} y={y} width={w} height={h} rx={style.id === 'coastal' || style.id === 'deco' ? w / 2 : radius} ry={style.id === 'coastal' || style.id === 'deco' ? h / 2 : radius} {...common} />
        <g transform={`translate(${-w * .15} 0) rotate(-12)`}>
          <rect x={-w * .12} y={-h * .22} width={w * .24} height={h * .44} rx={1} fill={linen} stroke={stroke} />
          <rect x={-w * .09} y={-h * .16} width={w * .18} height={h * .18} fill={accent} />
        </g>
        <circle cx={w * .17} r={side * .11} fill={style.stone} stroke={stroke} strokeWidth={.9} />
      </>;
      break;
    case 'kitchen': {
      const sink = Math.min(45, w * .27), hob = Math.min(52, w * .24);
      shape = <>
        <rect x={x} y={y} width={w} height={h} rx={3} {...common} />
        <rect x={x} y={y} width={w} height={h * .83} rx={2} fill={style.stone} stroke={stroke} />
        <rect x={-w * .27 - sink / 2} y={-h * .31} width={sink} height={h * .57} rx={5} fill="#d0dfde" stroke={stroke} />
        <circle cx={-w * .27} r={3 * small} fill={stroke} />
        {w > 100 && <g transform={`translate(${w * .23} 0)`}>
          <rect x={-hob / 2} y={-h * .35} width={hob} height={h * .65} rx={3} fill="#454947" />
          {[-1, 1].flatMap(i => [-1, 1].map(j => <circle key={`${i}-${j}`} cx={i * hob * .24}
            cy={h * (j * .16 - .025)} r={Math.min(h * .115, hob * .14)} stroke="#d9dcd3" fill="none" />))}
        </g>}
      </>;
      break;
    }
    case 'fridge':
      shape = <><rect x={x} y={y} width={w} height={h} rx={4} {...common} /><path d={`M${x * .85} ${h * .36}h${w * .85}M${x * .7} ${h * .43}h${w * .28}`} stroke={stroke} /></>;
      break;
    case 'bath':
      shape = <><rect x={x} y={y} width={w} height={h} rx={8} {...common} /><rect x={x * .8} y={y * .88} width={w * .8} height={h * .88} rx={side * .32} fill="#f8fbf9" stroke={stroke} /><circle cy={y * .7} r={3 * small} fill={stroke} /></>;
      break;
    case 'sink':
      shape = <><rect x={x} y={y} width={w} height={h} rx={8} {...common} /><ellipse cy={h * .07} rx={w * .34} ry={h * .29} fill="#f8fbf9" stroke={stroke} /><path d={`M0 ${y * .85}v${h * .24}`} stroke={stroke} strokeWidth={3} strokeLinecap="round" /></>;
      break;
    case 'toilet':
      shape = <><rect x={x} y={y} width={w} height={h * .3} rx={4} {...common} /><ellipse cy={h * .12} rx={w * .43} ry={h * .37} fill="#fafcf9" stroke={stroke} strokeWidth={1.5} /><ellipse cy={h * .13} rx={w * .27} ry={h * .24} fill="#dde8e5" stroke={stroke} strokeWidth={.7} /></>;
      break;
    case 'plant':
      shape = <><circle r={side * .28} fill={style.wood} stroke={stroke} />{Array.from({ length: 8 }, (_, i) => <ellipse key={i} cy={-side * .22} rx={side * .118} ry={side * .26} transform={`rotate(${i * 45})`} fill={i % 2 ? fill : '#80a36c'} stroke="#46664b" strokeWidth={.8} />)}</>;
      break;
  }
  return <g>{shape}</g>;
}
