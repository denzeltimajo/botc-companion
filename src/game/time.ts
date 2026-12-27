export const formatTime = (ms: number): string => {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

/** The longest time the timer can be set to, in seconds: two digits of minutes. */
export const LONGEST = 99 * 60 + 59;

const within = (seconds: number): number => Math.max(0, Math.min(LONGEST, seconds));

/** Minutes and seconds as somebody has typed them. Ninety seconds are a minute and a half. */
export const secondsOf = (minutes: number, seconds: number): number => within(minutes * 60 + seconds);

/** One minute more or less. Below the first one the seconds stay as they are. */
export const byMinute = (seconds: number, by: 1 | -1): number => (by < 0 && seconds < 60 ? seconds : within(seconds + by * 60));

/** On or back to the next quarter of a minute. */
export const byQuarter = (seconds: number, by: 1 | -1): number => within((by > 0 ? Math.floor(seconds / 15) + 1 : Math.ceil(seconds / 15) - 1) * 15);
