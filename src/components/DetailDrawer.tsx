import React, { useEffect, useRef } from 'react';
import { css } from '@emotion/css';
import { dateTimeFormat, GrafanaTheme2, LinkModel } from '@grafana/data';
import { TimeZone } from '@grafana/schema';
import { Button, IconButton, useStyles2 } from '@grafana/ui';
import { EventTooltip } from './EventTooltip';
import { NormalizedEvent } from '../types';

/** What the drawer shows: the card of an event, or the list of the events of a group. */
export type DrawerContent = { kind: 'event'; index: number } | { kind: 'group'; members: number[] };

interface Props {
  content: DrawerContent;
  events: NormalizedEvent[];
  colors: string[];
  laneOf: (index: number) => string;
  deltaOf: (index: number) => { marker: string; text: string } | undefined;
  linksOf: (index: number) => LinkModel[];
  timeZone: TimeZone;
  width: number;
  onClose: () => void;
  /** An event of a group was picked: its links, or its card. */
  onPick: (index: number, e: React.MouseEvent) => void;
  onLink: (link: LinkModel, e: React.MouseEvent) => void;
}

/** Panel sliding from the right of the panel, not a modal: the card of an event and its links, or a group. */
export const DetailDrawer = (props: Props) => {
  const { content, events, colors, laneOf, deltaOf, linksOf, timeZone, width, onClose, onPick, onLink } = props;
  const styles = useStyles2(getStyles);
  const ref = useRef<HTMLDivElement>(null);
  // Focused when it opens or shows other events, not when a refresh moves them in the list.
  const shown = (content.kind === 'event' ? [content.index] : content.members).map((i) => events[i]?.id).join('\n');
  useEffect(() => ref.current?.focus(), [shown]);
  const time = (ms: number) => dateTimeFormat(ms, { format: 'HH:mm:ss', timeZone });
  const links = content.kind === 'event' ? linksOf(content.index) : [];
  return (
    <div
      ref={ref}
      tabIndex={-1}
      data-testid="detail-drawer"
      className={styles.drawer}
      style={{ width: Math.min(width, Math.max(320, width * 0.35)) }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className={styles.header}>
        <strong>{content.kind === 'event' ? 'Event' : `${content.members.length} events`}</strong>
        <IconButton name="times" aria-label="Close" onClick={onClose} />
      </div>
      <div className={styles.body}>
        {content.kind === 'event' ? (
          <>
            <EventTooltip
              event={events[content.index]}
              laneLabel={laneOf(content.index)}
              color={colors[content.index]}
              timeZone={timeZone}
              delta={deltaOf(content.index)}
            />
            {links.length > 0 && (
              <div className={styles.links}>
                {links.map((link, i) => (
                  <Button
                    key={i}
                    size="sm"
                    variant="secondary"
                    icon="external-link-alt"
                    onClick={(e) => onLink(link, e)}
                  >
                    {link.title}
                  </Button>
                ))}
              </div>
            )}
          </>
        ) : (
          <ul className={styles.list}>
            {content.members.map((index) => (
              <li key={index}>
                <button type="button" className={styles.row} onClick={(e) => onPick(index, e)}>
                  <span className={styles.swatch} style={{ background: colors[index] }} />
                  <span className={styles.title}>{events[index].title}</span>
                  <span className={styles.meta}>
                    {time(events[index].time)}
                    {events[index].severity ? ` · ${events[index].severity}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  drawer: css({
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
    display: 'flex',
    flexDirection: 'column',
    background: theme.colors.background.primary,
    borderLeft: `1px solid ${theme.colors.border.medium}`,
    boxShadow: theme.shadows.z3,
    '&:focus': { outline: 'none' },
  }),
  header: css({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: theme.spacing(1, 1, 1, 1.5),
    borderBottom: `1px solid ${theme.colors.border.weak}`,
  }),
  body: css({
    flex: 1,
    overflowY: 'auto',
    padding: theme.spacing(1, 1.5),
    fontSize: theme.typography.pxToRem(12),
  }),
  links: css({
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
    marginTop: theme.spacing(1.5),
  }),
  list: css({ listStyle: 'none', margin: 0, padding: 0 }),
  row: css({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    width: '100%',
    padding: theme.spacing(0.5),
    border: 'none',
    borderRadius: theme.shape.radius.default,
    background: 'none',
    color: theme.colors.text.primary,
    textAlign: 'left',
    cursor: 'pointer',
    '&:hover, &:focus-visible': { background: theme.colors.action.hover },
  }),
  swatch: css({ flex: 'none', width: 8, height: 8, borderRadius: '50%' }),
  title: css({ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }),
  meta: css({ flex: 'none', color: theme.colors.text.secondary }),
});
