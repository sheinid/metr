import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Box, RotateCcw, X } from 'lucide-react';
import { Button, Kbd, Modal } from '@heroui/react';
import { clamp, pointInPolygon } from '../geometry';
import type { Plan } from '../model';
import { buildWalkthrough, moveWalkthrough } from '../walkthrough/geometry';
import type { WalkthroughGeometry, WalkthroughStart } from '../walkthrough/geometry';
import type { WalkthroughScene } from '../walkthrough/scene';

type Direction = 'forward' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight';
type Control = { direction: Direction; held: boolean; secondsRemaining: number };
const keys: Partial<Record<string, Direction>> = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', KeyD: 'right',
  ArrowLeft: 'turnLeft', ArrowRight: 'turnRight',
};
const buttons = [
  { direction: 'turnLeft', label: 'Повернуть налево', Icon: ArrowLeft },
  { direction: 'forward', label: 'Шаг вперёд', Icon: ArrowUp },
  { direction: 'back', label: 'Шаг назад', Icon: ArrowDown },
  { direction: 'turnRight', label: 'Повернуть направо', Icon: ArrowRight },
] as const;
const START_PITCH = -0.13;

function mapTransform({ x, y, angle }: WalkthroughStart) {
  return `translate(${x} ${y}) rotate(${angle * 180 / Math.PI})`;
}

function WalkthroughViewport({ plan, layout, start }: { plan: Plan; layout: WalkthroughGeometry; start: WalkthroughStart }) {
  const stage = useRef<HTMLDivElement>(null);
  const marker = useRef<SVGGElement>(null);
  const pose = useRef({ ...start, pitch: START_PITCH });
  const controls = useRef(new Map<string, Control>());
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const requestFrame = useRef<() => void>(() => {});
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'load-error'>('loading');
  const [roomName, setRoomName] = useState('');

  const startControl = useCallback((id: string, direction: Direction, minimumSeconds: number) => {
    if (controls.current.get(id)?.held) return;
    controls.current.set(id, { direction, held: true, secondsRemaining: minimumSeconds });
    requestFrame.current();
  }, []);
  const endControl = useCallback((id: string) => {
    const control = controls.current.get(id);
    if (!control) return;
    control.held = false;
    if (control.secondsRemaining <= 0) controls.current.delete(id);
  }, []);

  const advance = useCallback((directions: Set<Direction>, seconds: number) => {
    const current = pose.current;
    const turn = Number(directions.has('turnRight')) - Number(directions.has('turnLeft'));
    current.angle += turn * 1.65 * seconds;
    const ahead = Number(directions.has('forward')) - Number(directions.has('back'));
    const across = Number(directions.has('right')) - Number(directions.has('left'));
    if (!ahead && !across) return;
    const step = 152 * seconds / Math.hypot(ahead, across);
    const cos = Math.cos(current.angle);
    const sin = Math.sin(current.angle);
    const next = moveWalkthrough(layout, current, {
      x: (ahead * cos - across * sin) * step,
      y: (ahead * sin + across * cos) * step,
    });
    current.x = next.x;
    current.y = next.y;
  }, [layout]);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const dialog = element.closest<HTMLElement>('[role="dialog"]');
    let scene: WalkthroughScene | null = null;
    let live = true;
    let frame = 0;
    let last = 0;

    function request() {
      if (scene && !frame) frame = requestAnimationFrame(draw);
    }
    function draw(now: number) {
      frame = 0;
      if (!scene) return;
      const directions = new Set<Direction>();
      const seconds = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
      for (const [id, control] of controls.current) {
        directions.add(control.direction);
        control.secondsRemaining -= seconds;
        if (!control.held && control.secondsRemaining <= 0) controls.current.delete(id);
      }
      if (directions.size) advance(directions, seconds);
      last = controls.current.size ? now : 0;
      if (last) request();
      const current = pose.current;
      scene.draw(current, current.angle, current.pitch);
      marker.current?.setAttribute('transform', mapTransform(current));
      const room = layout.rooms.findIndex(item => pointInPolygon(current, item.vertices));
      setRoomName(room < 0 ? '' : layout.rooms[room].label?.name || `Комната ${room + 1}`);
    }
    requestFrame.current = request;

    const resize = () => {
      const w = element.clientWidth;
      const h = element.clientHeight;
      if (!w || !h) return;
      scene?.resize(w, h);
      request();
    };
    const observer = new ResizeObserver(resize);
    const release = () => {
      controls.current.clear();
      drag.current = null;
      delete element.dataset.dragging;
    };
    function disposeScene() {
      cancelAnimationFrame(frame);
      frame = 0;
      observer.disconnect();
      scene?.canvas.removeEventListener('webglcontextlost', unavailable);
      scene?.dispose();
      scene = null;
    }
    function unavailable() {
      disposeScene();
      setStatus('unavailable');
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (!scene || event.ctrlKey || event.metaKey || event.altKey) return;
      const direction = keys[event.code];
      if (!direction) return;
      event.preventDefault();
      startControl(event.code, direction, 0.065);
    };
    const onKeyUp = (event: KeyboardEvent) => endControl(event.code);
    const onVisibilityChange = () => { if (document.hidden) release(); };
    dialog?.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const loadScene = async () => {
      const module = await import('../walkthrough/scene').catch(() => null);
      if (!live) return;
      if (!module) {
        setStatus('load-error');
        return;
      }
      scene = module.createWalkthroughScene(plan, layout);
      if (!scene) {
        unavailable();
        return;
      }
      element.append(scene.canvas);
      scene.canvas.addEventListener('webglcontextlost', unavailable);
      observer.observe(element);
      resize();
      setStatus('ready');
    };
    void loadScene().catch(() => { if (live) unavailable(); });

    return () => {
      live = false;
      release();
      disposeScene();
      dialog?.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [plan, layout, advance, startControl, endControl]);

  const { minX, minY, maxX, maxY } = layout.bounds;
  const mapWidth = maxX - minX;
  const mapHeight = maxY - minY;
  const markerScale = Math.max(mapWidth, mapHeight) / 86;
  return (
    <>
      <div className="walkthrough-viewport">
        <div ref={stage} className="walkthrough-stage" aria-label="Вид от первого лица" role="region"
          tabIndex={status === 'ready' ? 0 : undefined}
          onPointerDown={event => {
            if (status !== 'ready' || event.button !== 0 || drag.current) return;
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
            event.currentTarget.dataset.dragging = '';
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          }}
          onPointerMove={event => {
            const pointer = drag.current;
            if (!pointer || pointer.id !== event.pointerId) return;
            pose.current.angle += (event.clientX - pointer.x) * 0.007;
            pose.current.pitch = clamp(pose.current.pitch - (event.clientY - pointer.y) * 0.006, -1.32, 1.32);
            pointer.x = event.clientX;
            pointer.y = event.clientY;
            requestFrame.current();
          }}
          onLostPointerCapture={event => {
            if (drag.current?.id !== event.pointerId) return;
            drag.current = null;
            delete event.currentTarget.dataset.dragging;
          }}
        />
        {status === 'loading' && <p className="walkthrough-message" role="status">Загружаем 3D-прогулку…</p>}
        {status === 'unavailable' && <p className="walkthrough-message" role="status">Не удалось открыть 3D-прогулку. Можно вернуться к плану.</p>}
        {status === 'load-error' && <p className="walkthrough-message" role="status">Не удалось загрузить 3D-прогулку. Обновите страницу, чтобы повторить.</p>}
        {status === 'ready' && (
          <>
            <div className="walkthrough-map">
              <svg role="img" aria-label="Положение и направление камеры"
                viewBox={`${minX} ${minY} ${mapWidth} ${mapHeight}`}>
                {layout.rooms.map((room, i) => <polygon key={i} points={room.vertices.map(p => `${p.x},${p.y}`).join(' ')}
                  fill={room.label?.color ?? '#eeeade'} />)}
                {plan.furniture.map(item => <rect key={item.id} width={item.width} height={item.depth} rx={2}
                  x={-item.width / 2} y={-item.depth / 2} fill={item.color}
                  transform={`translate(${item.x} ${item.y}) rotate(${item.rotation})`} />)}
                {layout.wallSpans.map((wall, i) => wall.kind !== 'door' && <rect key={i} width={wall.width} height={wall.depth}
                  x={-wall.width / 2} y={-wall.depth / 2} fill={wall.kind === 'window' ? '#83a6b0' : '#655d52'}
                  transform={mapTransform(wall)} />)}
                <g ref={marker} transform={mapTransform(start)}>
                  <path d="M7 0 -3 4.7 -2 0 -3 -4.7Z" transform={`scale(${markerScale})`}
                    fill="var(--accent)" stroke="var(--surface)" strokeWidth="1" />
                </g>
              </svg>
              {roomName && <span className="walkthrough-room" title={roomName}>{roomName}</span>}
            </div>
            <div className="walkthrough-controls">
              <div className="walkthrough-directions" role="group" aria-label="Движение">
                {buttons.map(({ direction, label, Icon }) => (
                  <Button key={direction} variant="ghost" isIconOnly aria-label={label}
                    onPressStart={() => startControl(direction, direction, 0.085)}
                    onPressEnd={() => endControl(direction)}>
                    <Icon size={19} aria-hidden="true" />
                  </Button>
                ))}
              </div>
              <Button className="walkthrough-reset" variant="secondary" onPress={() => {
                pose.current = { ...start, pitch: START_PITCH };
                requestFrame.current();
              }}>
                <RotateCcw size={16} aria-hidden="true" />
                В начало
              </Button>
            </div>
          </>
        )}
      </div>
      {status === 'ready' && (
        <footer className="walkthrough-guide">
          <span className="walkthrough-keys"><Kbd>W A S D</Kbd> или стрелки. Перетащите сцену для обзора.</span>
          <span className="walkthrough-touch">Проведите по сцене, чтобы осмотреться.</span>
          <span>Высоты условные</span>
        </footer>
      )}
    </>
  );
}

function WalkthroughContent({ plan }: { plan: Plan }) {
  const layout = useMemo(() => buildWalkthrough(plan), [plan]);
  if (!layout.start) return <p className="walkthrough-message">Добавьте стены или мебель, чтобы открыть 3D-прогулку.</p>;
  return <WalkthroughViewport plan={plan} layout={layout} start={layout.start} />;
}

export function WalkthroughDialog({ plan, isOpen, onOpenChange }: {
  plan: Plan; isOpen: boolean; onOpenChange: (open: boolean) => void;
}) {
  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Button className="walkthrough-entry" size="sm" variant="secondary" aria-label="3D-прогулка">
        <Box size={16} aria-hidden="true" />
        3D
      </Button>
      <Modal.Backdrop>
        <Modal.Container className="walkthrough-container" placement="center">
          <Modal.Dialog className="walkthrough-dialog">
            <Modal.Header className="walkthrough-header">
              <div className="walkthrough-heading">
                <Modal.Heading>3D-прогулка</Modal.Heading>
                <span title={plan.name}>{plan.name}</span>
              </div>
              <Button className="walkthrough-close" variant="secondary" slot="close" aria-label="Вернуться к плану">
                <X size={18} aria-hidden="true" />
                <span>К плану</span>
              </Button>
            </Modal.Header>
            {isOpen && <WalkthroughContent key={plan.id} plan={plan} />}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
