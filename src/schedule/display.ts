import type { ScheduleEntry, TimeOfDay } from './types.js';
import { formatCompactClock, formatCompactDateTime } from '../datetime.js';

export function formatLateDuration(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

export function fmtTime({ hour, minute }: TimeOfDay): string {
  return formatCompactClock(hour, minute);
}

export function fmtNextRun(ts: number): string {
  return formatCompactDateTime(new Date(ts));
}

export function formatSchedule(entries: ScheduleEntry[]): string {
  if (entries.length === 0) return 'No scheduled commands.';
  return entries
    .map((e) => `${e.id}  ${e.spec}  (next: ${fmtNextRun(e.nextRun)})  ${e.command}`)
    .join('\n');
}
