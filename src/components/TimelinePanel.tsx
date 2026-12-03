import React, { useCallback, useId, useMemo } from 'react';
import { css } from '@emotion/css';
import { dateTimeForTimeZone, dateTimeFormat, GrafanaTheme2, PanelProps } from '@grafana/data';
import { ContextMenu, linkModelToContextMenuItems, MenuItem, Portal, useStyles2, useTheme2 } from '@grafana/ui';
import { eventColors } from './colors';
import { EventGlyph, OpenEndMasks } from './EventGlyph';
import { EventTooltip } from './EventTooltip';
import { Lane } from './Lane';
import { eventLinks, followLink } from './links';
import { MarkerLabel, MarkerLine } from './Marker';
import { TimeAxis } from './TimeAxis';
import { useTimelineInteractions } from './useTimelineInteractions';
import { WarningIndicator } from './WarningIndicator';
import { resolveMarkers } from '../data/markers';
import { normalize } from '../data/normalize';
import { glyphBoxes } from '../layout/geometry';
import { assignLanes, labelColumnWidth, stackLanes } from '../layout/lanes';
import { timeScale, timeTicks } from '../layout/scale';
import { DEFAULT_OPTIONS, EventTimelineOptions, OpenEnds } from '../types';

/** Height of the time axis, and of the band of the marker labels above it. */
const AXIS_HEIGHT = 22;
const MARKER_BAND = 20;
const RIGHT_PADDING = 12;
const PLOT_GAP = 8;

/** Events of the queries and annotations on a time axis, in lanes, overlapping events stacked on rows. */
export const TimelinePanel = (props: PanelProps<EventTimelineOptions>) => {
  const { data, width, height, timeRange, timeZone, fieldConfig, replaceVariables, onChangeTimeRange } = props;
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  // Saved options may lack the newer ones; the title templates of the series take the dashboard variables.
  const options = useMemo(() => {
    const queries = Object.fromEntries(
      Object.entries(props.options.queries ?? {}).map(([refId, query]) => [
        refId,
        query.series?.titleTemplate
          ? { ...query, series: { ...query.series, titleTemplate: replaceVariables(query.series.titleTemplate) } }
          : query,
      ])
    );
    return {
      ...DEFAULT_OPTIONS,
      ...props.options,
      queries,
      annotations: { ...DEFAULT_OPTIONS.annotations, ...props.options.annotations },
    };
  }, [props.options, replaceVariables]);
  const from = timeRange.from.valueOf();
  const to = timeRange.to.valueOf();

  const normalized = useMemo(
    () => normalize({ series: data.series, annotations: data.annotations }, options, { from, to }),
    [data.series, data.annotations, options, from, to]
  );
  const events = normalized.events;
  const markers = useMemo(
    () => resolveMarkers(options.markers, (text) => replaceVariables(text)),
    [options.markers, replaceVariables]
  );
  const warnings = useMemo(() => [...normalized.warnings, ...markers.warnings], [normalized, markers]);
  const colors = useMemo(
    () => eventColors(events, data.series, fieldConfig, theme),
    [events, data.series, fieldConfig, theme]
  );

  const lanes = useMemo(() => {
    const laneOptions = options.lanes.map((l) => ({ ...l, label: l.label ? replaceVariables(l.label) : undefined }));
    const placed = events.map((e, index) => ({ index, lane: e.lane, time: e.time, timeEnd: e.timeEnd }));
    return assignLanes(placed, { ...options, lanes: laneOptions });
  }, [events, options, replaceVariables]);
  const laneOf = useMemo(() => {
    const labels: string[] = [];
    lanes.forEach((lane) => lane.items.forEach((item) => (labels[item.event.index] = lane.label)));
    return labels;
  }, [lanes]);

  const visibleMarkers = markers.markers.filter((m) => m.time >= from && m.time <= to);
  const axisHeight = AXIS_HEIGHT + (visibleMarkers.length ? MARKER_BAND : 0);
  const labelWidth = labelColumnWidth(
    lanes.map((l) => l.label),
    width
  );
  const x0 = labelWidth + PLOT_GAP;
  const x1 = Math.max(x0 + 1, width - RIGHT_PADDING);
  const scale = useMemo(() => timeScale({ from, to }, x0, x1), [from, to, x0, x1]);
  const ticks = useMemo(
    () => timeTicks({ from, to }, x1 - x0, (ms) => dateTimeForTimeZone(timeZone, ms).utcOffset()),
    [from, to, x0, x1, timeZone]
  );
  const stack = useMemo(() => stackLanes(lanes, options.rowHeight), [lanes, options.rowHeight]);
  const boxes = useMemo(
    () => glyphBoxes(lanes, stack.tops, scale, options.rowHeight, events.length),
    [lanes, stack, scale, options.rowHeight, events.length]
  );
  const scrollHeight = Math.max(0, height - axisHeight);
  const lanesHeight = Math.max(stack.total, scrollHeight);

  const linksOf = useCallback(
    (index: number) => eventLinks(events[index], data.series, { replaceVariables, timeZone }),
    [events, data.series, replaceVariables, timeZone]
  );
  const intervalOf = useCallback(
    (index: number) => {
      const e = events[index];
      return e?.timeEnd !== undefined ? { from: e.time, to: e.timeEnd } : undefined;
    },
    [events]
  );
  const { wrapperRef, hover, menu, closeMenu, selection, handlers } = useTimelineInteractions({
    scale,
    x0,
    x1,
    linksOf,
    intervalOf,
    onChangeTimeRange,
    follow: followLink,
  });

  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const masks: Record<OpenEnds, string> = useMemo(
    () => ({ start: `etl-${id}-start`, end: `etl-${id}-end`, both: `etl-${id}-both` }),
    [id]
  );

  const glyphs = useMemo(
    () =>
      events.map((event, index) => (
        <EventGlyph
          key={`${event.id}-${index}`}
          index={index}
          box={boxes[index]}
          color={colors[index]}
          title={event.title}
          label={`${event.title}, ${event.lane}, ${dateTimeFormat(event.time, { format: 'YYYY-MM-DD HH:mm:ss', timeZone })}`}
          open={event.open}
          masks={masks}
          textColor={theme.colors.getContrastText(colors[index])}
        />
      )),
    [events, boxes, colors, masks, timeZone, theme]
  );

  if (events.length === 0) {
    return (
      <div className={styles.empty} style={{ width, height }} data-testid="event-timeline-empty">
        No events in this time range
        <WarningIndicator warnings={warnings} />
      </div>
    );
  }

  const hovered = hover !== undefined ? events[hover.index] : undefined;
  const hoveredBox = hover !== undefined ? boxes[hover.index] : undefined;
  const markerColor = (color?: string) => theme.visualization.getColorByName(color || 'text');

  return (
    <div
      ref={wrapperRef}
      className={styles.wrapper}
      style={{ width, height }}
      data-testid="event-timeline"
      {...handlers}
    >
      <svg width={width} height={axisHeight} className={styles.axis}>
        {visibleMarkers.map((m, i) => (
          <MarkerLabel key={i} x={scale.toPx(m.time)} label={m.label} color={markerColor(m.color)} theme={theme} />
        ))}
        <TimeAxis ticks={ticks} toPx={scale.toPx} y={axisHeight - 7} timeZone={timeZone} theme={theme} />
      </svg>
      <div className={styles.scroller} style={{ height: scrollHeight }}>
        <svg width={width} height={lanesHeight} data-testid="lanes" data-x0={x0} data-x1={x1}>
          <OpenEndMasks masks={masks} />
          {lanes.map((lane, i) => (
            <Lane
              key={lane.name}
              label={lane.label}
              top={stack.tops[i]}
              height={stack.heights[i]}
              width={width}
              labelWidth={labelWidth}
              color={lane.color}
              striped={i % 2 === 1}
              theme={theme}
            />
          ))}
          <g stroke={theme.colors.border.weak} pointerEvents="none">
            {ticks.values.map((ms) => (
              <line key={ms} x1={scale.toPx(ms)} x2={scale.toPx(ms)} y1={0} y2={lanesHeight} />
            ))}
          </g>
          {visibleMarkers.map((m, i) => (
            <MarkerLine key={i} x={scale.toPx(m.time)} height={lanesHeight} color={markerColor(m.color)} />
          ))}
          {glyphs}
          {hoveredBox && (
            <rect
              x={hoveredBox.x - 2}
              y={hoveredBox.y - 2}
              width={hoveredBox.w + 4}
              height={hoveredBox.h + 4}
              rx={hoveredBox.point ? hoveredBox.h / 2 + 2 : 4}
              fill="none"
              stroke={theme.colors.primary.border}
              strokeWidth={2}
              pointerEvents="none"
            />
          )}
        </svg>
      </div>
      {selection && (
        <div
          data-testid="selection"
          className={styles.selection}
          style={{ left: selection.from, width: selection.to - selection.from, height }}
        />
      )}
      {hovered && hover && (
        // In a portal, so that the panel does not cut it; on the side of the pointer with the most room.
        <Portal>
          <div
            className={styles.tooltip}
            style={{
              left: hover.x,
              top: hover.y,
              transform: `translate(${hover.x > window.innerWidth / 2 ? 'calc(-100% - 12px)' : '12px'}, ${hover.y > window.innerHeight / 2 ? 'calc(-100% - 12px)' : '12px'})`,
            }}
          >
            <EventTooltip
              event={hovered}
              laneLabel={laneOf[hover.index]}
              color={colors[hover.index]}
              timeZone={timeZone}
            />
          </div>
        </Portal>
      )}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={closeMenu}
          renderMenuItems={() =>
            linkModelToContextMenuItems(() => menu.links).map((item, i) => <MenuItem key={i} {...item} />)
          }
        />
      )}
      <WarningIndicator warnings={warnings} />
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  wrapper: css({
    position: 'relative',
    overflow: 'hidden',
    userSelect: 'none',
  }),
  axis: css({
    display: 'block',
  }),
  scroller: css({
    overflowY: 'auto',
    overflowX: 'hidden',
  }),
  empty: css({
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: theme.colors.text.secondary,
  }),
  selection: css({
    position: 'absolute',
    top: 0,
    background: theme.colors.primary.transparent,
    borderLeft: `1px solid ${theme.colors.primary.border}`,
    borderRight: `1px solid ${theme.colors.primary.border}`,
    pointerEvents: 'none',
  }),
  tooltip: css({
    position: 'fixed',
    // Its own width, not the room left up to the edge of the panel: it is moved to the left of the pointer there.
    width: 'max-content',
    maxWidth: 420,
    zIndex: theme.zIndex.tooltip,
    padding: theme.spacing(1),
    background: theme.colors.background.elevated,
    border: `1px solid ${theme.colors.border.weak}`,
    borderRadius: theme.shape.radius.default,
    boxShadow: theme.shadows.z3,
    fontSize: theme.typography.pxToRem(12),
    pointerEvents: 'none',
  }),
});
