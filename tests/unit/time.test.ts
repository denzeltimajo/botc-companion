import { describe, expect, it } from 'vitest';
import { LONGEST, byMinute, byQuarter, formatTime, secondsOf } from '../../src/game/time';

const at = (text: string): number => secondsOf(...(text.split(':').map(Number) as [number, number]));
const shown = (seconds: number): string => formatTime(seconds * 1000);

describe('the time for the day', () => {
  it('reads as minutes and seconds, however long it is', () => {
    expect([0, 5, 60, 450, 600, LONGEST].map(shown)).toEqual(['0:00', '0:05', '1:00', '7:30', '10:00', '99:59']);
    // Nothing is over before it is over.
    expect(formatTime(1)).toBe('0:01');
  });

  it('can be typed, and ninety seconds are a minute and a half', () => {
    expect(at('7:30')).toBe(450);
    expect(shown(secondsOf(7, 90))).toBe('8:30');
    expect(secondsOf(0, 0)).toBe(0);
    expect(shown(secondsOf(99, 99))).toBe('99:59');
  });

  it('goes up and down by a minute and leaves the seconds alone', () => {
    expect(shown(byMinute(at('7:20'), 1))).toBe('8:20');
    expect(shown(byMinute(at('7:20'), -1))).toBe('6:20');
    expect(shown(byMinute(at('0:20'), -1))).toBe('0:20');
    expect(shown(byMinute(at('99:20'), 1))).toBe('99:59');
  });

  it('goes to the next quarter of a minute, across the full minute', () => {
    expect(['7:00', '7:20', '7:45', '99:50'].map((t) => shown(byQuarter(at(t), 1)))).toEqual(['7:15', '7:30', '8:00', '99:59']);
    expect(['7:30', '7:20', '7:00', '0:10', '0:00', '99:59'].map((t) => shown(byQuarter(at(t), -1)))).toEqual(['7:15', '7:15', '6:45', '0:00', '0:00', '99:45']);
  });
});
