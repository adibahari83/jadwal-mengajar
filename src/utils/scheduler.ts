import {
  Allocation,
  AppData,
  ConflictDetail,
  DayName,
  GenerationResult,
  ScheduleEntry,
  SchoolClass,
  ScheduleSettings,
  Teacher,
  UnscheduledItem,
} from '../types';
import { isSlotLocked, isTeacherUnavailable, slotKey } from './time';

interface SchedulingUnit {
  unitId: string;
  allocation: Allocation;
  teacher: Teacher;
  schoolClass: SchoolClass;
  length: number; // 1 or 2 consecutive JP
  room: string;
  isSpecialRoom: boolean;
}

function makeEntryId(): string {
  return `sch-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Splits allocations into units (preferring 2-JP blocks when enabled, falling back to 1-JP).
 */
function buildUnits(
  allocations: Allocation[],
  teacherMap: Map<string, Teacher>,
  classMap: Map<string, SchoolClass>,
  useBlocks: boolean
): SchedulingUnit[] {
  const units: SchedulingUnit[] = [];

  for (const alloc of allocations) {
    const teacher = teacherMap.get(alloc.teacherId);
    const schoolClass = classMap.get(alloc.classId);
    if (!teacher || !schoolClass || alloc.jpPerWeek <= 0) continue;

    const room = alloc.specialRoom?.trim() ? alloc.specialRoom.trim() : schoolClass.ruangKelas;
    const isSpecialRoom = Boolean(alloc.specialRoom?.trim());
    let rem = alloc.jpPerWeek;
    let idx = 0;

    if (useBlocks) {
      while (rem >= 2) {
        units.push({
          unitId: `${alloc.id}-u${idx++}`,
          allocation: alloc,
          teacher,
          schoolClass,
          length: 2,
          room,
          isSpecialRoom,
        });
        rem -= 2;
      }
    }

    while (rem > 0) {
      units.push({
        unitId: `${alloc.id}-u${idx++}`,
        allocation: alloc,
        teacher,
        schoolClass,
        length: 1,
        room,
        isSpecialRoom,
      });
      rem -= 1;
    }
  }

  return units;
}

function crossesBreak(settings: ScheduleSettings, startJP: number, length: number): boolean {
  if (length <= 1) return false;
  for (let offset = 0; offset < length - 1; offset++) {
    const jp = startJP + offset;
    if (settings.breaks.some((b) => b.afterJP === jp)) return true;
  }
  return false;
}

interface PlacementState {
  teacherBusy: Map<string, Set<string>>; // slotKey -> teacherId
  classBusy: Map<string, Set<string>>; // slotKey -> classId
  specialRoomBusy: Map<string, Set<string>>; // slotKey -> roomName (lowercase)
  teacherLoad: Map<string, number>; // teacherId -> count
  classDaySubjectCount: Map<string, number>; // `${classId}|${day}|${subject}` -> count
  classDayCount: Map<string, number>; // `${classId}|${day}` -> count
}

function createEmptyState(): PlacementState {
  return {
    teacherBusy: new Map(),
    classBusy: new Map(),
    specialRoomBusy: new Map(),
    teacherLoad: new Map(),
    classDaySubjectCount: new Map(),
    classDayCount: new Map(),
  };
}

function addSet(map: Map<string, Set<string>>, key: string, val: string) {
  let set = map.get(key);
  if (!set) {
    set = new Set();
    map.set(key, set);
  }
  set.add(val);
}

function delSet(map: Map<string, Set<string>>, key: string, val: string) {
  const set = map.get(key);
  if (set) {
    set.delete(val);
    if (set.size === 0) map.delete(key);
  }
}

function canPlaceUnit(
  unit: SchedulingUnit,
  day: DayName,
  startJP: number,
  state: PlacementState,
  settings: ScheduleSettings,
  lockedSet: Set<string>
): boolean {
  if (startJP + unit.length - 1 > settings.jpPerDay) return false;
  if (crossesBreak(settings, startJP, unit.length)) return false;

  const currentLoad = state.teacherLoad.get(unit.teacher.id) || 0;
  if (currentLoad + unit.length > unit.teacher.maxJP) return false;

  const roomKey = unit.room.toLowerCase();

  for (let offset = 0; offset < unit.length; offset++) {
    const jp = startJP + offset;
    const sk = slotKey(day, jp);

    if (lockedSet.has(sk)) return false;
    if (isTeacherUnavailable(unit.teacher, day, jp)) return false;
    if (state.teacherBusy.get(sk)?.has(unit.teacher.id)) return false;
    if (state.classBusy.get(sk)?.has(unit.schoolClass.id)) return false;
    if (unit.isSpecialRoom && state.specialRoomBusy.get(sk)?.has(roomKey)) return false;
  }

  return true;
}

function applyUnit(unit: SchedulingUnit, day: DayName, startJP: number, state: PlacementState) {
  const roomKey = unit.room.toLowerCase();
  for (let offset = 0; offset < unit.length; offset++) {
    const sk = slotKey(day, startJP + offset);
    addSet(state.teacherBusy, sk, unit.teacher.id);
    addSet(state.classBusy, sk, unit.schoolClass.id);
    if (unit.isSpecialRoom) addSet(state.specialRoomBusy, sk, roomKey);
  }
  state.teacherLoad.set(unit.teacher.id, (state.teacherLoad.get(unit.teacher.id) || 0) + unit.length);
  const subKey = `${unit.schoolClass.id}|${day}|${unit.allocation.subject}`;
  state.classDaySubjectCount.set(subKey, (state.classDaySubjectCount.get(subKey) || 0) + unit.length);
  const dayKey = `${unit.schoolClass.id}|${day}`;
  state.classDayCount.set(dayKey, (state.classDayCount.get(dayKey) || 0) + unit.length);
}

function revertUnit(unit: SchedulingUnit, day: DayName, startJP: number, state: PlacementState) {
  const roomKey = unit.room.toLowerCase();
  for (let offset = 0; offset < unit.length; offset++) {
    const sk = slotKey(day, startJP + offset);
    delSet(state.teacherBusy, sk, unit.teacher.id);
    delSet(state.classBusy, sk, unit.schoolClass.id);
    if (unit.isSpecialRoom) delSet(state.specialRoomBusy, sk, roomKey);
  }
  state.teacherLoad.set(unit.teacher.id, (state.teacherLoad.get(unit.teacher.id) || 0) - unit.length);
  const subKey = `${unit.schoolClass.id}|${day}|${unit.allocation.subject}`;
  state.classDaySubjectCount.set(subKey, (state.classDaySubjectCount.get(subKey) || 0) - unit.length);
  const dayKey = `${unit.schoolClass.id}|${day}`;
  state.classDayCount.set(dayKey, (state.classDayCount.get(dayKey) || 0) - unit.length);
}

interface Candidate {
  day: DayName;
  startJP: number;
  score: number;
}

function getCandidates(
  unit: SchedulingUnit,
  state: PlacementState,
  settings: ScheduleSettings,
  lockedSet: Set<string>,
  preferSpread: boolean
): Candidate[] {
  const list: Candidate[] = [];
  for (const day of settings.activeDays) {
    for (let jp = 1; jp <= settings.jpPerDay - unit.length + 1; jp++) {
      if (!canPlaceUnit(unit, day, jp, state, settings, lockedSet)) continue;

      const subDayCount = state.classDaySubjectCount.get(`${unit.schoolClass.id}|${day}|${unit.allocation.subject}`) || 0;
      const dayLoad = state.classDayCount.get(`${unit.schoolClass.id}|${day}`) || 0;

      // Lower score = better placement
      // Strongly prefer spreading same subject across different days, balancing daily load, and filling earlier JPs
      let score = 0;
      if (preferSpread) {
        score += subDayCount * 40;
      }
      score += dayLoad * 4;
      score += jp * 1.1;
      score += Math.random() * 6; // small tie-breaker for restart diversity

      list.push({ day, startJP: jp, score });
    }
  }
  list.sort((a, b) => a.score - b.score);
  return list;
}

function computeStaticDifficulty(
  unit: SchedulingUnit,
  settings: ScheduleSettings,
  lockedSet: Set<string>,
  totalTeacherAllocJP: Map<string, number>,
  totalClassAllocJP: Map<string, number>,
  roomDemand: Map<string, number>
): number {
  let validCount = 0;
  for (const day of settings.activeDays) {
    for (let jp = 1; jp <= settings.jpPerDay - unit.length + 1; jp++) {
      if (crossesBreak(settings, jp, unit.length)) continue;
      let ok = true;
      for (let off = 0; off < unit.length; off++) {
        if (lockedSet.has(slotKey(day, jp + off)) || isTeacherUnavailable(unit.teacher, day, jp + off)) {
          ok = false;
          break;
        }
      }
      if (ok) validCount++;
    }
  }
  const specialBonus = unit.isSpecialRoom ? 120 + (roomDemand.get(unit.room.toLowerCase()) || 0) * 3 : 0;
  const blockBonus = unit.length === 2 ? 60 : 0;
  const teacherLoadBonus = (totalTeacherAllocJP.get(unit.teacher.id) || 0) * 2;
  const classLoadBonus = (totalClassAllocJP.get(unit.schoolClass.id) || 0) * 1.5;
  return specialBonus + blockBonus + teacherLoadBonus + classLoadBonus - validCount * 3;
}

function diagnoseFailure(
  alloc: Allocation,
  teacher: Teacher,
  schoolClass: SchoolClass,
  remaining: number,
  scheduledSchedule: ScheduleEntry[],
  settings: ScheduleSettings
): { reason: string; details: string } {
  const teacherTotalScheduled = scheduledSchedule.filter((e) => e.teacherId === teacher.id).length;
  if (teacherTotalScheduled + remaining > teacher.maxJP && teacherTotalScheduled >= teacher.maxJP) {
    return {
      reason: 'Melebihi batas maksimal JP guru',
      details: `${teacher.nama} sudah terjadwal ${teacherTotalScheduled} JP dari batas maksimal ${teacher.maxJP} JP/minggu.`,
    };
  }

  const room = alloc.specialRoom?.trim() ? alloc.specialRoom.trim() : schoolClass.ruangKelas;
  const isSpecial = Boolean(alloc.specialRoom?.trim());

  let totalPossible = 0;
  let blockedLocked = 0;
  let blockedUnavailable = 0;
  let blockedClassBusy = 0;
  let blockedTeacherBusy = 0;
  let blockedRoomBusy = 0;

  const teacherBusySet = new Set(scheduledSchedule.filter((e) => e.teacherId === teacher.id).map((e) => slotKey(e.day, e.jp)));
  const classBusySet = new Set(scheduledSchedule.filter((e) => e.classId === schoolClass.id).map((e) => slotKey(e.day, e.jp)));
  const roomBusySet = new Set(
    scheduledSchedule
      .filter((e) => e.isSpecialRoom && e.room.toLowerCase() === room.toLowerCase())
      .map((e) => slotKey(e.day, e.jp))
  );

  for (const day of settings.activeDays) {
    for (let jp = 1; jp <= settings.jpPerDay; jp++) {
      totalPossible++;
      const sk = slotKey(day, jp);
      if (isSlotLocked(settings, day, jp)) {
        blockedLocked++;
      } else if (isTeacherUnavailable(teacher, day, jp)) {
        blockedUnavailable++;
      } else if (classBusySet.has(sk)) {
        blockedClassBusy++;
      } else if (teacherBusySet.has(sk)) {
        blockedTeacherBusy++;
      } else if (isSpecial && roomBusySet.has(sk)) {
        blockedRoomBusy++;
      }
    }
  }

  const openAfterLockAndClass = totalPossible - blockedLocked - blockedClassBusy;
  if (openAfterLockAndClass <= 0) {
    return {
      reason: 'Slot waktu kelas habis',
      details: `Seluruh ${totalPossible} slot waktu untuk kelas ${schoolClass.nama} sudah terisi jadwal lain atau terkunci (${blockedLocked} slot terkunci).`,
    };
  }

  if (blockedUnavailable >= openAfterLockAndClass && blockedUnavailable > 0) {
    return {
      reason: 'Bentrok dengan jadwal ketersediaan guru',
      details: `${teacher.nama} tidak tersedia pada ${blockedUnavailable} slot yang tersisa. Kurangi preferensi day-off guru.`,
    };
  }

  if (isSpecial && blockedRoomBusy > 0 && blockedRoomBusy >= blockedTeacherBusy) {
    return {
      reason: `Bentrok ketersediaan ruang khusus (${room})`,
      details: `Ruang ${room} sudah dipakai kelas lain pada ${blockedRoomBusy} slot yang kosong bagi ${schoolClass.nama}.`,
    };
  }

  if (blockedTeacherBusy > 0) {
    return {
      reason: 'Guru sudah mengajar di kelas lain',
      details: `${teacher.nama} sedang mengajar kelas lain pada ${blockedTeacherBusy} slot kosong kelas ${schoolClass.nama}.`,
    };
  }

  if (blockedUnavailable > 0) {
    return {
      reason: 'Bentrok dengan jadwal ketersediaan guru',
      details: `Terdapat ${blockedUnavailable} slot terkendala hari/jam libur ${teacher.nama}, sehingga ${remaining} JP belum masuk.`,
    };
  }

  return {
    reason: 'Slot waktu habis / kombinasi buntu',
    details: `Tidak ditemukan slot bebas bentrok tersisa untuk ${remaining} JP ${alloc.subject} (${schoolClass.nama}). Tambah JP per hari atau kurangi beban.`,
  };
}

/**
 * Constraint-Based Schedule Generator:
 * Uses MRV (Minimum Remaining Values) + Degree Heuristic + Backtracking with multiple restart passes.
 */
export function generateSchedule(data: AppData): GenerationResult {
  const startTime = performance.now();
  const { settings, teachers, classes, allocations } = data;

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const lockedSet = new Set(settings.lockedSlots.map((l) => slotKey(l.day, l.jp)));

  const totalTeacherAllocJP = new Map<string, number>();
  const totalClassAllocJP = new Map<string, number>();
  const roomDemand = new Map<string, number>();

  let totalTargetJP = 0;
  for (const alloc of allocations) {
    if (!teacherMap.has(alloc.teacherId) || !classMap.has(alloc.classId) || alloc.jpPerWeek <= 0) continue;
    totalTargetJP += alloc.jpPerWeek;
    totalTeacherAllocJP.set(alloc.teacherId, (totalTeacherAllocJP.get(alloc.teacherId) || 0) + alloc.jpPerWeek);
    totalClassAllocJP.set(alloc.classId, (totalClassAllocJP.get(alloc.classId) || 0) + alloc.jpPerWeek);
    if (alloc.specialRoom?.trim()) {
      const rKey = alloc.specialRoom.trim().toLowerCase();
      roomDemand.set(rKey, (roomDemand.get(rKey) || 0) + alloc.jpPerWeek);
    }
  }

  let bestPlacements: Array<{ unit: SchedulingUnit; day: DayName; startJP: number }> = [];
  let bestScheduledJP = -1;
  let attemptsUsed = 0;

  // Attempt strategies: first try pedagogical 2-JP blocks, then fallback to flexible 1-JP units
  const strategies: Array<{ useBlocks: boolean; preferSpread: boolean; nodeBudget: number }> = [];
  if (settings.preferConsecutiveBlocks) {
    strategies.push({ useBlocks: true, preferSpread: true, nodeBudget: 4000 });
    strategies.push({ useBlocks: true, preferSpread: false, nodeBudget: 4000 });
    strategies.push({ useBlocks: true, preferSpread: true, nodeBudget: 6000 });
  }
  strategies.push({ useBlocks: false, preferSpread: true, nodeBudget: 5000 });
  strategies.push({ useBlocks: false, preferSpread: false, nodeBudget: 6000 });
  strategies.push({ useBlocks: false, preferSpread: true, nodeBudget: 8000 });

  for (const strat of strategies) {
    attemptsUsed++;
    const units = buildUnits(allocations, teacherMap, classMap, strat.useBlocks);
    if (units.length === 0) break;

    // Sort hardest units first
    const scoredUnits = units.map((u) => ({
      u,
      diff: computeStaticDifficulty(u, settings, lockedSet, totalTeacherAllocJP, totalClassAllocJP, roomDemand) + (Math.random() * 4),
    }));
    scoredUnits.sort((a, b) => b.diff - a.diff);

    // Run backtracking with MRV selection on remaining units
    const state = createEmptyState();
    const currentPlacements: Array<{ unit: SchedulingUnit; day: DayName; startJP: number }> = [];
    let currentJP = 0;
    let nodes = 0;

    let stratBest: Array<{ unit: SchedulingUnit; day: DayName; startJP: number }> = [];
    let stratBestJP = -1;

    const remaining = scoredUnits.map((s) => s.u);

    const backtrack = (): boolean => {
      nodes++;
      if (currentJP > stratBestJP) {
        stratBestJP = currentJP;
        stratBest = [...currentPlacements];
      }
      if (remaining.length === 0) return true;
      if (nodes > strat.nodeBudget) return false;

      // Pick next unit using MRV (fewest valid candidates), tie-break by static difficulty
      let pickIdx = 0;
      let pickCandidates: Candidate[] | null = null;
      let bestDomain = Infinity;

      const scanLimit = Math.min(remaining.length, 14);
      for (let i = 0; i < scanLimit; i++) {
        const u = remaining[i];
        const cands = getCandidates(u, state, settings, lockedSet, strat.preferSpread);
        if (cands.length === 0) {
          // Dead end for this unit; skip early so partial best is still captured cleanly
          pickIdx = i;
          pickCandidates = cands;
          bestDomain = 0;
          break;
        }
        if (cands.length < bestDomain) {
          bestDomain = cands.length;
          pickIdx = i;
          pickCandidates = cands;
          if (bestDomain === 1) break;
        }
      }

      if (!pickCandidates || pickCandidates.length === 0) {
        return false;
      }

      const unit = remaining.splice(pickIdx, 1)[0];
      const maxBranch = nodes > strat.nodeBudget * 0.6 ? 2 : 5;

      for (let c = 0; c < Math.min(pickCandidates.length, maxBranch); c++) {
        const cand = pickCandidates[c];
        applyUnit(unit, cand.day, cand.startJP, state);
        currentPlacements.push({ unit, day: cand.day, startJP: cand.startJP });
        currentJP += unit.length;

        if (backtrack()) return true;

        currentJP -= unit.length;
        currentPlacements.pop();
        revertUnit(unit, cand.day, cand.startJP, state);
        if (nodes > strat.nodeBudget) break;
      }

      remaining.splice(pickIdx, 0, unit);
      return false;
    };

    backtrack();

    // Greedy repair pass for any unplaced units in this attempt (guarantees maximal fill)
    if (stratBestJP < totalTargetJP) {
      const repairState = createEmptyState();
      const placedUnitIds = new Set<string>();
      for (const p of stratBest) {
        applyUnit(p.unit, p.day, p.startJP, repairState);
        placedUnitIds.add(p.unit.unitId);
      }

      const leftovers = shuffle(units.filter((u) => !placedUnitIds.has(u.unitId)));
      // Break any unplaced 2-JP blocks into 1-JP units for maximum packing during repair
      const singleLeftovers: SchedulingUnit[] = [];
      for (const u of leftovers) {
        for (let k = 0; k < u.length; k++) {
          singleLeftovers.push({ ...u, unitId: `${u.unitId}-r${k}`, length: 1 });
        }
      }

      let repairJP = stratBestJP;
      const repaired = [...stratBest];
      for (const u of singleLeftovers) {
        const cands = getCandidates(u, repairState, settings, lockedSet, false);
        if (cands.length > 0) {
          const chosen = cands[0];
          applyUnit(u, chosen.day, chosen.startJP, repairState);
          repaired.push({ unit: u, day: chosen.day, startJP: chosen.startJP });
          repairJP += 1;
        }
      }

      if (repairJP > stratBestJP) {
        stratBestJP = repairJP;
        stratBest = repaired;
      }
    }

    if (stratBestJP > bestScheduledJP) {
      bestScheduledJP = stratBestJP;
      bestPlacements = stratBest;
    }

    if (bestScheduledJP === totalTargetJP) {
      break; // Perfect 100% conflict-free schedule achieved!
    }
  }

  // Materialize schedule entries
  const schedule: ScheduleEntry[] = [];
  const scheduledPerAlloc = new Map<string, number>();

  for (const p of bestPlacements) {
    for (let offset = 0; offset < p.unit.length; offset++) {
      schedule.push({
        id: makeEntryId(),
        allocationId: p.unit.allocation.id,
        day: p.day,
        jp: p.startJP + offset,
        classId: p.unit.schoolClass.id,
        teacherId: p.unit.teacher.id,
        subject: p.unit.allocation.subject,
        room: p.unit.room,
        isSpecialRoom: p.unit.isSpecialRoom,
      });
      scheduledPerAlloc.set(
        p.unit.allocation.id,
        (scheduledPerAlloc.get(p.unit.allocation.id) || 0) + 1
      );
    }
  }

  // Build detailed constraint / remaining JP report
  const unscheduled: UnscheduledItem[] = [];
  for (const alloc of allocations) {
    const teacher = teacherMap.get(alloc.teacherId);
    const schoolClass = classMap.get(alloc.classId);
    if (!teacher || !schoolClass || alloc.jpPerWeek <= 0) continue;

    const scheduledJP = scheduledPerAlloc.get(alloc.id) || 0;
    const remainingJP = Math.max(0, alloc.jpPerWeek - scheduledJP);
    if (remainingJP > 0) {
      const diag = diagnoseFailure(alloc, teacher, schoolClass, remainingJP, schedule, settings);
      unscheduled.push({
        allocationId: alloc.id,
        teacherId: teacher.id,
        teacherName: teacher.nama,
        teacherCode: teacher.kode,
        classId: schoolClass.id,
        className: schoolClass.nama,
        subject: alloc.subject,
        specialRoom: alloc.specialRoom,
        targetJP: alloc.jpPerWeek,
        scheduledJP,
        remainingJP,
        reason: diag.reason,
        details: diag.details,
      });
    }
  }

  const durationMs = Math.round(performance.now() - startTime);

  return {
    schedule,
    unscheduled,
    totalTargetJP,
    totalScheduledJP: schedule.length,
    durationMs,
    generatedAt: new Date().toISOString(),
    attemptsUsed,
  };
}

/**
 * Computes unscheduled report for current manual schedule state.
 */
export function computeUnscheduledReport(data: AppData): UnscheduledItem[] {
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t]));
  const classMap = new Map(data.classes.map((c) => [c.id, c]));
  const scheduledPerAlloc = new Map<string, number>();

  for (const entry of data.schedule) {
    scheduledPerAlloc.set(entry.allocationId, (scheduledPerAlloc.get(entry.allocationId) || 0) + 1);
  }

  const list: UnscheduledItem[] = [];
  for (const alloc of data.allocations) {
    const teacher = teacherMap.get(alloc.teacherId);
    const schoolClass = classMap.get(alloc.classId);
    if (!teacher || !schoolClass || alloc.jpPerWeek <= 0) continue;

    const scheduledJP = scheduledPerAlloc.get(alloc.id) || 0;
    const remainingJP = alloc.jpPerWeek - scheduledJP;
    if (remainingJP > 0) {
      const diag = diagnoseFailure(alloc, teacher, schoolClass, remainingJP, data.schedule, data.settings);
      list.push({
        allocationId: alloc.id,
        teacherId: teacher.id,
        teacherName: teacher.nama,
        teacherCode: teacher.kode,
        classId: schoolClass.id,
        className: schoolClass.nama,
        subject: alloc.subject,
        specialRoom: alloc.specialRoom,
        targetJP: alloc.jpPerWeek,
        scheduledJP,
        remainingJP,
        reason: diag.reason,
        details: diag.details,
      });
    }
  }

  return list;
}

/**
 * Real-time validation for placing a single entry at (day, jp), optionally ignoring specific entry IDs (during move/swap).
 */
export function validatePlacement(
  data: AppData,
  candidate: {
    teacherId: string;
    classId: string;
    subject: string;
    room: string;
    isSpecialRoom: boolean;
    day: DayName;
    jp: number;
  },
  ignoreEntryIds: string[] = [],
  extraEntries: ScheduleEntry[] = []
): ConflictDetail[] {
  const conflicts: ConflictDetail[] = [];
  const ignoreSet = new Set(ignoreEntryIds);

  const locked = isSlotLocked(data.settings, candidate.day, candidate.jp);
  if (locked) {
    conflicts.push({
      type: 'locked',
      day: candidate.day,
      jp: candidate.jp,
      entryIds: [],
      message: `Slot ${candidate.day} JP ${candidate.jp} dikunci untuk "${locked.label}".`,
    });
  }

  const teacher = data.teachers.find((t) => t.id === candidate.teacherId);
  const schoolClass = data.classes.find((c) => c.id === candidate.classId);

  if (teacher && isTeacherUnavailable(teacher, candidate.day, candidate.jp)) {
    conflicts.push({
      type: 'unavailable',
      day: candidate.day,
      jp: candidate.jp,
      entryIds: [],
      message: `${teacher.nama} (${teacher.kode}) disetel tidak tersedia pada ${candidate.day} JP ${candidate.jp}.`,
    });
  }

  const activeSchedule = [
    ...data.schedule.filter((e) => !ignoreSet.has(e.id)),
    ...extraEntries,
  ];

  // Check teacher max JP when adding a brand new entry
  if (teacher) {
    const teacherCount = activeSchedule.filter((e) => e.teacherId === teacher.id).length;
    if (teacherCount >= teacher.maxJP) {
      conflicts.push({
        type: 'maxjp',
        day: candidate.day,
        jp: candidate.jp,
        entryIds: [],
        message: `${teacher.nama} sudah mencapai batas maksimal ${teacher.maxJP} JP/minggu.`,
      });
    }
  }

  const sameSlot = activeSchedule.filter((e) => e.day === candidate.day && e.jp === candidate.jp);

  for (const other of sameSlot) {
    const otherClass = data.classes.find((c) => c.id === other.classId);
    const otherTeacher = data.teachers.find((t) => t.id === other.teacherId);

    if (other.teacherId === candidate.teacherId) {
      conflicts.push({
        type: 'teacher',
        day: candidate.day,
        jp: candidate.jp,
        entryIds: [other.id],
        message: `Bentrok Guru: ${teacher?.nama || 'Guru'} sudah mengajar ${other.subject} di kelas ${otherClass?.nama || '?'} pada ${candidate.day} JP ${candidate.jp}.`,
      });
    }

    if (other.classId === candidate.classId) {
      conflicts.push({
        type: 'class',
        day: candidate.day,
        jp: candidate.jp,
        entryIds: [other.id],
        message: `Bentrok Kelas: Kelas ${schoolClass?.nama || '?'} sudah memiliki pelajaran ${other.subject} (${otherTeacher?.kode || '?'}) pada ${candidate.day} JP ${candidate.jp}.`,
      });
    }

    if (
      candidate.isSpecialRoom &&
      other.isSpecialRoom &&
      other.room.trim().toLowerCase() === candidate.room.trim().toLowerCase()
    ) {
      conflicts.push({
        type: 'room',
        day: candidate.day,
        jp: candidate.jp,
        entryIds: [other.id],
        message: `Bentrok Ruang Khusus: ${candidate.room} sudah digunakan kelas ${otherClass?.nama || '?'} (${other.subject}) pada ${candidate.day} JP ${candidate.jp}.`,
      });
    }
  }

  return conflicts;
}

/**
 * Validates moving or swapping `sourceEntry` to `(targetDay, targetJP)`.
 * If `targetEntry` is provided, evaluates a mutual swap.
 */
export function validateMoveOrSwap(
  data: AppData,
  sourceEntry: ScheduleEntry,
  targetDay: DayName,
  targetJP: number,
  targetEntry?: ScheduleEntry | null
): ConflictDetail[] {
  if (sourceEntry.day === targetDay && sourceEntry.jp === targetJP) return [];

  if (!targetEntry) {
    return validatePlacement(
      data,
      {
        teacherId: sourceEntry.teacherId,
        classId: sourceEntry.classId,
        subject: sourceEntry.subject,
        room: sourceEntry.room,
        isSpecialRoom: sourceEntry.isSpecialRoom,
        day: targetDay,
        jp: targetJP,
      },
      [sourceEntry.id]
    );
  }

  // Evaluate mutual swap cleanly
  const movedSource: ScheduleEntry = { ...sourceEntry, day: targetDay, jp: targetJP };
  const movedTarget: ScheduleEntry = { ...targetEntry, day: sourceEntry.day, jp: sourceEntry.jp };

  const c1 = validatePlacement(
    data,
    {
      teacherId: movedSource.teacherId,
      classId: movedSource.classId,
      subject: movedSource.subject,
      room: movedSource.room,
      isSpecialRoom: movedSource.isSpecialRoom,
      day: movedSource.day,
      jp: movedSource.jp,
    },
    [sourceEntry.id, targetEntry.id],
    [movedTarget]
  );

  const c2 = validatePlacement(
    data,
    {
      teacherId: movedTarget.teacherId,
      classId: movedTarget.classId,
      subject: movedTarget.subject,
      room: movedTarget.room,
      isSpecialRoom: movedTarget.isSpecialRoom,
      day: movedTarget.day,
      jp: movedTarget.jp,
    },
    [sourceEntry.id, targetEntry.id],
    [movedSource]
  );

  // Deduplicate identical messages
  const seen = new Set<string>();
  return [...c1, ...c2].filter((c) => {
    const key = `${c.type}|${c.day}|${c.jp}|${c.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Audits the entire schedule grid for any hard constraint violations.
 */
export function auditSchedule(data: AppData): ConflictDetail[] {
  const conflicts: ConflictDetail[] = [];
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t]));
  const classMap = new Map(data.classes.map((c) => [c.id, c]));

  const bySlot = new Map<string, ScheduleEntry[]>();
  const teacherCounts = new Map<string, number>();

  for (const e of data.schedule) {
    const sk = slotKey(e.day, e.jp);
    const list = bySlot.get(sk) || [];
    list.push(e);
    bySlot.set(sk, list);
    teacherCounts.set(e.teacherId, (teacherCounts.get(e.teacherId) || 0) + 1);

    const locked = isSlotLocked(data.settings, e.day, e.jp);
    if (locked) {
      conflicts.push({
        type: 'locked',
        day: e.day,
        jp: e.jp,
        entryIds: [e.id],
        message: `${e.subject} (${classMap.get(e.classId)?.nama || '?'}) berada pada slot terkunci "${locked.label}" (${e.day} JP ${e.jp}).`,
      });
    }

    const teacher = teacherMap.get(e.teacherId);
    if (teacher && isTeacherUnavailable(teacher, e.day, e.jp)) {
      conflicts.push({
        type: 'unavailable',
        day: e.day,
        jp: e.jp,
        entryIds: [e.id],
        message: `${teacher.nama} terjadwal di luar ketersediaan pada ${e.day} JP ${e.jp}.`,
      });
    }
  }

  // Max JP audit
  for (const [tid, count] of teacherCounts.entries()) {
    const t = teacherMap.get(tid);
    if (t && count > t.maxJP) {
      conflicts.push({
        type: 'maxjp',
        day: data.settings.activeDays[0] || 'Senin',
        jp: 1,
        entryIds: [],
        message: `${t.nama} melebihi batas maksimal JP (${count}/${t.maxJP} JP).`,
      });
    }
  }

  // Slot collision audit
  for (const entries of bySlot.values()) {
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const a = entries[i];
        const b = entries[j];
        if (a.teacherId === b.teacherId) {
          conflicts.push({
            type: 'teacher',
            day: a.day,
            jp: a.jp,
            entryIds: [a.id, b.id],
            message: `Bentrok Guru: ${teacherMap.get(a.teacherId)?.nama || '?'} mengajar ${classMap.get(a.classId)?.nama || '?'} & ${classMap.get(b.classId)?.nama || '?'} bersamaan pada ${a.day} JP ${a.jp}.`,
          });
        }
        if (a.classId === b.classId) {
          conflicts.push({
            type: 'class',
            day: a.day,
            jp: a.jp,
            entryIds: [a.id, b.id],
            message: `Bentrok Kelas: ${classMap.get(a.classId)?.nama || '?'} memiliki ${a.subject} & ${b.subject} bersamaan pada ${a.day} JP ${a.jp}.`,
          });
        }
        if (a.isSpecialRoom && b.isSpecialRoom && a.room.toLowerCase() === b.room.toLowerCase()) {
          conflicts.push({
            type: 'room',
            day: a.day,
            jp: a.jp,
            entryIds: [a.id, b.id],
            message: `Bentrok Ruang: ${a.room} dipakai ${classMap.get(a.classId)?.nama || '?'} & ${classMap.get(b.classId)?.nama || '?'} bersamaan pada ${a.day} JP ${a.jp}.`,
          });
        }
      }
    }
  }

  return conflicts;
}
