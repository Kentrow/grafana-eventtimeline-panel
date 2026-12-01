import React from 'react';
import { render, screen } from '@testing-library/react';
import { TimelinePanel } from './TimelinePanel';
import { panelProps } from '../testing/panel';

describe('TimelinePanel', () => {
  it('says so when there is no event, without error', () => {
    render(<TimelinePanel {...panelProps([])} />);
    expect(screen.getByText('No events in this time range')).toBeInTheDocument();
  });
});
