import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { css } from '@emotion/css';
import { dateTimeForTimeZone, GrafanaTheme2, IconName, isIconName, LinkModel, PanelProps } from '@grafana/data';
import { ContextMenu, linkModelToContextMenuItems, MenuItem, Portal, useStyles2, useTheme2 } from '@grafana/ui';
import { eventColors } from './colors';
import { DetailDrawer, DrawerContent } from './DetailDrawer';
import { EventGlyph, GroupGlyph, OpenEndMasks } from './EventGlyph';
import { EventTooltip } from './EventTooltip';
import { GroupTooltip } from './GroupTooltip';
import { Lane } from './Lane';
import { Legend, LEGEND_HEIGHT } from './Legend';
import { eventLinks, followLink } from './links';
import { MarkerLabel, MarkerLine } from './Marker';
import { TimeAxis } from './TimeAxis';
import { useCrosshair } from './useCrosshair';
import { useInterpolation } from './useInterpolation';
import { Target, useTimelineInteractions } from './useTimelineInteractions';
import { WarningIndicator } from './WarningIndicator';
import { resolveMarkers } from '../data/markers';
import { sanitizeOptions } from '../migrations';
import { normalize } from '../data/normalize';
import { Cluster, clusterPoints, severityRank } from '../layout/cluster';
import { GlyphBox, glyphBoxes, labelRooms } from '../layout/geometry';
import { assignLanes, labelColumnWidth, stackLanes } from '../layout/lanes';
import { Hidden, isShown, legendEntries } from '../layout/legend';
import { timeScale, timeTicks } from '../layout/scale';
import { formatDelta, timeFormatter } from '../utils/format';
import { DEFAULT_OPTIONS, EventTimelineOptions, OpenEnds } from '../types';

/** Height of the time axis, and of the band of the marker labels above it. */
const AXIS_HEIGHT = 22;
const MARKER_BAND = 20;
const RIGHT_PADDING = 12;
const PLOT_GAP = 8;
/** Below this width, the panel is compact whatever its density. */
const COMPACT_WIDTH = 500;

const NOTHING_HIDDEN: Hidden = { severities: new Set(), types: new Set() };

/** Longest time between the two clicks of a double click, in ms. */
const DOUBLE_CLICK_DELAY = 300;

/** The drawer, by the ids of its events: their places in the list change with the data. */
type DrawerRef = { kind: 'event'; id: string } | { kind: 'group'; ids: string[] };

/** The texts of the options that take the dashboard variables. */
const variableTexts = (options: Partial<EventTimelineOptions>) => [
  ...Object.values(options.queries ?? {}).flatMap((q) => (q.series?.titleTemplate ? [q.series.titleTemplate] : [])),
  ...(options.markers ?? []).flatMap((m) => [m.label, m.value]),
  ...(options.lanes ?? []).flatMap((l) => (l.label ? [l.label] : [])),
];

/** Width of the dot of a group with its count. */
const groupWidth = (group: Cluster, h: number) => Math.max(h, `×${group.members.length}`.length * 6 + 8);

/** Events of the queries and annotations on a time axis, in lanes, overlapping events stacked on rows. */
export const TimelinePanel = (props: PanelProps<EventTimelineOptions>) => {
  const { data, width, height, timeRange, timeZone, fieldConfig, replaceVariables, onChangeTimeRange, eventBus } =
    props;
  const theme = useTheme2();
  const styles = useStyles2(getStyles);

  // Saved options may lack the newer ones, or be of a wrong shape: their defaults apply. The title templates of the
  // series, the markers and the labels of the lanes take the dashboard variables, followed when they change.
  const saved = useMemo(() => sanitizeOptions(props.options), [props.options]);
  const interpolate = useInterpolation(variableTexts(saved), replaceVariables);
  const options = useMemo(() => {
    const queries = Object.fromEntries(
      Object.entries(saved.queries ?? {}).map(([refId, query]) => [
        refId,
        query.series?.titleTemplate
          ? { ...query, series: { ...query.series, titleTemplate: interpolate(query.series.titleTemplate) } }
          : query,
      ])
    );
    return {
      ...DEFAULT_OPTIONS,
      ...saved,
      queries,
      annotations: { ...DEFAULT_OPTIONS.annotations, ...saved.annotations },
    };
  }, [saved, interpolate]);
  const detailed = options.density === 'detailed' && width >= COMPACT_WIDTH;
  const from = timeRange.from.valueOf();
  const to = timeRange.to.valueOf();

  const normalized = useMemo(
    () => normalize({ series: data.series, annotations: data.annotations }, options, { from, to }),
    [data.series, data.annotations, options, from, to]
  );
  const events = normalized.events;
  const markers = useMemo(() => resolveMarkers(options.markers, interpolate), [options.markers, interpolate]);
  const warnings = useMemo(() => [...normalized.warnings, ...markers.warnings], [normalized, markers]);
  const colors = useMemo(
    () => eventColors(events, data.series, fieldConfig, theme),
    [events, data.series, fieldConfig, theme]
  );
  const iconOf = useMemo(() => {
    const icons = new Map(options.iconMap.filter((i) => isIconName(i.icon)).map((i) => [i.type, i.icon as IconName]));
    return (type: string) => icons.get(type);
  }, [options.iconMap]);

  // Local state, not saved: severities and types hidden from the legend, lanes collapsed or expanded, the drawer and
  // the menu of the links.
  const [hidden, setHidden] = useState<Hidden>(NOTHING_HIDDEN);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [drawer, setDrawer] = useState<DrawerRef>();
  const [menu, setMenu] = useState<{ x: number; y: number; links: LinkModel[] }>();
  const crosshair = useCrosshair(eventBus);

  const legend = useMemo(() => legendEntries(events, colors), [events, colors]);
  const lanes = useMemo(() => {
    const laneOptions = options.lanes.map((l) => ({ ...l, label: l.label ? interpolate(l.label) : undefined }));
    const placed = events.flatMap((e, index) =>
      isShown(e, hidden) ? [{ index, lane: e.lane, time: e.time, timeEnd: e.timeEnd }] : []
    );
    return assignLanes(placed, { ...options, lanes: laneOptions, collapsed });
  }, [events, hidden, options, interpolate, collapsed]);
  const overflowing = useMemo(
    () => new Set(lanes.flatMap((lane) => lane.items.filter((i) => i.overflow).map((i) => i.event.index))),
    [lanes]
  );
  const laneOf = useMemo(() => {
    const labels: string[] = [];
    lanes.forEach((lane) => lane.items.forEach((item) => (labels[item.event.index] = lane.label)));
    return (index: number) => labels[index] ?? events[index]?.lane ?? '';
  }, [lanes, events]);

  const visibleMarkers = markers.markers.filter((m) => m.time >= from && m.time <= to);
  const firstMarker = markers.markers[0];
  const deltaOf = useCallback(
    (index: number) =>
      options.showDeltas && firstMarker && events[index]
        ? { marker: firstMarker.label, text: formatDelta(events[index].time - firstMarker.time) }
        : undefined,
    [options.showDeltas, firstMarker, events]
  );

  const legendHeight = options.showLegend && events.length > 0 ? LEGEND_HEIGHT : 0;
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
  const clusters = useMemo(() => {
    const items = lanes.flatMap((lane, l) =>
      lane.items.map(({ event, row }) => {
        const box = boxes[event.index];
        return {
          index: event.index,
          lane: l,
          row,
          x: box.x + box.w / 2,
          point: box.point,
          rank: severityRank(events[event.index].severity),
        };
      })
    );
    return clusterPoints(items, options.clusterPx);
  }, [lanes, boxes, events, options.clusterPx]);
  // Events by id, groups by the id of their first event: what the pointer, the keyboard and the drawer are on.
  const indexOf = useMemo(() => new Map(events.map((e, i) => [e.id, i])), [events]);
  const groupOf = useMemo(() => new Map(clusters.groups.map((g) => [events[g.members[0]].id, g])), [clusters, events]);
  const drawerContent = useMemo((): DrawerContent | undefined => {
    if (drawer?.kind === 'event') {
      const index = indexOf.get(drawer.id);
      return index === undefined ? undefined : { kind: 'event', index };
    }
    const members = drawer?.ids.flatMap((id) => indexOf.get(id) ?? []) ?? [];
    return members.length ? { kind: 'group', members } : undefined;
  }, [drawer, indexOf]);
  // Its events gone with a refresh: the drawer closes, and stays closed if they come back.
  if (drawer && !drawerContent) {
    setDrawer(undefined);
  }
  // Room right of each single dot for its title, in the detailed mode, up to the next single or group.
  const rooms = useMemo(() => {
    if (!detailed) {
      return undefined;
    }
    const drawn: GlyphBox[] = [
      ...clusters.singles.map((i) => boxes[i]),
      ...clusters.groups.map((g) => {
        const box = boxes[g.top];
        const w = groupWidth(g, box.h);
        return { ...box, x: g.x - w / 2, w, point: false };
      }),
    ];
    const roomOf = labelRooms(drawn, x1);
    const byIndex: number[] = [];
    clusters.singles.forEach((index, i) => (byIndex[index] = roomOf[i]));
    return byIndex;
  }, [detailed, clusters, boxes, x1]);
  const scrollHeight = Math.max(0, height - axisHeight - legendHeight);
  const lanesHeight = Math.max(stack.total, scrollHeight);

  const linksOf = useCallback(
    (index: number) => eventLinks(events[index], data.series, { replaceVariables, timeZone }),
    [events, data.series, replaceVariables, timeZone]
  );

  /** An event picked: its only link is followed, several are listed in a menu, none opens its card. */
  const openEvent = useCallback(
    (index: number, e: React.MouseEvent | React.KeyboardEvent) => {
      const links = linksOf(index);
      if (links.length === 1) {
        followLink(links[0], e as React.MouseEvent);
      } else if (links.length > 1) {
        setMenu({ ...pointOf(e), links });
      } else {
        setDrawer({ kind: 'event', id: events[index].id });
      }
    },
    [linksOf, events]
  );

  // A click on a bar with one link waits for a second one: a double click zooms on the bar without following the link.
  const pendingClick = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancelClick = () => {
    clearTimeout(pendingClick.current);
    pendingClick.current = undefined;
  };
  useEffect(() => cancelClick, []);
  const clickEvent = (index: number, e: React.MouseEvent | React.KeyboardEvent) => {
    const waits = 'detail' in e && 'clientX' in e && events[index].timeEnd !== undefined && linksOf(index).length === 1;
    if (!waits) {
      openEvent(index, e);
    } else if (e.detail <= 1) {
      cancelClick();
      pendingClick.current = setTimeout(() => {
        pendingClick.current = undefined;
        openEvent(index, e);
      }, DOUBLE_CLICK_DELAY);
    }
  };

  const { wrapperRef, hover, selection, handlers } = useTimelineInteractions({
    scale,
    x0,
    x1,
    onChangeTimeRange,
    onHover: (target) =>
      crosshair.publish(
        target === undefined
          ? undefined
          : events[(target.kind === 'event' ? indexOf.get(target.id) : groupOf.get(target.id)?.top) ?? -1]?.time
      ),
    onActivate: (target: Target, e) => {
      if (target.kind === 'lane') {
        const lane = lanes.find((l) => l.name === target.name);
        setCollapsed((c) => ({ ...c, [target.name]: !lane?.collapsed }));
      } else if (target.kind === 'group') {
        const group = groupOf.get(target.id);
        if (group) {
          setDrawer({ kind: 'group', ids: group.members.map((i) => events[i].id) });
        }
      } else {
        const index = indexOf.get(target.id);
        if (index !== undefined) {
          clickEvent(index, e);
        }
      }
    },
    onDoubleClick: (target) => {
      const index = target.kind === 'event' ? indexOf.get(target.id) : undefined;
      const event = index === undefined ? undefined : events[index];
      if (event?.timeEnd !== undefined) {
        cancelClick();
        const margin = (event.timeEnd - event.time) / 10;
        onChangeTimeRange({ from: event.time - margin, to: event.timeEnd + margin });
      }
    },
    onEscape: () => {
      setDrawer(undefined);
      setMenu(undefined);
    },
  });

  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const masks: Record<OpenEnds, string> = useMemo(
    () => ({ start: `etl-${id}-start`, end: `etl-${id}-end`, both: `etl-${id}-both` }),
    [id]
  );

  // Singles and groups, in time order: the order of the keyboard.
  const glyphs = useMemo(() => {
    const time = timeFormatter((ms) => dateTimeForTimeZone(timeZone, ms).utcOffset());
    // A few colours for thousands of events: their contrast colour is computed once each.
    const contrasts = new Map<string, string>();
    const contrastOf = (color: string) => {
      let contrast = contrasts.get(color);
      if (contrast === undefined) {
        contrast = theme.colors.getContrastText(color);
        contrasts.set(color, contrast);
      }
      return contrast;
    };
    const singles = clusters.singles.map((index) => {
      const event = events[index];
      return {
        time: event.time,
        element: (
          <EventGlyph
            key={`e-${event.id}`}
            id={event.id}
            box={boxes[index]}
            color={colors[index]}
            title={event.title}
            delta={detailed ? deltaOf(index)?.text : undefined}
            label={`${event.title}, ${laneOf(index)}, ${time(event.time)}`}
            open={event.open}
            masks={masks}
            textColor={contrastOf(colors[index])}
            labelColor={theme.colors.text.primary}
            icon={iconOf(event.type)}
            labelRoom={rooms?.[index]}
            overflow={overflowing.has(index)}
          />
        ),
      };
    });
    const groups = clusters.groups.map((group) => {
      const first = events[group.members[0]];
      const box = boxes[group.top];
      return {
        time: first.time,
        element: (
          <GroupGlyph
            key={`g-${first.id}`}
            id={first.id}
            x={group.x}
            y={box.y}
            h={box.h}
            count={group.members.length}
            color={colors[group.top]}
            textColor={contrastOf(colors[group.top])}
            label={`${group.members.length} events, ${laneOf(group.members[0])}, from ${time(first.time)}`}
          />
        ),
      };
    });
    return [...singles, ...groups].sort((a, b) => a.time - b.time).map((g) => g.element);
  }, [clusters, events, boxes, colors, masks, timeZone, theme, laneOf, iconOf, rooms, detailed, deltaOf, overflowing]);

  if (events.length === 0) {
    return (
      <div className={styles.empty} style={{ width, height }} data-testid="event-timeline-empty">
        No events in this time range
        <WarningIndicator warnings={warnings} />
      </div>
    );
  }

  const markerColor = (color?: string) => theme.visualization.getColorByName(color || 'text');
  // What is hovered, if a refresh left it there.
  const hoverIndex = hover?.target.kind === 'event' ? indexOf.get(hover.target.id) : undefined;
  const hoverGroup = hover?.target.kind === 'group' ? groupOf.get(hover.target.id) : undefined;
  const hoverBox =
    hoverIndex !== undefined
      ? boxes[hoverIndex]
      : hoverGroup
        ? {
            ...boxes[hoverGroup.top],
            x: hoverGroup.x - groupWidth(hoverGroup, boxes[hoverGroup.top].h) / 2,
            w: groupWidth(hoverGroup, boxes[hoverGroup.top].h),
            point: true,
          }
        : undefined;
  const crosshairX =
    crosshair.time !== undefined && crosshair.time >= from && crosshair.time <= to
      ? scale.toPx(crosshair.time)
      : undefined;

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
        <svg width={width} height={lanesHeight} data-testid="lanes" data-x0={x0} data-x1={x1} className={styles.lanes}>
          <OpenEndMasks masks={masks} />
          {lanes.map((lane, i) => (
            <Lane
              key={lane.name}
              name={lane.name}
              label={lane.label}
              top={stack.tops[i]}
              height={stack.heights[i]}
              width={width}
              labelWidth={labelWidth}
              color={lane.color}
              collapsed={lane.collapsed}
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
          {crosshairX !== undefined && (
            <line
              data-testid="crosshair"
              x1={crosshairX}
              x2={crosshairX}
              y1={0}
              y2={lanesHeight}
              stroke={theme.colors.text.secondary}
              strokeDasharray="4 3"
              pointerEvents="none"
            />
          )}
          {hoverBox && (
            <rect
              x={hoverBox.x - 2}
              y={hoverBox.y - 2}
              width={hoverBox.w + 4}
              height={hoverBox.h + 4}
              rx={hoverBox.point ? hoverBox.h / 2 + 2 : 4}
              fill="none"
              stroke={theme.colors.primary.border}
              strokeWidth={2}
              pointerEvents="none"
            />
          )}
        </svg>
      </div>
      {legendHeight > 0 && (
        <Legend
          entries={legend}
          hidden={hidden}
          iconOf={iconOf}
          onToggle={(kind, value) =>
            setHidden((h) => {
              const next = new Set(h[kind]);
              if (!next.delete(value)) {
                next.add(value);
              }
              return { ...h, [kind]: next };
            })
          }
        />
      )}
      {selection && (
        <div
          data-testid="selection"
          className={styles.selection}
          style={{ left: selection.from, width: selection.to - selection.from, height }}
        />
      )}
      {hover && (hoverIndex !== undefined || hoverGroup) && !drawerContent && (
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
            {hoverIndex !== undefined ? (
              <EventTooltip
                event={events[hoverIndex]}
                laneLabel={laneOf(hoverIndex)}
                color={colors[hoverIndex]}
                timeZone={timeZone}
                delta={deltaOf(hoverIndex)}
              />
            ) : (
              hoverGroup && (
                <GroupTooltip
                  events={hoverGroup.members.map((i) => events[i])}
                  colors={hoverGroup.members.map((i) => colors[i])}
                  timeZone={timeZone}
                />
              )
            )}
          </div>
        </Portal>
      )}
      {drawerContent && (
        <DetailDrawer
          content={drawerContent}
          events={events}
          colors={colors}
          laneOf={laneOf}
          deltaOf={deltaOf}
          linksOf={linksOf}
          timeZone={timeZone}
          width={width}
          onClose={() => setDrawer(undefined)}
          onPick={openEvent}
          onLink={followLink}
        />
      )}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(undefined)}
          renderMenuItems={() =>
            linkModelToContextMenuItems(() => menu.links).map((item, i) => <MenuItem key={i} {...item} />)
          }
        />
      )}
      <WarningIndicator warnings={warnings} />
    </div>
  );
};

/** Where to open a menu: at the pointer, or at the centre of the element focused with the keyboard. */
function pointOf(e: React.MouseEvent | React.KeyboardEvent) {
  if ('clientX' in e) {
    return { x: e.clientX, y: e.clientY };
  }
  const rect = e.target instanceof Element ? e.target.getBoundingClientRect() : undefined;
  return { x: rect ? rect.left + rect.width / 2 : 0, y: rect ? rect.top + rect.height / 2 : 0 };
}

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
  lanes: css({
    display: 'block',
    '[data-event], [data-group], [data-lane-toggle]': { outline: 'none' },
    '[data-event]:focus-visible > :first-child, [data-group]:focus-visible > :first-child': {
      stroke: theme.colors.primary.border,
      strokeWidth: 2,
    },
    '[data-lane-toggle]:focus-visible text': { textDecoration: 'underline' },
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
