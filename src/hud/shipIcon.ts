/** Silueta de una nave vista desde arriba: cuenta las de repuesto. */
export const SHIP_ICON = '<svg class="ship-icon" viewBox="0 0 24 28" aria-hidden="true"><path d="M12 1L15.4 11L23 20V26L15.5 23.4L14 27H10L8.5 23.4L1 26V20L8.6 11Z" fill="currentColor"/><path d="M12 8L13.6 14H10.4Z" fill="#0b0f1e"/></svg>';

/** Tantas siluetas como naves de repuesto quedan; si son muchas, una y el número. */
export const shipIcons = (count: number): string => (count > 6 ? `${SHIP_ICON}<b>×${count}</b>` : count === 0 ? '<b>None</b>' : SHIP_ICON.repeat(count));
