import type { Plan, Room } from '../model';
import { floorColor, floorStyle, STYLE_IDS } from '../interior';
import type { StyleId } from '../interior';

function Grain({ id }: { id: StyleId }) {
  switch (id) {
    case 'loft':
      return <path d="M0 72V0H72M3 3h1m64 0h1M3 69h1m64 0h1" />;
    case 'coastal':
      return <><path d="M0 72V0H72M0 36H72M36 0V72" /><path d="M31 36l5 -5 5 5 -5 5Z" fill="#984e33" /></>;
    case 'deco':
      return <path d="M-18 18 18 -18M-18 54 54 -18M-18 90 18 54 54 90M18 18 72 72M36 0 90 54M54 -18 90 18M0 36 36 72M0 72 18 90" />;
    case 'japandi':
      return <path d="M0 0H72M0 24H72M0 48H72M46 0v24M10 24v24M33 48v24" />;
    case 'scandi':
      return <path d="M0 0H72M0 18H72M0 36H72M0 54H72M15 0v18M52 18v18M31 36v18M64 54v18" />;
  }
}

export function FloorPatterns({ plan }: { plan: Plan }) {
  const used = new Set([floorStyle(plan).id, ...plan.labels.map(label => floorStyle(plan, label).id)]);
  return <>{STYLE_IDS.filter(id => id !== 'original' && used.has(id)).map(id => (
    <pattern key={id} id={`metr-floor-${id}`} width={72} height={72} patternUnits="userSpaceOnUse">
      <g fill="none" stroke={id === 'loft' ? '#555f63' : '#845736'} strokeWidth={1} opacity={0.17}>
        <Grain id={id} />
      </g>
    </pattern>
  ))}</>;
}

export function RoomSurface({ plan, room, selected }: { plan: Plan; room: Room; selected: boolean }) {
  const style = floorStyle(plan, room.label);
  const points = room.vertices.map(p => `${p.x},${p.y}`).join(' ');
  return (
    <g opacity={plan.background ? .45 : 1}>
      <polygon data-kind="room" data-id={room.id} points={points} fill={floorColor(style, room.label)} />
      {style.id !== 'original' && <polygon points={points} pointerEvents="none" fill={`url(#metr-floor-${style.id})`} />}
      {selected && <polygon data-editor-only="true" points={points} pointerEvents="none" fill="var(--accent)" fillOpacity={.07} />}
    </g>
  );
}
