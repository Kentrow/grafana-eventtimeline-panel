import { PanelPlugin } from '@grafana/data';
import { TimelinePanel } from './components/TimelinePanel';
import { EventTimelineOptions } from './types';

export const plugin = new PanelPlugin<EventTimelineOptions>(TimelinePanel);
