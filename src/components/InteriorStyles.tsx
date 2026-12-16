import './interior.css';
import { useState } from 'react';
import { Button, Dropdown, Label, Modal, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { Box, Check, ChevronDown, ChevronRight, Palette } from 'lucide-react';
import type { Plan } from '../model';
import { currentStyle, STYLES, STYLE_IDS } from '../interior';
import type { StyleId, StyleLayer, StyleScope, StyleTarget } from '../interior';

const photos = import.meta.glob<string>('../assets/interiors/*.jpg', { eager: true, import: 'default' });
function StylePhoto({ id }: { id?: StyleId }) {
  if (!id) return <span className="style-photo style-mixed"><Palette size={22} /></span>;
  const style = STYLES[id];
  const photo = photos[`../assets/interiors/${id}.jpg`];
  return <span className="style-photo" aria-hidden="true" style={{
    background: `linear-gradient(145deg, ${style.wall} 42%, ${style.fabric} 42% 71%, ${style.wood} 71%)`,
  }}>{photo && <img src={photo} alt="" draggable={false} />}</span>;
}

const scopes: { id: StyleScope; label: string }[] = [
  { id: 'all', label: 'Весь план' },
  { id: 'furniture', label: 'Мебель' },
  { id: 'walls', label: 'Стены' },
  { id: 'floor', label: 'Пол' },
];

const materials: Record<StyleLayer, Record<StyleId, string>> = {
  walls: {
    scandi: 'Молочно-белые стены', japandi: 'Штукатурка и рейки', loft: 'Красный кирпич',
    deco: 'Зелёные панели с латунью', coastal: 'Известь и синий орнамент', original: 'Светлая штукатурка',
  },
  floor: {
    scandi: 'Светлый дуб', japandi: 'Длинная доска тёплого оттенка', loft: 'Серые бетонные плиты',
    deco: 'Тёмный паркет ёлочкой', coastal: 'Терракотовая плитка', original: 'Доски в цвете проекта',
  },
  furniture: {
    scandi: 'Шалфей и светлое дерево', japandi: 'Натуральное дерево и лён', loft: 'Кожа и тёмная сталь',
    deco: 'Изумруд и латунь', coastal: 'Лазурь и тёплое дерево', original: 'Цвета из проекта',
  },
};

function targetLabel(target: StyleTarget) {
  if (typeof target === 'string') return 'Стиль интерьера';
  if (target.kind === 'wall') return 'Отделка стены';
  if (target.kind === 'room') return 'Покрытие пола';
  return 'Стиль предмета';
}

export function FinishControl({ plan, target, onPress }: {
  plan: Plan; target: StyleTarget; onPress: (target: StyleTarget) => void;
}) {
  const id = currentStyle(plan, target);
  return (
    <Button className="finish-control" variant="tertiary" onPress={() => onPress(target)} aria-label={targetLabel(target)}>
      <StylePhoto id={id} />
      <span className="finish-summary"><small>{targetLabel(target)}</small><span>{id ? STYLES[id].name : 'Смешанный'}</span></span>
      <ChevronRight size={16} aria-hidden="true" />
    </Button>
  );
}

export function InteriorDialog({ plan, initialTarget, onApply, onClose }: {
  plan: Plan; initialTarget: StyleTarget;
  onApply: (target: StyleTarget, id: StyleId, walk: boolean) => void; onClose: () => void;
}) {
  const [target, setTarget] = useState(initialTarget);
  const [selected, setSelected] = useState(() => currentStyle(plan, initialTarget));
  const global = typeof target === 'string';
  const layer = global ? target : target.kind === 'room' ? 'floor' : target.kind === 'wall' ? 'walls' : 'furniture';
  const subject = global ? plan.name : target.kind === 'room' ? target.room.label?.name || 'Комната'
    : target.kind === 'wall' ? 'Выбранная стена' : plan.furniture.find(f => f.id === target.id)?.name;
  return (
    <Modal.Backdrop isOpen onOpenChange={open => { if (!open) onClose(); }}>
      <Modal.Container className="interior-container" placement="center">
        <Modal.Dialog className="interior-dialog">
          <Modal.CloseTrigger aria-label="Закрыть выбор стиля" />
          <Modal.Header>
            <Modal.Heading>{global ? 'Стили интерьера' : targetLabel(target)}</Modal.Heading>
            <p className="interior-subject">{global ? `Вариант «${subject}»` : subject}</p>
          </Modal.Header>
          {global && <ToggleButtonGroup className="interior-scopes" aria-label="Применить стиль к" selectionMode="single"
            disallowEmptySelection selectedKeys={[target]} onSelectionChange={keys => {
              const next = scopes.find(scope => keys.has(scope.id));
              if (next) { setTarget(next.id); setSelected(currentStyle(plan, next.id)); }
            }}>
            {scopes.map(scope => <ToggleButton key={scope.id} id={scope.id} size="sm">{scope.label}</ToggleButton>)}
          </ToggleButtonGroup>}
          <Modal.Body>
            <div className="interior-grid" role="group" aria-label="Стили">
              {STYLE_IDS.map(id => {
                const style = STYLES[id];
                const description = layer === 'all' ? style.description : materials[layer][id];
                return <button key={id} type="button" className="interior-option" aria-pressed={selected === id}
                  aria-label={style.name} aria-description={description} onClick={() => setSelected(id)}>
                  <StylePhoto id={id} />
                  <span className="interior-option-name">{style.name}</span>
                  <span className="interior-description">{description}</span>
                  {selected === id && <span className="interior-check"><Check size={16} strokeWidth={2.5} /></span>}
                </button>;
              })}
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" onPress={onClose}>Отмена</Button>
            {(plan.walls.length > 0 || plan.furniture.length > 0) &&
              <Button variant="secondary" aria-label="Применить и открыть 3D" isDisabled={!selected} onPress={() => selected && onApply(target, selected, true)}>
                <Box size={16} /><span>Применить и открыть </span>3D
              </Button>}
            <Button variant="primary" isDisabled={!selected} onPress={() => selected && onApply(target, selected, false)}>Применить</Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

export function WalkthroughStyles({ plan, onApply }: { plan: Plan; onApply: (id: StyleId) => void }) {
  const active = currentStyle(plan, 'all');
  return (
    <Dropdown>
      <Button className="walkthrough-styles" variant="secondary" aria-label="Стиль всего плана">
        <Palette size={16} aria-hidden="true" />
        <span>{active ? STYLES[active].name : 'Смешанный'}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu className="walkthrough-style-menu" aria-label="Стиль всего плана" selectionMode="single"
          selectedKeys={active ? [active] : []} onAction={key => onApply(key as StyleId)}>
          {STYLE_IDS.map(id => <Dropdown.Item key={id} id={id} textValue={STYLES[id].name}>
            <StylePhoto id={id} /><Label>{STYLES[id].name}</Label><Dropdown.ItemIndicator />
          </Dropdown.Item>)}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
