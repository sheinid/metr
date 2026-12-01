import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ExternalLink, Layers2, RefreshCw } from 'lucide-react';
import { Button, Input, Label, Modal, NumberField, Switch, TextArea, TextField, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import type { Plan } from '../model';
import { findRooms } from '../model';
import { pointInPolygon, plural } from '../geometry';
import { defaultBrief, FIXED_KINDS } from '../planner/validation';
import { GOALS } from '../planner/types';
import type { DesignBrief, ProductSearch, PurchaseSpec } from '../planner/types';
import { parseProject } from '../storage';
import { PlanPreview } from './PlanPreview';
import { PlanComparison } from './PlanComparison';

const money=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:0})+' ₽';
async function request<T>(path:string,value:unknown,signal:AbortSignal):Promise<T>{
  const response=await fetch('/api/planner/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value),signal});
  const result=await response.json();if(!response.ok)throw new Error(result.error??'Не удалось выполнить подбор');return result as T;
}
export default function PlannerDialog({plan,comparisonSource,agentAvailable,capacity,onClose,onApply}:{plan:Plan;comparisonSource?:Plan;agentAvailable:boolean;capacity:number;onClose:()=>void;onApply:(plans:Plan[],activeId:string)=>void}){
  const [source]=useState(()=>structuredClone(plan)),[brief,setBrief]=useState<DesignBrief>(()=>plan.improvement?.brief??defaultBrief(plan));
  const [step,setStep]=useState(0),[layouts,setLayouts]=useState<Plan[]>(()=>plan.improvement?[structuredClone(plan)]:[]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[shopping,setShopping]=useState<Plan|null>(null);
  const controller=useRef<AbortController|null>(null);useEffect(()=>()=>controller.current?.abort(),[]);
  const rooms=findRooms(source),selectedRooms=rooms.filter(r=>brief.roomIds.includes(r.id)),toggleRoom=(id:string)=>setBrief(b=>({...b,roomIds:b.roomIds.includes(id)?b.roomIds.filter(r=>r!==id):[...b.roomIds,id]}));
  const generate=async()=>{
    controller.current?.abort();const current=new AbortController();controller.current=current;setBusy(true);setError('');
    try{
      const transport={...source,background:undefined,improvement:undefined,furniture:source.furniture.map(f=>({...f,url:''}))};
      const result=await request<{layouts:Plan[]}>('generate',{plan:transport,brief},current.signal);
      const restored=result.layouts.map(p=>({...p,...(source.background?{background:structuredClone(source.background)}:{}),furniture:p.furniture.map(f=>({...f,url:source.furniture.find(old=>old.id===f.id)?.url??''}))}));
      if(!restored.length||restored.some(p=>!p.improvement))throw new Error('Не удалось получить варианты');
      const checked=parseProject(JSON.stringify({version:1,name:'Варианты',activeId:restored[0].id,variants:restored}));
      if(!current.signal.aborted)setLayouts(checked.variants);
    }catch(e){if(!current.signal.aborted)setError(e instanceof Error?e.message:'Не удалось собрать варианты');}
    finally{if(!current.signal.aborted)setBusy(false);}
  };
  const update=<K extends keyof DesignBrief>(key:K,value:DesignBrief[K])=>setBrief(b=>({...b,[key]:value}));
  const visibleItems=source.furniture.filter(f=>selectedRooms.some(r=>pointInPolygon(f,r.vertices)));
  const lockedCount=source.furniture.filter(f=>selectedRooms.some(r=>pointInPolygon(f,r.vertices))&&(brief.lockedIds.includes(f.id)||FIXED_KINDS.has(f.kind))).length;
  const next=()=>{if(step===0&&(!brief.goals.length||!brief.roomIds.length)){setError('Выберите хотя бы одну комнату и цель');return;}setError('');setStep(s=>s+1);};
  const newBrief=()=>{setLayouts([]);setShopping(null);setStep(0);setError('');};
  return <Modal.Backdrop isOpen onOpenChange={open=>{if(!open)onClose();}} isDismissable={!busy}>
    <Modal.Container placement="center" size="lg" className={`planner-container ${layouts.length?'planner-container--results':''}`}><Modal.Dialog className="planner-dialog">
      <Modal.CloseTrigger aria-label="Закрыть подбор"/>
      <Modal.Header className="planner-header"><Modal.Heading>{shopping?'Покупки для варианта':layouts.length?'Варианты планировки':'Что хочется улучшить?'}</Modal.Heading>{shopping&&<p>{shopping.name}</p>}</Modal.Header>
      <Modal.Body className="planner-body">
        {shopping?<Shopping plan={shopping} agentAvailable={agentAvailable}/>:layouts.length?<>
          <div className="proposal-grid">{layouts.map(p=><ProposalCard key={p.id} plan={p} source={p.improvement?.sourceId===source.id?source:comparisonSource?.id===p.improvement?.sourceId?comparisonSource:undefined} canApply={capacity>0} onApply={()=>onApply([p],p.id)} onShopping={()=>setShopping(p)}/>)}</div>
        </>:<>
          <ol className="brief-progress" aria-label="Шаги опроса">{['Задача','Привычки','Ограничения','Проверка'].map((label,i)=><li key={label} aria-current={i===step?'step':undefined} data-complete={i<step}><span>{i<step?<Check size={14}/>:i+1}</span>{label}</li>)}</ol>
          {!rooms.length?<p className="planner-error">Замкните стены хотя бы одной комнаты.</p>:<>
            {step===0&&<div className="brief-step"><fieldset><legend>Какие комнаты рассматриваем?</legend><div className="brief-room-options">{rooms.map((r,i)=><Button key={r.id} size="sm" variant={brief.roomIds.includes(r.id)?'secondary':'tertiary'} aria-pressed={brief.roomIds.includes(r.id)} onPress={()=>toggleRoom(r.id)}>{brief.roomIds.includes(r.id)&&<Check size={14}/>} {r.label?.name??`Комната ${i+1}`}</Button>)}</div></fieldset><fieldset><legend>Что важнее всего? До трёх целей.</legend><ToggleButtonGroup className="goal-options" aria-label="Цели улучшения" selectionMode="multiple" isDetached selectedKeys={brief.goals} onSelectionChange={keys=>{const ids=[...keys];if(ids.length<=3)update('goals',ids as DesignBrief['goals']);}}>{GOALS.map(g=><ToggleButton key={g.id} id={g.id}><span><strong>{g.name}</strong><small>{g.description}</small></span></ToggleButton>)}</ToggleButtonGroup></fieldset></div>}
            {step===1&&<div className="brief-step"><fieldset><legend>Кто пользуется квартирой?</legend><ToggleButtonGroup className="brief-options" aria-label="Кто живёт в квартире" selectionMode="single" isDetached disallowEmptySelection selectedKeys={[brief.household]} onSelectionChange={keys=>update('household',String([...keys][0]))}>{['Один или двое','С детьми','Соседи или большая семья'].map(x=><ToggleButton key={x} id={x}>{x}</ToggleButton>)}</ToggleButtonGroup></fieldset><TextField variant="secondary" value={brief.wishes} onChange={v=>update('wishes',v)}><Label>Как проходит ваш день и что мешает сейчас?</Label><TextArea aria-label="Привычки и пожелания" rows={3} maxLength={600} placeholder="Работаем вдвоём из дома. Вечером хочется читать, но кресло стоит в проходе."/></TextField><fieldset><legend>Какие материалы и настроение вам ближе?</legend><ToggleButtonGroup className="brief-options" aria-label="Характер интерьера" selectionMode="single" isDetached disallowEmptySelection selectedKeys={[brief.style]} onSelectionChange={keys=>update('style',String([...keys][0]) as DesignBrief['style'])}>{[['warm','Тёплое дерево и фактуры'],['calm','Спокойный и светлый'],['expressive','Цвет и выразительные вещи']].map(([id,label])=><ToggleButton key={id} id={id}>{label}</ToggleButton>)}</ToggleButtonGroup></fieldset><TextField variant="secondary" value={brief.avoid} onChange={v=>update('avoid',v)}><Label>Что точно не нравится?</Label><Input aria-label="Что исключить" maxLength={600} placeholder="Глянцевая мебель, открытое хранение, холодный свет…"/></TextField></div>}
            {step===2&&<div className="brief-step"><div className="brief-budget"><Switch isSelected={brief.purchases} onChange={v=>update('purchases',v)}><Switch.Content><Switch.Control><Switch.Thumb/></Switch.Control><Label>Можно добавить новую мебель</Label></Switch.Content></Switch>{brief.purchases&&<NumberField variant="secondary" minValue={0} maxValue={1000000} step={1000} value={brief.budget} onChange={v=>update('budget',Number.isFinite(v)?v:0)} formatOptions={{maximumFractionDigits:0}}><Label>Общий бюджет покупок, ₽</Label><NumberField.Group><NumberField.Input aria-label="Бюджет покупок"/></NumberField.Group></NumberField>}</div><fieldset><legend>Что должно остаться на месте?</legend><p className="planner-muted">Стены и коммуникации не перемещаем.</p><div className="locked-items">{visibleItems.map(f=><div key={f.id}><span>{f.name}{FIXED_KINDS.has(f.kind)&&<small>Коммуникации</small>}</span><Switch size="sm" aria-label={`Оставить на месте: ${f.name}`} isDisabled={FIXED_KINDS.has(f.kind)} isSelected={brief.lockedIds.includes(f.id)||FIXED_KINDS.has(f.kind)} onChange={checked=>update('lockedIds',checked?[...brief.lockedIds,f.id]:brief.lockedIds.filter(id=>id!==f.id))}><Switch.Content><Switch.Control><Switch.Thumb/></Switch.Control><Label className="sr-only">{`Оставить на месте: ${f.name}`}</Label></Switch.Content></Switch></div>)}</div></fieldset><TextField variant="secondary" value={brief.city} onChange={v=>update('city',v)}><Label>Город для поиска мебели</Label><Input aria-label="Город" maxLength={100} placeholder="Например, Казань. Без адреса."/></TextField></div>}
            {step===3&&<div className="brief-step"><div className="brief-review"><h3>Задание на подбор</h3><dl><div><dt>Комнаты</dt><dd>{selectedRooms.map((r,i)=>r.label?.name??`Комната ${i+1}`).join(', ')}</dd></div><div><dt>Приоритеты</dt><dd>{GOALS.filter(g=>brief.goals.includes(g.id)).map(g=>g.name.toLowerCase()).join(', ')}</dd></div><div><dt>Покупки</dt><dd>{brief.purchases?`Общий бюджет до ${money(brief.budget)}`:'Только существующая мебель'}</dd></div><div><dt>На месте</dt><dd>{lockedCount} {plural(lockedCount,'предмет','предмета','предметов')}, все стены и проёмы</dd></div></dl>{brief.wishes&&<p>{brief.wishes}</p>}</div><p className="planner-muted">Агент получит размеры, мебель и ответы на опрос.</p>{!agentAvailable&&<p className="planner-error">Агент не подключён. Проверьте локальный Codex.</p>}</div>}
          </>}
        </>}
        {error&&<p className="planner-error" role="alert">{error}</p>}
        {busy&&<div className="planner-running" role="status"><span className="planner-spinner"/><div><strong>Собираем варианты</strong></div></div>}
      </Modal.Body>
      <Modal.Footer className={`planner-footer ${layouts.length&&!shopping?'planner-footer--results':''}`}>{shopping?<Button variant="tertiary" onPress={()=>setShopping(null)}><ArrowLeft size={16}/>К вариантам</Button>:layouts.length?<><Button variant="tertiary" onPress={newBrief}>Изменить задание</Button>{layouts.length>1&&<Button isDisabled={capacity<layouts.length} onPress={()=>onApply(layouts,layouts[0].id)}><Layers2 size={16}/>Добавить все варианты</Button>}</>:<><Button variant="tertiary" isDisabled={busy} onPress={()=>step?setStep(s=>s-1):onClose()}>{step>0&&<ArrowLeft size={16}/>} {step?'Назад':'Отмена'}</Button><span className="planner-step-count">{step+1} из 4</span>{step<3?<Button onPress={next} isDisabled={!rooms.length}>Далее<ArrowRight size={16}/></Button>:<Button isPending={busy} onPress={()=>void generate()} isDisabled={!rooms.length||!agentAvailable}>Собрать варианты</Button>}</>}</Modal.Footer>
    </Modal.Dialog></Modal.Container>
  </Modal.Backdrop>;
}
function ProposalCard({plan,source,canApply,onApply,onShopping}:{plan:Plan;source?:Plan;canApply:boolean;onApply:()=>void;onShopping:()=>void}){
  const info=plan.improvement!,tradeoffs=info.tradeoffs,passageCheck=info.passageCheck;
  return <article className="proposal-card">
    <div className="proposal-preview">{source?<PlanComparison plan={plan} source={source}/>:<PlanPreview plan={plan}/>}</div>
    <div className="proposal-content">
      <div className="proposal-budget">{info.purchases.length?`Покупки до ${money(info.purchases.reduce((n,p)=>n+p.budget,0))}`:'Без покупок'}</div>
      <h3>{plan.name}</h3>
      <p>{info.summary}</p>
      {passageCheck?.status==='measured'&&<p className="planner-muted">При подборе ширина выбранного прохода составила {passageCheck.width.toLocaleString('ru-RU',{maximumFractionDigits:2})} см.{passageCheck.blocked?' Проход перекрыт.':''}</p>}
      {passageCheck?.status==='missing'&&<p className="planner-muted">При подборе одна или обе границы выбранного прохода оказались недоступны.</p>}
      <details><summary>{info.changes.length} {plural(info.changes.length,'изменение','изменения','изменений')}</summary><ul>{info.changes.map((c,i)=><li key={i}>{c}</li>)}</ul>{tradeoffs.map((t,i)=><p key={i}>{t}</p>)}</details>
      {info.purchases.length>0&&<Button size="sm" variant="tertiary" onPress={onShopping}>Покупки<ArrowRight size={14}/></Button>}
      <Button size="sm" variant="secondary" isDisabled={!canApply} onPress={onApply}>Открыть в редакторе</Button>
    </div>
  </article>;
}
function Shopping({plan,agentAvailable}:{plan:Plan;agentAvailable:boolean}){
  const [results,setResults]=useState<Record<string,ProductSearch>>({}),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState('');
  const controller=useRef<AbortController|null>(null);useEffect(()=>()=>controller.current?.abort(),[]);
  const info=plan.improvement!;
  const search=async(spec:PurchaseSpec)=>{controller.current?.abort();const c=new AbortController();controller.current=c;setBusy(spec.id);setError('');try{const value=await request<ProductSearch>('products',{purchase:spec,brief:info.brief},c.signal);if(!c.signal.aborted)setResults(r=>({...r,[spec.id]:value}));}catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:'Не удалось подобрать мебель');}finally{if(!c.signal.aborted)setBusy(null);}};
  return <div className="shopping-list">{info.purchases.map(saved=>{const item=plan.furniture.find(f=>f.id===saved.furnitureId);if(!item)return null;const spec={...saved,width:item.width,depth:item.depth,search:`${item.name} ${item.width}х${item.depth} см`},result=results[spec.id];return <section className="shopping-spec" key={spec.id}><div className="shopping-heading"><div><h3>{spec.name}</h3><p>{spec.width} × {spec.depth} см · до {money(spec.budget)}</p></div>{agentAvailable&&<Button size="sm" variant="secondary" isPending={busy===spec.id} isDisabled={busy!==null} onPress={()=>void search(spec)}>{result?<RefreshCw size={14}/>:<Layers2 size={14}/>} {result?'Проверить ещё раз':'Подобрать предложения'}</Button>}</div><p>{spec.reason}</p><a className="shopping-search-link" href={`https://market.yandex.ru/search?text=${encodeURIComponent(spec.search)}`} target="_blank" rel="noreferrer">Найти на Маркете<ExternalLink size={13}/></a>{result&&<><p className="offer-timestamp">Поиск выполнен {new Date(result.checkedAt).toLocaleString('ru-RU')}. {Date.now()-Date.parse(result.checkedAt)>900000?'Данные устарели, обновите подбор.':''}</p>{!result.offers.length?<p className="planner-muted">Подходящих предложений не найдено.</p>:<div className="offer-grid">{result.offers.map(offer=><a className="product-offer" key={offer.url} href={offer.url} target="_blank" rel="noreferrer"><span>{offer.shop}<ExternalLink size={13}/></span><h4>{offer.title}</h4><strong>{offer.price!==null?money(offer.price):'Цена не подтверждена'}</strong><small>{offer.fit==='confirmed'?`${offer.width} × ${offer.depth} см, размеры из источника`:'Размеры нужно сверить'}</small><p>{offer.note}</p></a>)}</div>}</>}</section>;})}{error&&<p className="planner-error" role="alert">{error}</p>}</div>;
}
