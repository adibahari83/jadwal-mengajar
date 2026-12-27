import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppData,
  ConflictDetail,
  DayName,
  ScheduleEntry,
  UnscheduledItem,
} from '../types';
import { getSubjectColor } from '../data/seed';
import {
  buildPeriodTimeline,
  formatIndonesianDate,
  isSlotLocked,
  isTeacherUnavailable,
} from '../utils/time';
import { validateMoveOrSwap, validatePlacement } from '../utils/scheduler';
import { Modal } from './Modal';

type ViewMode = 'master' | 'class' | 'teacher';

interface ScheduleViewProps {
  data: AppData;
  conflicts: ConflictDetail[];
  unscheduled: UnscheduledItem[];
  onGenerate: () => void;
  onClearSchedule: () => void;
  onMoveOrSwap: (
    sourceId: string,
    targetDay: DayName,
    targetJP: number,
    targetClassId: string,
    targetEntryId?: string | null
  ) => void;
  onAddManualEntry: (entry: Omit<ScheduleEntry, 'id'>) => void;
  onDeleteEntry: (entryId: string) => void;
  onExportExcel: () => void;
  onExportCSV: () => void;
  onJumpToConstraints: () => void;
  isGenerating: boolean;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  data,
  conflicts,
  unscheduled,
  onGenerate,
  onClearSchedule,
  onMoveOrSwap,
  onAddManualEntry,
  onDeleteEntry,
  onExportExcel,
  onExportCSV,
  onJumpToConstraints,
  isGenerating,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('master');
  const [selectedClassId, setSelectedClassId] = useState<string>(data.classes[0]?.id || '');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(data.teachers[0]?.id || '');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [activeDayFilter, setActiveDayFilter] = useState<DayName | 'Semua'>('Semua');

  // Modals
  const [conflictAlert, setConflictAlert] = useState<ConflictDetail[] | null>(null);
  const [manualSlotTarget, setManualSlotTarget] = useState<{
    day: DayName;
    jp: number;
    classId: string;
  } | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const teacherMap = useMemo(() => new Map(data.teachers.map((t) => [t.id, t])), [data.teachers]);
  const classMap = useMemo(() => new Map(data.classes.map((c) => [c.id, c])), [data.classes]);
  const timeline = useMemo(() => buildPeriodTimeline(data.settings), [data.settings]);

  const effectiveClassId = classMap.has(selectedClassId) ? selectedClassId : data.classes[0]?.id || '';
  const effectiveTeacherId = teacherMap.has(selectedTeacherId)
    ? selectedTeacherId
    : data.teachers[0]?.id || '';

  const selectedEntry = useMemo(
    () => (selectedEntryId ? data.schedule.find((e) => e.id === selectedEntryId) || null : null),
    [data.schedule, selectedEntryId]
  );

  const conflictEntryIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of conflicts) {
      for (const id of c.entryIds) s.add(id);
    }
    return s;
  }, [conflicts]);

  const totalTargetJP = useMemo(
    () => data.allocations.reduce((sum, a) => sum + a.jpPerWeek, 0),
    [data.allocations]
  );

  const visibleDays =
    viewMode === 'master' && activeDayFilter !== 'Semua'
      ? data.settings.activeDays.filter((d) => d === activeDayFilter)
      : data.settings.activeDays;

  const teacherSummary = useMemo(() => {
    return data.teachers.map((t) => {
      const target = data.allocations
        .filter((a) => a.teacherId === t.id)
        .reduce((s, a) => s + a.jpPerWeek, 0);
      const scheduled = data.schedule.filter((s) => s.teacherId === t.id).length;
      return { teacher: t, target, scheduled, sisa: Math.max(0, target - scheduled) };
    });
  }, [data.teachers, data.allocations, data.schedule]);

  const handleCellClick = (
    day: DayName,
    jp: number,
    classId: string,
    cellEntry: ScheduleEntry | undefined
  ) => {
    const locked = isSlotLocked(data.settings, day, jp);

    // Cancel selection if clicking the selected entry again
    if (selectedEntry && cellEntry && selectedEntry.id === cellEntry.id) {
      setSelectedEntryId(null);
      return;
    }

    // Move or swap mode active
    if (selectedEntry) {
      if (locked) {
        setConflictAlert([
          {
            type: 'locked',
            day,
            jp,
            entryIds: [],
            message: `Slot ${day} JP ${jp} dikunci untuk "${locked.label}" dan tidak dapat ditempati pelajaran.`,
          },
        ]);
        return;
      }

      // Only allow moving within same class unless viewing teacher mode
      if (cellEntry && cellEntry.classId !== selectedEntry.classId && viewMode === 'master') {
        setConflictAlert([
          {
            type: 'class',
            day,
            jp,
            entryIds: [cellEntry.id],
            message: `Pemindahan hanya dapat dilakukan di dalam kelas yang sama (${classMap.get(selectedEntry.classId)?.nama || '?'}).`,
          },
        ]);
        return;
      }

      const targetClassId = cellEntry ? cellEntry.classId : selectedEntry.classId;
      if (viewMode === 'master' && classId !== selectedEntry.classId && !cellEntry) {
        setConflictAlert([
          {
            type: 'class',
            day,
            jp,
            entryIds: [],
            message: `Pemindahan antar kelas tidak diperbolehkan. Silakan pindah ke slot lain pada kolom ${classMap.get(selectedEntry.classId)?.nama || '?'}.`,
          },
        ]);
        return;
      }

      const foundConflicts = validateMoveOrSwap(data, selectedEntry, day, jp, cellEntry || null);
      if (foundConflicts.length > 0) {
        setConflictAlert(foundConflicts);
        return;
      }

      onMoveOrSwap(selectedEntry.id, day, jp, targetClassId, cellEntry?.id || null);
      setSelectedEntryId(null);
      return;
    }

    // No entry selected yet
    if (cellEntry) {
      setSelectedEntryId(cellEntry.id);
    } else if (!locked && classId) {
      // Open manual assign picker for this empty slot
      setManualSlotTarget({ day, jp, classId });
    }
  };

  const getCellHint = (day: DayName, jp: number, classId: string, cellEntry?: ScheduleEntry) => {
    if (!selectedEntry) return null;
    if (cellEntry?.id === selectedEntry.id) return 'selected';
    if (isSlotLocked(data.settings, day, jp)) return 'blocked';
    if (viewMode === 'master' && classId !== selectedEntry.classId) return 'dim';
    const check = validateMoveOrSwap(data, selectedEntry, day, jp, cellEntry || null);
    return check.length === 0 ? 'valid' : 'conflict';
  };

  const manualCandidates = useMemo(() => {
    if (!manualSlotTarget) return [];
    return unscheduled
      .filter((u) => viewMode === 'teacher' ? u.teacherId === effectiveTeacherId : u.classId === manualSlotTarget.classId)
      .map((u) => {
        const cls = classMap.get(u.classId);
        const room = u.specialRoom?.trim() || cls?.ruangKelas || '-';
        const isSpecialRoom = Boolean(u.specialRoom?.trim());
        const issues = validatePlacement(data, {
          teacherId: u.teacherId,
          classId: u.classId,
          subject: u.subject,
          room,
          isSpecialRoom,
          day: manualSlotTarget.day,
          jp: manualSlotTarget.jp,
        });
        return { item: u, room, isSpecialRoom, issues };
      });
  }, [manualSlotTarget, unscheduled, data, classMap, viewMode, effectiveTeacherId]);

  const handlePrint = () => {
    window.print();
  };

  const currentClass = classMap.get(effectiveClassId);
  const currentTeacher = teacherMap.get(effectiveTeacherId);

  return (
    <div className="space-y-4">
      {/* Formal Print Header (Kop Sekolah) — only visible when printing */}
      <div className="print-only mb-4 pb-3 border-b-2 border-slate-900">
        <div className="text-center">
          <h1 className="text-lg font-bold uppercase tracking-wide text-slate-900">
            {data.school.namaSekolah}
          </h1>
          <p className="text-xs text-slate-700 mt-0.5">
            {data.school.alamat}
            {data.school.kota ? `, ${data.school.kota}` : ''} · NPSN: {data.school.npsn || '-'}
          </p>
          <p className="text-sm font-bold mt-2 uppercase text-slate-900">
            {viewMode === 'master' && 'JADWAL PELAJARAN KESELURUHAN (MASTER)'}
            {viewMode === 'class' && `JADWAL PELAJARAN KELAS ${currentClass?.nama || '-'}`}
            {viewMode === 'teacher' && `JADWAL MENGAJAR GURU: ${currentTeacher?.nama || '-'}`}
          </p>
          <p className="text-xs text-slate-700">
            Tahun Pelajaran {data.school.tahunPelajaran} · Semester {data.school.semester}
          </p>
        </div>
      </div>

      {/* Controls & Action Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between no-print">
        {/* Perspective Segmented Switch */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start overflow-x-auto max-w-full">
          {(
            [
              { id: 'master', label: 'Master Sekolah' },
              { id: 'class', label: 'Per Kelas' },
              { id: 'teacher', label: 'Per Guru' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setViewMode(tab.id);
                setSelectedEntryId(null);
              }}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                viewMode === tab.id
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Export & Utility Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>{isGenerating ? 'Menyusun...' : 'Generate Jadwal'}</span>
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={onExportCSV}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Download className="w-4 h-4 text-slate-600 shrink-0" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Printer className="w-4 h-4 text-slate-600 shrink-0" />
            <span>Cetak / PDF</span>
          </button>

          {data.schedule.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              aria-label="Kosongkan jadwal"
              title="Kosongkan jadwal"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Kosongkan</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Quiet Inline Summary Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-2.5 px-4 rounded-xl bg-white border border-slate-200 no-print">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          {data.schedule.length === 0 ? (
            <span>
              Belum ada jadwal tersusun · Target alokasi{' '}
              <strong className="font-mono tabular-nums text-slate-900">{totalTargetJP} JP</strong>
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                {conflicts.length === 0 && unscheduled.length === 0 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-emerald-700">Bebas bentrok</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <button
                      type="button"
                      onClick={onJumpToConstraints}
                      className="text-rose-700 underline underline-offset-2 hover:text-rose-800"
                    >
                      {conflicts.length > 0 ? `${conflicts.length} bentrok` : ''}
                      {conflicts.length > 0 && unscheduled.length > 0 ? ' · ' : ''}
                      {unscheduled.length > 0 ? `${unscheduled.reduce((s, u) => s + u.remainingJP, 0)} JP belum terjadwal` : ''}
                    </button>
                  </>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-800">
                {data.schedule.length}/{totalTargetJP} JP terjadwal
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline text-slate-500">
                Klik sel untuk memindahkan atau menukar jam
              </span>
            </>
          )}
        </div>

        {/* Contextual Secondary Selector */}
        <div className="flex items-center gap-2 shrink-0">
          {viewMode === 'master' && (
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span className="whitespace-nowrap">Hari:</span>
              <select
                value={activeDayFilter}
                onChange={(e) => setActiveDayFilter(e.target.value as DayName | 'Semua')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 min-h-[36px] focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="Semua">Semua Hari</option>
                {data.settings.activeDays.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          )}

          {viewMode === 'class' && (
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span className="whitespace-nowrap">Kelas:</span>
              <select
                value={effectiveClassId}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setSelectedEntryId(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 min-h-[36px] focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {data.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nama} ({c.ruangKelas})
                  </option>
                ))}
              </select>
            </label>
          )}

          {viewMode === 'teacher' && (
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span className="whitespace-nowrap">Guru:</span>
              <select
                value={effectiveTeacherId}
                onChange={(e) => {
                  setSelectedTeacherId(e.target.value);
                  setSelectedEntryId(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 min-h-[36px] focus:outline-none focus:ring-2 focus:ring-blue-600 max-w-[220px]"
              >
                {data.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.kode} — {t.nama}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {/* Active Move/Swap Selection Banner */}
      {selectedEntry && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-xs sm:text-sm text-blue-950 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <ArrowRightLeft className="w-4 h-4 text-blue-700 shrink-0" />
            <p className="truncate">
              <strong>Dipilih:</strong> {selectedEntry.subject} (
              {teacherMap.get(selectedEntry.teacherId)?.kode}) ·{' '}
              {classMap.get(selectedEntry.classId)?.nama} · {selectedEntry.day} JP{' '}
              {selectedEntry.jp}. <span className="hidden sm:inline">Klik slot tujuan untuk memindahkan atau menukar.</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onDeleteEntry(selectedEntry.id);
                setSelectedEntryId(null);
              }}
              className="rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 min-h-[34px]"
            >
              Hapus
            </button>
            <button
              type="button"
              onClick={() => setSelectedEntryId(null)}
              className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 min-h-[34px]"
            >
              <X className="w-3.5 h-3.5" />
              <span>Batal</span>
            </button>
          </div>
        </div>
      )}

      {/* Empty State when no schedule exists yet */}
      {data.classes.length === 0 || data.teachers.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-10 text-center">
          <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="mt-3 text-base font-bold text-slate-900 font-display">
            Data Master Belum Lengkap
          </h3>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Tambahkan minimal satu data guru, satu kelas, dan satu alokasi beban mengajar sebelum menyusun jadwal otomatis.
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden print-container">
          <div className="overflow-x-auto matrix-scroll">
            {/* MASTER MATRIX: Rows = Hari & JP, Cols = Kelas */}
            {viewMode === 'master' && (
              <table className="w-full min-w-[680px] border-collapse text-left print-table">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="sticky left-0 z-10 bg-slate-50 border-r border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 w-[108px]">
                      Hari / JP
                    </th>
                    {data.classes.map((cls) => (
                      <th
                        key={cls.id}
                        className="border-r last:border-r-0 border-slate-200 px-3 py-3 text-xs font-bold text-slate-900 min-w-[165px]"
                      >
                        <div>{cls.nama}</div>
                        <div className="font-normal text-slate-500 text-[11px] mt-0.5">
                          Ruang {cls.ruangKelas}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleDays.map((day) => (
                    <React.Fragment key={day}>
                      {timeline.map((row, rowIdx) => {
                        if (row.type === 'break') {
                          return (
                            <tr
                              key={`${day}-brk-${rowIdx}`}
                              className="bg-slate-100/80 border-b border-slate-200 print-break-row"
                            >
                              <td className="sticky left-0 z-10 bg-slate-100 border-r border-slate-200 px-3 py-1.5 text-[11px] font-mono tabular-nums text-slate-600">
                                {row.startTime}–{row.endTime}
                              </td>
                              <td
                                colSpan={data.classes.length}
                                className="px-3 py-1.5 text-center text-[11px] font-semibold text-slate-600 tracking-wide"
                              >
                                {row.label} ({row.durationMinutes} menit)
                              </td>
                            </tr>
                          );
                        }

                        const jp = row.jp!;
                        const locked = isSlotLocked(data.settings, day, jp);

                        return (
                          <tr
                            key={`${day}-${jp}`}
                            className={`border-b border-slate-200 ${jp === data.settings.jpPerDay ? 'border-b-2 border-b-slate-300' : ''}`}
                          >
                            <td className="sticky left-0 z-10 bg-white border-r border-slate-200 px-3 py-2 align-top">
                              <div className="flex items-baseline justify-between gap-1">
                                <span className="text-xs font-bold text-slate-900">{day.slice(0, 3)}</span>
                                <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums">
                                  JP {jp}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                                {row.startTime}–{row.endTime}
                              </div>
                            </td>

                            {locked ? (
                              <td
                                colSpan={data.classes.length}
                                className="bg-slate-100 px-3 py-2.5 text-center text-xs font-semibold text-slate-700"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Lock className="w-3.5 h-3.5 text-slate-500 no-print" />
                                  {locked.label}
                                </span>
                              </td>
                            ) : (
                              data.classes.map((cls) => {
                                const entry = data.schedule.find(
                                  (e) => e.day === day && e.jp === jp && e.classId === cls.id
                                );
                                const teacher = entry ? teacherMap.get(entry.teacherId) : undefined;
                                const palette = entry ? getSubjectColor(entry.subject) : null;
                                const isConflict = entry ? conflictEntryIds.has(entry.id) : false;
                                const hint = getCellHint(day, jp, cls.id, entry);

                                let cellClass =
                                  'border-r last:border-r-0 border-slate-200 p-1.5 align-top transition-colors min-h-[58px]';
                                if (hint === 'selected') cellClass += ' ring-2 ring-inset ring-blue-700 bg-blue-50';
                                else if (hint === 'valid') cellClass += ' bg-emerald-50/50 cursor-pointer';
                                else if (hint === 'conflict') cellClass += ' bg-rose-50/70 cursor-pointer';
                                else if (hint === 'dim') cellClass += ' opacity-50';

                                return (
                                  <td key={cls.id} className={cellClass}>
                                    <button
                                      type="button"
                                      onClick={() => handleCellClick(day, jp, cls.id, entry)}
                                      className={`w-full text-left rounded-lg p-2 min-h-[52px] transition-colors flex flex-col justify-between ${
                                        entry
                                          ? isConflict
                                            ? 'bg-rose-100 border border-rose-400 text-rose-950'
                                            : `${palette!.bg} border ${palette!.border} hover:brightness-[0.97]`
                                          : hint === 'valid'
                                            ? 'border border-dashed border-emerald-500 bg-emerald-50/60 text-emerald-800 items-center justify-center'
                                            : 'border border-dashed border-transparent hover:border-slate-300 hover:bg-slate-50 text-slate-400 items-center justify-center'
                                      }`}
                                    >
                                      {entry ? (
                                        <>
                                          <div className="flex items-start justify-between gap-1 w-full">
                                            <span className={`text-xs font-bold leading-snug ${isConflict ? 'text-rose-950' : palette!.text}`}>
                                              {entry.subject}
                                            </span>
                                            {isConflict && (
                                              <AlertTriangle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                                            )}
                                          </div>
                                          <div className={`text-[11px] mt-1 flex flex-wrap items-center gap-x-1.5 ${isConflict ? 'text-rose-800' : palette!.sub}`}>
                                            <span className="font-mono font-semibold">{teacher?.kode || '?'}</span>
                                            {entry.isSpecialRoom && (
                                              <>
                                                <span aria-hidden="true">·</span>
                                                <span className="font-medium truncate">{entry.room}</span>
                                              </>
                                            )}
                                          </div>
                                        </>
                                      ) : hint === 'valid' ? (
                                        <span className="text-[11px] font-semibold">Pindah ke sini</span>
                                      ) : (
                                        <Plus className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 hover:opacity-100 no-print" />
                                      )}
                                    </button>
                                  </td>
                                );
                              })
                            )}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            )}

            {/* CLASS OR TEACHER PERSPECTIVE MATRIX: Rows = JP, Cols = Days */}
            {(viewMode === 'class' || viewMode === 'teacher') && (
              <table className="w-full min-w-[680px] border-collapse text-left print-table">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="sticky left-0 z-10 bg-slate-50 border-r border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 w-[108px]">
                      Jam Ke / Waktu
                    </th>
                    {data.settings.activeDays.map((day) => (
                      <th
                        key={day}
                        className="border-r last:border-r-0 border-slate-200 px-3 py-3 text-xs font-bold text-slate-900 text-center min-w-[140px]"
                      >
                        {day}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {timeline.map((row, rowIdx) => {
                    if (row.type === 'break') {
                      return (
                        <tr
                          key={`brk-${rowIdx}`}
                          className="bg-slate-100/80 border-b border-slate-200 print-break-row"
                        >
                          <td className="sticky left-0 z-10 bg-slate-100 border-r border-slate-200 px-3 py-1.5 text-[11px] font-mono tabular-nums text-slate-600">
                            {row.startTime}–{row.endTime}
                          </td>
                          <td
                            colSpan={data.settings.activeDays.length}
                            className="px-3 py-1.5 text-center text-[11px] font-semibold text-slate-600"
                          >
                            {row.label} ({row.durationMinutes} menit)
                          </td>
                        </tr>
                      );
                    }

                    const jp = row.jp!;
                    return (
                      <tr key={jp} className="border-b border-slate-200">
                        <td className="sticky left-0 z-10 bg-white border-r border-slate-200 px-3 py-2 align-top">
                          <div className="text-xs font-mono font-bold text-blue-700 tabular-nums">
                            JP {jp}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            {row.startTime}–{row.endTime}
                          </div>
                        </td>
                        {data.settings.activeDays.map((day) => {
                          const locked = isSlotLocked(data.settings, day, jp);
                          const entry =
                            viewMode === 'class'
                              ? data.schedule.find(
                                  (e) => e.day === day && e.jp === jp && e.classId === effectiveClassId
                                )
                              : data.schedule.find(
                                  (e) =>
                                    e.day === day && e.jp === jp && e.teacherId === effectiveTeacherId
                                );

                          const isDayOff =
                            viewMode === 'teacher' && currentTeacher
                              ? isTeacherUnavailable(currentTeacher, day, jp)
                              : false;

                          if (locked) {
                            return (
                              <td
                                key={day}
                                className="border-r last:border-r-0 border-slate-200 bg-slate-100 p-2 text-center align-middle text-[11px] font-semibold text-slate-600"
                              >
                                {locked.label}
                              </td>
                            );
                          }

                          if (isDayOff && !entry) {
                            return (
                              <td
                                key={day}
                                className="border-r last:border-r-0 border-slate-200 bg-rose-50/40 p-2 text-center align-middle text-[11px] text-rose-700 font-medium"
                              >
                                Tidak tersedia
                              </td>
                            );
                          }

                          const teacher = entry ? teacherMap.get(entry.teacherId) : undefined;
                          const cls = entry ? classMap.get(entry.classId) : undefined;
                          const palette = entry ? getSubjectColor(entry.subject) : null;
                          const isConflict = entry ? conflictEntryIds.has(entry.id) : false;
                          const hint = getCellHint(day, jp, entry?.classId || effectiveClassId, entry);

                          return (
                            <td
                              key={day}
                              className={`border-r last:border-r-0 border-slate-200 p-1.5 align-top ${
                                hint === 'selected'
                                  ? 'ring-2 ring-inset ring-blue-700 bg-blue-50'
                                  : hint === 'valid'
                                    ? 'bg-emerald-50/50'
                                    : hint === 'conflict'
                                      ? 'bg-rose-50/70'
                                      : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  handleCellClick(
                                    day,
                                    jp,
                                    viewMode === 'class' ? effectiveClassId : entry?.classId || '',
                                    entry
                                  )
                                }
                                className={`w-full text-left rounded-lg p-2 min-h-[56px] transition-colors flex flex-col justify-between ${
                                  entry
                                    ? isConflict
                                      ? 'bg-rose-100 border border-rose-400 text-rose-950'
                                      : `${palette!.bg} border ${palette!.border}`
                                    : hint === 'valid'
                                      ? 'border border-dashed border-emerald-500 bg-emerald-50/60 text-emerald-800 items-center justify-center'
                                      : 'hover:bg-slate-50 text-slate-300 items-center justify-center'
                                }`}
                              >
                                {entry ? (
                                  <>
                                    <div className={`text-xs font-bold leading-snug ${isConflict ? 'text-rose-950' : palette!.text}`}>
                                      {viewMode === 'class' ? entry.subject : cls?.nama || '?'}
                                    </div>
                                    <div className={`text-[11px] mt-1 ${isConflict ? 'text-rose-800' : palette!.sub}`}>
                                      {viewMode === 'class' ? (
                                        <>
                                          <span className="font-mono font-semibold">{teacher?.kode}</span>
                                          <span aria-hidden="true"> · </span>
                                          <span>{entry.room}</span>
                                        </>
                                      ) : (
                                        <>
                                          <span>{entry.subject}</span>
                                          {entry.isSpecialRoom && (
                                            <>
                                              <span aria-hidden="true"> · </span>
                                              <span>{entry.room}</span>
                                            </>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </>
                                ) : hint === 'valid' ? (
                                  <span className="text-[11px] font-semibold">Pindah ke sini</span>
                                ) : (
                                  <span className="text-[11px] text-slate-400">—</span>
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Teacher Total JP Recap Table when in Per Guru view */}
      {viewMode === 'teacher' && (
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 font-display">
              Rekap Total JP Semua Guru
            </h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {data.teachers.length} guru
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 px-4 text-left font-semibold">Kode / Guru</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Mata Pelajaran</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Target</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Terjadwal</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Batas Maks</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teacherSummary.map(({ teacher, target, scheduled, sisa }) => {
                  const isActive = teacher.id === effectiveTeacherId;
                  const over = scheduled > teacher.maxJP;
                  return (
                    <tr
                      key={teacher.id}
                      onClick={() => setSelectedTeacherId(teacher.id)}
                      className={`cursor-pointer transition-colors ${isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                    >
                      <td className="py-2.5 px-4">
                        <span className="font-mono text-xs font-semibold text-blue-800 mr-2">
                          {teacher.kode}
                        </span>
                        <span className="font-medium text-slate-900">{teacher.nama}</span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">
                        {teacher.mapel.join(', ')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                        {target} JP
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs font-bold text-slate-900">
                        {scheduled} JP
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500">
                        {teacher.maxJP} JP
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium">
                        {over ? (
                          <span className="text-rose-700">Melebihi batas</span>
                        ) : sisa === 0 && target > 0 ? (
                          <span className="text-emerald-700">Terpenuhi</span>
                        ) : target === 0 ? (
                          <span className="text-slate-400">Tanpa beban</span>
                        ) : (
                          <span className="text-amber-700">Sisa {sisa} JP</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Formal Print Signatures — Kepala Sekolah & Waka Kurikulum */}
      <div className="print-only print-signatures">
        <div className="grid grid-cols-2 gap-12 text-xs text-slate-900 mt-8">
          <div className="text-center">
            <p>Mengetahui,</p>
            <p className="font-semibold">Kepala Sekolah</p>
            <div className="h-16" />
            <p className="font-bold underline">{data.school.namaKepalaSekolah}</p>
            <p className="font-mono text-[11px] mt-0.5">
              NIP. {data.school.nipKepalaSekolah || '-'}
            </p>
          </div>
          <div className="text-center">
            <p>
              {data.school.kota || '…………'}, {formatIndonesianDate()}
            </p>
            <p className="font-semibold">Waka Bidang Kurikulum</p>
            <div className="h-16" />
            <p className="font-bold underline">{data.school.namaWakaKurikulum}</p>
            <p className="font-mono text-[11px] mt-0.5">
              NIP. {data.school.nipWakaKurikulum || '-'}
            </p>
          </div>
        </div>
      </div>

      {/* Real-Time Conflict Validation Modal */}
      <Modal
        open={Boolean(conflictAlert)}
        onClose={() => setConflictAlert(null)}
        title="Validasi Anti Bentrok"
        subtitle="Perubahan diblokir karena melanggar aturan penjadwalan"
      >
        <div className="space-y-3">
          {conflictAlert?.map((c, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{c.message}</span>
            </div>
          ))}
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setConflictAlert(null)}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 min-h-[42px]"
            >
              Mengerti
            </button>
          </div>
        </div>
      </Modal>

      {/* Manual Slot Assignment Modal */}
      <Modal
        open={Boolean(manualSlotTarget)}
        onClose={() => setManualSlotTarget(null)}
        title={
          manualSlotTarget
            ? `Isi Slot ${manualSlotTarget.day} JP ${manualSlotTarget.jp}`
            : 'Isi Slot'
        }
        subtitle={
          manualSlotTarget && viewMode !== 'teacher'
            ? `Kelas ${classMap.get(manualSlotTarget.classId)?.nama || ''} · Pilih dari sisa alokasi JP yang belum terjadwal`
            : 'Pilih dari sisa alokasi JP yang belum terjadwal'
        }
      >
        {manualCandidates.length === 0 ? (
          <div className="py-4 text-center">
            <p className="text-sm text-slate-600">
              Tidak ada sisa alokasi JP untuk slot ini. Semua beban mengajar sudah terjadwal.
            </p>
            <button
              type="button"
              onClick={() => setManualSlotTarget(null)}
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white min-h-[40px]"
            >
              Tutup
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {manualCandidates.map(({ item, room, isSpecialRoom, issues }) => (
              <div
                key={item.allocationId}
                className="rounded-lg border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">
                    {item.subject}{' '}
                    <span className="font-mono text-xs font-medium text-slate-500">
                      ({item.className})
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {item.teacherName} ({item.teacherCode}) · Sisa {item.remainingJP} JP
                    {isSpecialRoom ? ` · ${room}` : ''}
                  </div>
                  {issues.length > 0 && (
                    <div className="mt-1.5 text-xs text-rose-700 font-medium">
                      {issues[0].message}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={issues.length > 0}
                  onClick={() => {
                    if (!manualSlotTarget) return;
                    onAddManualEntry({
                      allocationId: item.allocationId,
                      day: manualSlotTarget.day,
                      jp: manualSlotTarget.jp,
                      classId: item.classId,
                      teacherId: item.teacherId,
                      subject: item.subject,
                      room,
                      isSpecialRoom,
                    });
                    setManualSlotTarget(null);
                  }}
                  className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap shrink-0 min-h-[38px]"
                >
                  {issues.length > 0 ? 'Bentrok' : 'Tempatkan'}
                </button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Clear Schedule Confirmation */}
      <Modal
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Kosongkan Seluruh Jadwal?"
        subtitle="Data master guru, kelas, dan alokasi beban mengajar tidak akan terhapus."
        maxWidthClass="sm:max-w-sm"
      >
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setConfirmClearOpen(false)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onClearSchedule();
              setSelectedEntryId(null);
              setConfirmClearOpen(false);
            }}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 min-h-[42px]"
          >
            Ya, Kosongkan
          </button>
        </div>
      </Modal>
    </div>
  );
};
