import { BreakSlot, DayName, ScheduleSettings } from '../types';

export function slotKey(day: DayName, jp: number): string {
  return `${day}|${jp}`;
}

export function parseTimeToMinutes(timeStr: string): number {
  const parts = timeStr.split(':').map(Number);
  const h = Number.isFinite(parts[0]) ? parts[0] : 7;
  const m = Number.isFinite(parts[1]) ? parts[1] : 0;
  return h * 60 + m;
}

export function formatMinutes(total: number): string {
  const normalized = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface PeriodTimelineRow {
  type: 'jp' | 'break';
  jp?: number;
  startTime: string;
  endTime: string;
  label: string;
  durationMinutes: number;
}

export function buildPeriodTimeline(settings: ScheduleSettings): PeriodTimelineRow[] {
  const rows: PeriodTimelineRow[] = [];
  const breaksByAfter = new Map<number, BreakSlot[]>();
  for (const brk of settings.breaks) {
    const list = breaksByAfter.get(brk.afterJP) || [];
    list.push(brk);
    breaksByAfter.set(brk.afterJP, list);
  }

  let cursor = parseTimeToMinutes(settings.startTime);

  for (let jp = 1; jp <= settings.jpPerDay; jp++) {
    const start = formatMinutes(cursor);
    cursor += settings.jpDurationMinutes;
    const end = formatMinutes(cursor);
    rows.push({
      type: 'jp',
      jp,
      startTime: start,
      endTime: end,
      label: `JP ${jp}`,
      durationMinutes: settings.jpDurationMinutes,
    });

    const breaksHere = breaksByAfter.get(jp);
    if (breaksHere) {
      for (const brk of breaksHere) {
        const bStart = formatMinutes(cursor);
        cursor += brk.durationMinutes;
        const bEnd = formatMinutes(cursor);
        rows.push({
          type: 'break',
          startTime: bStart,
          endTime: bEnd,
          label: brk.label,
          durationMinutes: brk.durationMinutes,
        });
      }
    }
  }

  return rows;
}

export function getJPTimeRange(settings: ScheduleSettings, jp: number): { start: string; end: string } {
  const rows = buildPeriodTimeline(settings);
  const found = rows.find((r) => r.type === 'jp' && r.jp === jp);
  if (found) return { start: found.startTime, end: found.endTime };
  return { start: '--:--', end: '--:--' };
}

export function isSlotLocked(settings: ScheduleSettings, day: DayName, jp: number) {
  return settings.lockedSlots.find((l) => l.day === day && l.jp === jp) || null;
}

export function isTeacherUnavailable(
  teacher: { unavailableDays: DayName[]; unavailableSlots: string[] },
  day: DayName,
  jp: number
): boolean {
  if (teacher.unavailableDays.includes(day)) return true;
  return teacher.unavailableSlots.includes(slotKey(day, jp));
}

export function formatIndonesianDate(date = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}
