import { isShown, legendEntries } from './legend';

const ev = (severity: string | undefined, type: string) => ({ severity, type });

describe('legendEntries', () => {
  const events = [ev('critical', 'alert'), ev('warning', 'alert'), ev(undefined, 'deploy'), ev('critical', 'config')];
  const colors = ['#f00', '#fa0', '#888', '#f01'];

  it('lists each severity with the colour of its first event, by decreasing severity, and each type with its count', () => {
    expect(legendEntries(events, colors)).toEqual({
      severities: [
        { value: 'critical', color: '#f00', count: 2 },
        { value: 'warning', color: '#fa0', count: 1 },
      ],
      types: [
        { value: 'alert', count: 2 },
        { value: 'deploy', count: 1 },
        { value: 'config', count: 1 },
      ],
    });
  });
});

describe('isShown', () => {
  it('hides the events of a hidden severity or type', () => {
    const hidden = { severities: new Set(['warning']), types: new Set(['deploy']) };
    expect(
      [ev('critical', 'alert'), ev('warning', 'alert'), ev(undefined, 'deploy'), ev(undefined, 'log')].map((e) =>
        isShown(e, hidden)
      )
    ).toEqual([true, false, false, true]);
  });
});
