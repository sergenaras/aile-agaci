import React, { useRef } from 'react';
import { formatLifeSummary } from '../engine/dates';
import { displayNameWithMaiden, titleCaseTr } from '../engine/normalize';
import type { LayoutNode, Person } from '../types';
import { Avatar } from './Avatar';

interface PersonCardProps {
  person: Person;
  node: LayoutNode;
  selected: boolean;
  multiSelected?: boolean;
  related: boolean;
  inKinshipPath?: boolean;
  isGroupDragging?: boolean;
  hasAmbiguity: boolean;
  hasChildren?: boolean;
  collapsed?: boolean;
  hiddenDescendantCount?: number;
  scale: number;
  onSelect: (id: string, additive: boolean) => void;
  onDragStart: (id: string) => void;
  onDragMove: (dx: number, dy: number) => void;
  onDragEnd: (id: string, dx: number, dy: number) => void;
  onToggleCollapse?: (id: string) => void;
}

export const PersonCard: React.FC<PersonCardProps> = ({
  person,
  node,
  selected,
  multiSelected = false,
  related,
  inKinshipPath = false,
  isGroupDragging = false,
  hasAmbiguity,
  hasChildren = false,
  collapsed = false,
  hiddenDescendantCount = 0,
  scale,
  onSelect,
  onDragStart,
  onDragMove,
  onDragEnd,
  onToggleCollapse,
}) => {
  const dragRef = useRef<{
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      onDragStart(person.id);
    }
    onDragMove(dx / scale, dy / scale);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!drag.moved) {
      onSelect(person.id, e.shiftKey || e.metaKey || e.ctrlKey);
      return;
    }

    const dx = (e.clientX - drag.startClientX) / scale;
    const dy = (e.clientY - drag.startClientY) / scale;
    onDragEnd(person.id, Math.round(dx), Math.round(dy));
  };

  const displayName = displayNameWithMaiden(person) || 'İsimsiz';
  const lifeSummary = formatLifeSummary(person.dogumTarihi, person.vefatTarihi);
  const parentsText = [titleCaseTr(person.anne), titleCaseTr(person.baba)]
    .filter(Boolean)
    .join(' · ');

  const className = [
    'person-card',
    selected ? 'is-selected' : '',
    !selected && multiSelected ? 'is-multi-selected' : '',
    !selected && !multiSelected && inKinshipPath ? 'is-kinship' : '',
    !selected && !multiSelected && !inKinshipPath && related ? 'is-related' : '',
    isGroupDragging ? 'is-dragging-member' : '',
    person.vefatTarihi ? 'is-deceased' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      style={{
        left: `${node.x}px`,
        top: `${node.y}px`,
        width: `${node.width}px`,
        height: `${node.height}px`,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(person.id, e.shiftKey || e.metaKey || e.ctrlKey);
        }
      }}
    >
      {hasAmbiguity && (
        <span
          className="ambiguity-dot"
          title="Aynı isimde birden fazla kişi var. Netleştirmek için karta tıklayın."
        />
      )}
      <Avatar src={person.foto} alt={displayName} size={54} />
      <div className="card-info">
        <div className="card-name" title={displayName}>
          {displayName}
        </div>
        {lifeSummary && (
          <div className="card-birth" title={lifeSummary}>
            {lifeSummary}
          </div>
        )}
        {parentsText && (
          <div className="card-parents" title={parentsText}>
            {parentsText}
          </div>
        )}
      </div>
      {hasChildren && onToggleCollapse && (
        <button
          type="button"
          className={`collapse-toggle ${collapsed ? 'is-collapsed' : ''}`}
          title={collapsed ? 'Alt dalı aç' : 'Alt dalı gizle'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse(person.id);
          }}
        >
          {collapsed ? `+${hiddenDescendantCount}` : '−'}
        </button>
      )}
    </div>
  );
};
