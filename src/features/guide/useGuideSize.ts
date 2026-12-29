import { useState } from 'react';

/** From everything at a glance to letters for a wall. What they mean is in the style sheet. */
export const SIZES = [
  { value: 'xs', label: 'XS', name: 'Extra small' },
  { value: 's', label: 'S', name: 'Small' },
  { value: 'm', label: 'M', name: 'Medium' },
  { value: 'l', label: 'L', name: 'Large' },
  { value: 'xl', label: 'XL', name: 'Extra large, for a wall' },
] as const;
export type GuideSize = (typeof SIZES)[number]['value'];

const KEY = 'belfry.guideSize';

function load(): GuideSize {
  try {
    const saved = localStorage.getItem(KEY);
    return SIZES.find(({ value }) => value === saved)?.value ?? 'm';
  } catch {
    return 'm';
  }
}

/** How large the icons and the text are. It belongs to the reader's own device, and stays until they change it. */
export function useGuideSize(): [GuideSize, (size: GuideSize) => void] {
  const [size, setSize] = useState(load);
  return [
    size,
    (next) => {
      setSize(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Private browsing: it lasts until the page is closed.
      }
    },
  ];
}
