import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AbsoluteTimeRange } from '@grafana/data';
import { TimeScale } from '../layout/scale';

/**
 * What the pointer or the keyboard is on: an event by its id, a group by the id of its first event, or the label of a
 * lane. Ids, not places in the list of events: after a refresh of the data, the same place can hold another event.
 */
export type Target = { kind: 'event'; id: string } | { kind: 'group'; id: string } | { kind: 'lane'; name: string };

export interface Hover {
  target: Extract<Target, { kind: 'event' | 'group' }>;
  /** Pointer, in the viewport. */
  x: number;
  y: number;
}

interface Options {
  scale: TimeScale;
  /** Abscissas of the plot: a selection starts between them. */
  x0: number;
  x1: number;
  onChangeTimeRange: (range: AbsoluteTimeRange) => void;
  /** The pointer came onto an event or a group, or left them. */
  onHover: (target: Hover['target'] | undefined) => void;
  /** Click, or Enter on the focused element. */
  onActivate: (target: Target, e: React.MouseEvent | React.KeyboardEvent) => void;
  onDoubleClick: (target: Target) => void;
  onEscape: () => void;
}

/** A press that moves less than this, in px, is a click. */
const DRAG_THRESHOLD = 3;

export function targetOf(element: EventTarget | null): Target | undefined {
  const found = element instanceof Element ? element.closest('[data-event],[data-group],[data-lane-toggle]') : null;
  if (!found) {
    return undefined;
  }
  if (found.hasAttribute('data-lane-toggle')) {
    return { kind: 'lane', name: found.getAttribute('data-lane-toggle')! };
  }
  return found.hasAttribute('data-group')
    ? { kind: 'group', id: found.getAttribute('data-group')! }
    : { kind: 'event', id: found.getAttribute('data-event')! };
}

const sameTarget = (a: Hover['target'] | undefined, b: Hover['target'] | undefined) =>
  a?.kind === b?.kind && a?.id === b?.id;

/**
 * Pointer and keyboard interactions of the timeline: hover, click and Enter, a range selected with the pointer, double
 * click, Escape. The handlers are delegated to the panel, not set on each event.
 */
export function useTimelineInteractions({
  scale,
  x0,
  x1,
  onChangeTimeRange,
  onHover,
  onActivate,
  onDoubleClick,
  onEscape,
}: Options) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover>();
  const [selection, setSelection] = useState<{ from: number; to: number }>();
  const drag = useRef<{ start: number; moved: boolean } | undefined>(undefined);
  const suppressClick = useRef(false);
  const hovered = useRef<Hover['target'] | undefined>(undefined);

  const localX = (clientX: number) => clientX - (wrapperRef.current?.getBoundingClientRect().left ?? 0);
  const clamp = useCallback((x: number) => Math.min(x1, Math.max(x0, x)), [x0, x1]);
  const changeHover = (next: Hover | undefined) => {
    setHover(next);
    if (!sameTarget(hovered.current, next?.target)) {
      hovered.current = next?.target;
      onHover(next?.target);
    }
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (drag.current) {
      return;
    }
    const target = targetOf(e.target);
    changeHover(target && target.kind !== 'lane' ? { target, x: e.clientX, y: e.clientY } : undefined);
  };

  const onMouseLeave = () => {
    if (!drag.current) {
      changeHover(undefined);
    }
  };

  const onMouseDown = (e: React.MouseEvent) => {
    const x = localX(e.clientX);
    if (e.button !== 0 || x < x0 || x > x1 || targetOf(e.target)?.kind === 'lane') {
      return;
    }
    drag.current = { start: x, moved: false };
  };

  useEffect(() => {
    const move = (e: MouseEvent) => {
      const current = drag.current;
      if (!current) {
        return;
      }
      const x = clamp(localX(e.clientX));
      if (current.moved || Math.abs(x - current.start) > DRAG_THRESHOLD) {
        current.moved = true;
        setSelection({ from: Math.min(current.start, x), to: Math.max(current.start, x) });
      }
    };
    const up = (e: MouseEvent) => {
      const current = drag.current;
      drag.current = undefined;
      if (!current?.moved) {
        return;
      }
      suppressClick.current = true;
      setSelection(undefined);
      const x = clamp(localX(e.clientX));
      const [a, b] = [Math.min(current.start, x), Math.max(current.start, x)];
      if (b - a > DRAG_THRESHOLD) {
        onChangeTimeRange({ from: Math.round(scale.toTime(a)), to: Math.round(scale.toTime(b)) });
      }
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
  }, [clamp, scale, onChangeTimeRange]);

  const onClick = (e: React.MouseEvent) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    const target = targetOf(e.target);
    if (target) {
      onActivate(target, e);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onEscape();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const target = targetOf(e.target);
      if (target) {
        e.preventDefault();
        onActivate(target, e);
      }
    }
  };

  const onDoubleClickHandler = (e: React.MouseEvent) => {
    const target = targetOf(e.target);
    if (target) {
      onDoubleClick(target);
    }
  };

  return {
    wrapperRef,
    hover,
    selection,
    handlers: { onMouseMove, onMouseLeave, onMouseDown, onClick, onKeyDown, onDoubleClick: onDoubleClickHandler },
  };
}
