// Shared limits. The room Worker enforces these; the browser mirrors them for early feedback.
export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;

export const MIN_DURATION = SECOND;
export const MAX_DURATION = 24 * HOUR;
export const MAX_ADD = HOUR;
export const DEFAULT_DURATION = 25 * MINUTE;
export const LABEL_MAX = 80;
export const MAX_MESSAGE_BYTES = 1024;

export const COLORS = ['red', 'sage', 'ocean', 'lavender', 'golden', 'clay'];
export const DEFAULT_COLOR = 'red';
