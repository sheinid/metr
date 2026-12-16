import { memo } from 'react';
import type { Plan } from '../model';
import { floorColor, floorStyle, furnitureStyle, wallStyle } from '../interior';
import { findRooms } from '../model';
import { FurnitureGlyph } from './FurnitureGlyph';
import { distance, furnitureBounds } from '../geometry';
import { measurePassage } from '../passages';
import type { PassageResult } from '../passages';

interface PreviewFrame { viewBox: string; stroke: number }
interface PreviewProps { plan: Plan; source?: Plan; frame?: PreviewFrame }

export function getPreviewFrame(plans: Plan[]): PreviewFrame {
  const points = plans.flatMap(plan => [
    ...Object.values(plan.nodes),
    ...plan.furniture.flatMap(item => {
      const bounds = furnitureBounds(item);
      return [{ x: item.x - bounds.width / 2, y: item.y - bounds.height / 2 },
        { x: item.x + bounds.width / 2, y: item.y + bounds.height / 2 }];
    }),
  ]);
  if (!points.length) points.push({ x: 0, y: 0 }, { x: 900, y: 700 });
  const minX = Math.min(...points.map(p => p.x)) - 50, minY = Math.min(...points.map(p => p.y)) - 50;
  const width = Math.max(...points.map(p => p.x)) - minX + 50, height = Math.max(...points.map(p => p.y)) - minY + 50;
  return { viewBox: `${minX} ${minY} ${width} ${height}`, stroke: Math.max(width, height) / 280 };
}

export function PassageLabel({ result }: { result?: PassageResult }) {
  if (!result) return <span>Замер прохода отсутствует</span>;

  const width = result.width > 0 && result.width < .005
    ? '< 0,01'
    : result.width.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  return (
    <span className={result.blocked ? 'font-semibold text-[var(--danger-soft-foreground)]' : undefined}>
      Проход {width} см{result.blocked && ' · Перекрыт'}
    </span>
  );
}

export const PlanPreviewDrawing = memo(function PlanPreviewDrawing({
  plan, source, frame = getPreviewFrame([plan]), measurement,
}: PreviewProps & { measurement?: PassageResult }) {
  const rooms = findRooms(plan), { stroke } = frame;
  const measurementColor = measurement?.blocked ? 'var(--danger)' : 'var(--accent)';
  return <svg className="plan-preview" role="img" aria-label={`Планировка: ${plan.name}`} viewBox={frame.viewBox}>
    {rooms.map(r=><polygon key={r.id} points={r.vertices.map(p=>`${p.x},${p.y}`).join(' ')} fill={floorColor(floorStyle(plan, r.label), r.label)}/>)}
    {plan.furniture.map(f=>{const old=source?.furniture.find(p=>p.id===f.id),changed=source&&(!old||distance(old,f)>10||Math.abs(old.rotation-f.rotation)>5);return <g key={f.id} transform={`translate(${f.x} ${f.y}) rotate(${f.rotation})`}><FurnitureGlyph item={f} style={furnitureStyle(plan, f)}/>{changed&&<rect x={-f.width/2-5} y={-f.depth/2-5} width={f.width+10} height={f.depth+10} fill="none" stroke="var(--accent)" strokeWidth={stroke} strokeDasharray={`${stroke*3} ${stroke*2}`} rx={3}/>}</g>;})}
    {plan.walls.map(w=><line key={w.id} x1={plan.nodes[w.a].x} y1={plan.nodes[w.a].y} x2={plan.nodes[w.b].x} y2={plan.nodes[w.b].y} stroke={wallStyle(plan, w).planWall} strokeWidth={w.thickness} strokeLinecap="square"/>)}
    {plan.openings.map(o=>{const w=plan.walls.find(w=>w.id===o.wallId)!,a=plan.nodes[w.a],b=plan.nodes[w.b],angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;return <g key={o.id} transform={`translate(${a.x+(b.x-a.x)*o.t} ${a.y+(b.y-a.y)*o.t}) rotate(${angle})`}><rect x={-o.width/2} y={-w.thickness/2-1} width={o.width} height={w.thickness+2} fill="#fafafa"/>{o.kind==='window'?<path d={`M${-o.width/2} 0H${o.width/2}`} stroke="#71878b" strokeWidth={3}/>:<path d={`M${-o.width/2} 0v${o.width*o.swing}M${o.width/2} 0A${o.width} ${o.width} 0 0 ${o.swing===1?1:0} ${-o.width/2} ${o.width*o.swing}`} fill="none" stroke="#7b7c72" strokeWidth={stroke*.65}/>}</g>;})}
    {measurement && (
      <g aria-hidden="true" pointerEvents="none" fill={measurementColor} stroke="var(--surface)" strokeWidth={stroke * .5}>
        <line x1={measurement.start.x} y1={measurement.start.y} x2={measurement.end.x} y2={measurement.end.y}
          stroke={measurementColor} strokeWidth={stroke * 1.8}
          strokeDasharray={measurement.blocked ? `${stroke * 3} ${stroke * 2}` : undefined} />
        <circle cx={measurement.start.x} cy={measurement.start.y} r={stroke * 1.25} />
        {measurement.width > 0 && <circle cx={measurement.end.x} cy={measurement.end.y} r={stroke * 1.25} />}
      </g>
    )}
  </svg>;
});

export const PlanPreview = memo(function PlanPreview(props: PreviewProps) {
  const { plan } = props;
  if (!plan.passage) return <PlanPreviewDrawing {...props} />;

  const measurement = measurePassage(plan, plan.passage);
  return (
    <figure className="grid h-full grid-rows-[auto_minmax(0,1fr)] gap-1">
      <figcaption className="text-xs leading-4"><PassageLabel result={measurement} /></figcaption>
      <PlanPreviewDrawing {...props} measurement={measurement} />
    </figure>
  );
});
