import React, { useRef } from 'react';
import { fullName } from '../engine/normalize';
import { getDepartmentColor } from '../org/departments';
import type { LayoutNode, OrgMember } from '../types';
import { Avatar } from './Avatar';

interface OrgCardProps {
  member: OrgMember;
  node: LayoutNode;
  totalReports: number;
  selected: boolean;
  multiSelected?: boolean;
  related: boolean;
  dimmedByFilter?: boolean;
  isGroupDragging?: boolean;
  hasAmbiguity: boolean;
  hasReports?: boolean;
  collapsed?: boolean;
  hiddenDescendantCount?: number;
  scale: number;
  onSelect: (id: string, additive: boolean) => void;
  onDragStart: (id: string) => void;
  onDragMove: (dx: number, dy: number) => void;
  onDragEnd: (id: string, dx: number, dy: number) => void;
  onToggleCollapse?: (id: string) => void;
}

export const OrgCard: React.FC<OrgCardProps> = ({
  member,
  node,
  totalReports,
  selected,
  multiSelected = false,
  related,
  dimmedByFilter = false,
  isGroupDragging = false,
  hasAmbiguity,
  hasReports = false,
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
      onDragStart(member.id);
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
      onSelect(member.id, e.shiftKey || e.metaKey || e.ctrlKey);
      return;
    }

    const dx = (e.clientX - drag.startClientX) / scale;
    const dy = (e.clientY - drag.startClientY) / scale;
    onDragEnd(member.id, Math.round(dx), Math.round(dy));
  };

  const displayName = member.acikPozisyon
    ? fullName(member) || 'Açık Pozisyon'
    : fullName(member) || 'İsimsiz';

  const deptColor = getDepartmentColor(member.departman);
  const subParts = [
    member.departman,
    totalReports > 0 ? `${totalReports} kişi` : '',
  ].filter(Boolean);

  const className = [
    'person-card',
    'org-card',
    member.acikPozisyon ? 'is-vacant' : '',
    selected ? 'is-selected' : '',
    !selected && multiSelected ? 'is-multi-selected' : '',
    !selected && !multiSelected && related ? 'is-related' : '',
    dimmedByFilter ? 'is-filter-dimmed' : '',
    isGroupDragging ? 'is-dragging-member' : '',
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
        borderLeftColor: deptColor,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(member.id, e.shiftKey || e.metaKey || e.ctrlKey);
        }
      }}
    >
      {hasAmbiguity && (
        <span
          className="ambiguity-dot"
          title="Aynı isimde birden fazla yönetici var. Netleştirmek için karta tıklayın."
        />
      )}
      <Avatar src={member.foto} alt={displayName} size={52} />
      <div className="card-info">
        <div className="card-name" title={displayName}>
          {displayName}
        </div>
        {member.unvan && (
          <div className="card-role" title={member.unvan}>
            {member.unvan}
          </div>
        )}
        {subParts.length > 0 && (
          <div className="card-dept-row">
            <span
              className="dept-dot"
              style={{ backgroundColor: deptColor }}
            />
            <span className="card-parents" title={subParts.join(' · ')}>
              {subParts.join(' · ')}
            </span>
          </div>
        )}
      </div>
      {hasReports && onToggleCollapse && (
        <button
          type="button"
          className={`collapse-toggle ${collapsed ? 'is-collapsed' : ''}`}
          title={collapsed ? 'Ekibi aç' : 'Ekibi gizle'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse(member.id);
          }}
        >
          {collapsed ? `+${hiddenDescendantCount}` : '−'}
        </button>
      )}
    </div>
  );
};
