import { useMemo, useState } from 'react';
import { Slider } from '@heroui/react';
import { ChevronsLeftRight } from 'lucide-react';
import type { Plan } from '../model';
import { distance, furnitureBounds } from '../geometry';
import { measurePassage } from '../passages';
import { getPreviewFrame, PassageLabel, PlanPreviewDrawing } from './PlanPreview';

export function PlanComparison({ plan, source }: { plan: Plan; source: Plan }) {
  const frame = useMemo(() => getPreviewFrame([source, plan]), [source, plan]);
  const passage = source.passage ?? plan.passage;
  const measurements = useMemo(() => passage ? {
    before: measurePassage(source, passage),
    after: measurePassage(plan, passage),
  } : undefined, [source, plan, passage]);
  const [position, setPosition] = useState(() => {
    const changed = plan.furniture.filter(f => {
      const old = source.furniture.find(p => p.id === f.id);
      return !old || distance(old,f)>10 || Math.abs(old.rotation-f.rotation)>5;
    });
    if (!changed.length) return 50;
    const [left,,width] = frame.viewBox.split(' ').map(Number);
    const edge = Math.min(...changed.map(f => f.x-furnitureBounds(f).width/2));
    return Math.max(0,Math.min(50,Math.floor((edge-left)/width*100)-4));
  });

  const comparison = (
    <div className="plan-comparison">
      <div className="comparison-layer">
        <PlanPreviewDrawing plan={source} frame={frame} measurement={measurements?.before} />
        {!measurements && <span className="comparison-label comparison-label--before">Было</span>}
      </div>
      <div className="comparison-layer" style={{ clipPath: `inset(0 0 0 ${position}%)` }}>
        <PlanPreviewDrawing plan={plan} source={source} frame={frame} measurement={measurements?.after} />
        {!measurements && <span className="comparison-label comparison-label--after">Стало</span>}
      </div>
      <Slider className="comparison-slider" aria-label={`Сравнение планировок: ${plan.name}`}
        minValue={0} maxValue={100} step={1} value={position} onChange={value => setPosition(Number(value))}>
        <Slider.Track>
          <Slider.Thumb aria-label="Граница сравнения" aria-valuetext={`${position}% исходной планировки`}>
            <span className="comparison-grip" aria-hidden="true"><ChevronsLeftRight size={20} /></span>
          </Slider.Thumb>
        </Slider.Track>
      </Slider>
    </div>
  );
  if (!measurements) return comparison;

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)] gap-1">
      <dl className="grid grid-cols-2 gap-2 text-xs leading-4">
        <div>
          <dt className="text-muted">Было</dt>
          <dd><PassageLabel result={measurements.before} /></dd>
        </div>
        <div className="text-right">
          <dt className="text-muted">Стало</dt>
          <dd><PassageLabel result={measurements.after} /></dd>
        </div>
      </dl>
      {comparison}
    </div>
  );
}
