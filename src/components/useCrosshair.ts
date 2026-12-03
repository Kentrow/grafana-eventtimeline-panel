import { useCallback, useEffect, useRef, useState } from 'react';
import { BusEvent, DataHoverClearEvent, DataHoverEvent, EventBus } from '@grafana/data';

/**
 * Shared crosshair: the time of the hovered event is published for the other panels of the dashboard, and the time
 * they publish comes back as `time`, drawn as a line. The events this panel published itself are ignored.
 */
export function useCrosshair(eventBus: EventBus) {
  const [time, setTime] = useState<number>();
  const own = useRef<BusEvent | undefined>(undefined);

  useEffect(() => {
    const hover = eventBus.subscribe(DataHoverEvent, (e) => {
      if (e !== own.current) {
        const point = e.payload.point?.time;
        setTime(typeof point === 'number' ? point : undefined);
      }
    });
    const clear = eventBus.subscribe(DataHoverClearEvent, (e) => {
      if (e !== own.current) {
        setTime(undefined);
      }
    });
    return () => {
      hover.unsubscribe();
      clear.unsubscribe();
    };
  }, [eventBus]);

  const publish = useCallback(
    (hovered: number | undefined) => {
      const event =
        hovered === undefined ? new DataHoverClearEvent() : new DataHoverEvent({ point: { time: hovered } });
      own.current = event;
      eventBus.publish(event);
    },
    [eventBus]
  );

  return { time, publish };
}
