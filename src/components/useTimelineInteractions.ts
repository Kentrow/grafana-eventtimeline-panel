import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AbsoluteTimeRange, LinkModel } from '@grafana/data';
import { TimeScale } from '../layout/scale';

interface Options {
  scale: TimeScale;
  /** Abscissas of the plot: a selection starts between them. */
  x0: number;
  x1: number;
  /** Links of an event, by index. */
  linksOf: (index: number) => LinkModel[];
  /** Bounds of an interval event, by index; none for an instant event. */
  intervalOf: (index: number) => { from: number; to: number } | undefined;
  onChangeTimeRange: (range: AbsoluteTimeRange) => void;
  follow: (link: LinkModel, event: React.MouseEvent) => void;
}

export interface Hover {
  index: number;
  /** Pointer, relative to the panel. */
  x: number;
  y: number;
}

export interface Menu {
  /** Pointer, in the viewport. */
  x: number;
  y: number;
  links: LinkModel[];
}

/** A press that moves less than this, in px, is a click. */
const DRAG_THRESHOLD = 3;

const eventIndex = (target: EventTarget | null) => {
  const element = target instanceof Element ? target.closest('[data-event]') : null;
  return element ? Number(element.getAttribute('data-event')) : undefined;
};

/**
 * Pointer interactions of the timeline: the card of the hovered event, its links on click, a range selected with the
 * pointer and an interval on double click to zoom the dashboard. The handlers are delegated to the panel, not set on
 * each event.
 */
export function useTimelineInteractions({ scale, x0, x1, linksOf, intervalOf, onChangeTimeRange, follow }: Options) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover>();
  const [menu, setMenu] = useState<Menu>();
  const [selection, setSelection] = useState<{ from: number; to: number }>();
  const drag = useRef<{ start: number; moved: boolean } | undefined>(undefined);
  const suppressClick = useRef(false);

  const localX = (clientX: number) => clientX - (wrapperRef.current?.getBoundingClientRect().left ?? 0);
  const clamp = useCallback((x: number) => Math.min(x1, Math.max(x0, x)), [x0, x1]);

  const onMouseMove = (e: React.MouseEvent) => {
    if (drag.current) {
      return;
    }
    const index = eventIndex(e.target);
    if (index === undefined) {
      setHover(undefined);
      return;
    }
    const rect = wrapperRef.current?.getBoundingClientRect();
    setHover({ index, x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) });
  };

  const onMouseLeave = () => {
    if (!drag.current) {
      setHover(undefined);
    }
  };

  const onMouseDown = (e: React.MouseEvent) => {
    const x = localX(e.clientX);
    if (e.button !== 0 || x < x0 || x > x1) {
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
        setHover(undefined);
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
    const index = eventIndex(e.target);
    if (index === undefined) {
      return;
    }
    const links = linksOf(index);
    if (links.length === 1) {
      follow(links[0], e);
    } else if (links.length > 1) {
      setMenu({ x: e.clientX, y: e.clientY, links });
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const index = eventIndex(e.target);
    const interval = index === undefined ? undefined : intervalOf(index);
    if (interval) {
      const margin = (interval.to - interval.from) / 10;
      onChangeTimeRange({ from: interval.from - margin, to: interval.to + margin });
    }
  };

  return {
    wrapperRef,
    hover,
    menu,
    closeMenu: () => setMenu(undefined),
    selection,
    handlers: { onMouseMove, onMouseLeave, onMouseDown, onClick, onDoubleClick },
  };
}
