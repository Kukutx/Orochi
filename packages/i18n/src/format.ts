import { getFormatLocale } from './locale';

/** A number the way the language in use writes it. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions) {
  return value.toLocaleString(getFormatLocale(), options);
}

/** Date and time of a moment, on this device's clock unless a time zone is given. */
export function formatDateTime(value: Date, options?: Intl.DateTimeFormatOptions) {
  return value.toLocaleString(getFormatLocale(), options);
}

export function formatDay(value: Date, options?: Intl.DateTimeFormatOptions) {
  return value.toLocaleDateString(getFormatLocale(), options);
}

export function formatClock(value: Date, options?: Intl.DateTimeFormatOptions) {
  return value.toLocaleTimeString(getFormatLocale(), options);
}
