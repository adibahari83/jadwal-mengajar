import React, { useMemo } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, Info } from 'lucide-react';
import { ActiveTab, AppData, ConflictDetail, UnscheduledItem } from '../types';

interface ConstraintsViewProps {
  data: AppData;
  conflicts: ConflictDetail[];
  unscheduled: UnscheduledItem[];
  onGenerate: () => void;
  onNavigate: (tab: ActiveTab) => void;
}

export const ConstraintsView: React.FC<ConstraintsViewProps> = ({
  data,
  conflicts,
  unscheduled,
  onGenerate,
  onNavigate,
}) => {
  const totalTargetJP = useMemo(
    () => data.allocations.reduce((s, a) => s + a.jpPerWeek, 0),
    [data.allocations]
  );
  const totalRemainingJP = useMemo(
    () => unscheduled.reduce((s, u) => s + u.remainingJP, 0),
    [unscheduled]
  );

  const teacherStats = useMemo(() => {
    return data.teachers.map((t) => {
      const target = data.allocations
        .filter((a) => a.teacherId === t.id)
        .reduce((s, a) => s + a.jpPerWeek, 0);
      const scheduled = data.schedule.filter((s) => s.teacherId === t.id).length;
      return { teacher: t, target, scheduled, sisa: Math.max(0, target - scheduled) };
    });
  }, [data.teachers, data.allocations, data.schedule]);

  return (
    <div className="space-y-6">
      {/* Compact Metric Strip (flat, hairline divided) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">Total Alokasi</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {totalTargetJP} JP
          </div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">Terjadwal</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {data.schedule.length} JP
          </div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">Sisa Belum Masuk</div>
          <div
            className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
              totalRemainingJP === 0 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {totalRemainingJP} JP
          </div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">Bentrok Aktif</div>
          <div
            className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
              conflicts.length === 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {conflicts.length}
          </div>
        </div>
      </div>

      {/* Active Conflict Audit */}
      {conflicts.length > 0 && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Ditemukan {conflicts.length} Pelanggaran Aturan Jadwal</span>
          </div>
          <ul className="space-y-1.5 text-xs text-rose-900">
            {conflicts.map((c, idx) => (
              <li key={idx} className="leading-relaxed">
                • {c.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Unscheduled / Sisa JP Report */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 font-display">
              Laporan Kendala & Sisa JP
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar alokasi mata pelajaran yang belum terjadwal beserta penyebab spesifiknya.
            </p>
          </div>
          <button
            type="button"
            onClick={onGenerate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 min-h-[38px]"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Generate Ulang</span>
          </button>
        </div>

        {unscheduled.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">
              Seluruh Alokasi JP Telah Terpenuhi
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Tidak ada sisa JP ataupun kendala jadwal saat ini.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {unscheduled.map((item) => (
              <div
                key={item.allocationId}
                className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-bold text-slate-900">
                    {item.subject}{' '}
                    <span className="font-normal text-slate-500">
                      · Kelas {item.className} · {item.teacherName} ({item.teacherCode})
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.reason}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.details}</p>
                </div>
                <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                  <span className="text-xs font-mono tabular-nums font-bold text-rose-700 whitespace-nowrap">
                    Sisa {item.remainingJP} / {item.targetJP} JP
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('guru')}
                      className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                    >
                      Atur Guru
                    </button>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('plotting')}
                      className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                    >
                      Edit Plotting
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Teacher Load Recap Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900 font-display">
            Rekapitulasi Beban Mengajar Guru
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 px-4 text-left font-semibold">Guru</th>
                <th className="py-2.5 px-4 text-right font-semibold">Target</th>
                <th className="py-2.5 px-4 text-right font-semibold">Terjadwal</th>
                <th className="py-2.5 px-4 text-right font-semibold">Maks JP</th>
                <th className="py-2.5 px-4 text-left font-semibold w-40">Utilisasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {teacherStats.map(({ teacher, target, scheduled }) => {
                const pct = teacher.maxJP > 0 ? Math.min(100, Math.round((scheduled / teacher.maxJP) * 100)) : 0;
                const over = scheduled > teacher.maxJP || target > teacher.maxJP;
                return (
                  <tr key={teacher.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{teacher.nama}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {teacher.kode} · {teacher.mapel.join(', ')}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {target} JP
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-bold text-slate-900">
                      {scheduled} JP
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500">
                      {teacher.maxJP} JP
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              over ? 'bg-rose-600' : pct >= 85 ? 'bg-amber-500' : 'bg-blue-700'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-[11px] text-slate-600 w-9 text-right">
                          {pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
