import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { Allocation, AppData } from '../types';
import { Modal } from './Modal';

interface AllocationsViewProps {
  data: AppData;
  onSaveAllocation: (allocation: Allocation) => void;
  onDeleteAllocation: (allocationId: string) => void;
}

export const AllocationsView: React.FC<AllocationsViewProps> = ({
  data,
  onSaveAllocation,
  onDeleteAllocation,
}) => {
  const [filterClassId, setFilterClassId] = useState<string>('ALL');
  const [filterTeacherId, setFilterTeacherId] = useState<string>('ALL');
  const [editing, setEditing] = useState<Allocation | null>(null);
  const [error, setError] = useState('');

  const teacherMap = useMemo(() => new Map(data.teachers.map((t) => [t.id, t])), [data.teachers]);
  const classMap = useMemo(() => new Map(data.classes.map((c) => [c.id, c])), [data.classes]);

  const filtered = useMemo(() => {
    return data.allocations.filter((a) => {
      if (filterClassId !== 'ALL' && a.classId !== filterClassId) return false;
      if (filterTeacherId !== 'ALL' && a.teacherId !== filterTeacherId) return false;
      return true;
    });
  }, [data.allocations, filterClassId, filterTeacherId]);

  const totalFilteredJP = useMemo(
    () => filtered.reduce((sum, a) => sum + a.jpPerWeek, 0),
    [filtered]
  );

  const openCreate = () => {
    const defaultTeacher = data.teachers[0];
    setEditing({
      id: '',
      teacherId: defaultTeacher?.id || '',
      subject: defaultTeacher?.mapel[0] || '',
      classId: data.classes[0]?.id || '',
      jpPerWeek: 2,
      specialRoom: '',
    });
    setError('');
  };

  const openEdit = (alloc: Allocation) => {
    setEditing({ ...alloc });
    setError('');
  };

  const handleTeacherChange = (newTeacherId: string) => {
    if (!editing) return;
    const t = teacherMap.get(newTeacherId);
    setEditing({
      ...editing,
      teacherId: newTeacherId,
      subject: t?.mapel[0] || editing.subject,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.teacherId) {
      setError('Pilih guru pengampu.');
      return;
    }
    if (!editing.classId) {
      setError('Pilih kelas tujuan.');
      return;
    }
    if (!editing.subject.trim()) {
      setError('Nama mata pelajaran wajib diisi.');
      return;
    }
    if (editing.jpPerWeek < 1 || editing.jpPerWeek > 20) {
      setError('Jumlah JP per minggu harus antara 1 sampai 20.');
      return;
    }

    onSaveAllocation({
      ...editing,
      id: editing.id || `a-${Date.now().toString(36)}`,
      subject: editing.subject.trim(),
      jpPerWeek: Number(editing.jpPerWeek),
    });
    setEditing(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterClassId}
            onChange={(e) => setFilterClassId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 min-h-[40px] focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">Semua Kelas</option>
            {data.classes.map((c) => (
              <option key={c.id} value={c.id}>
                Kelas {c.nama}
              </option>
            ))}
          </select>

          <select
            value={filterTeacherId}
            onChange={(e) => setFilterTeacherId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 min-h-[40px] focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">Semua Guru</option>
            {data.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.kode} — {t.nama}
              </option>
            ))}
          </select>

          <span className="text-xs text-slate-500 font-mono tabular-nums px-1">
            Total: <strong className="text-slate-900">{totalFilteredJP} JP</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={openCreate}
          disabled={data.teachers.length === 0 || data.classes.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Plotting</span>
        </button>
      </div>

      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada alokasi beban mengajar pada filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 text-left font-semibold">Kelas</th>
                  <th className="py-3 px-4 text-left font-semibold">Mata Pelajaran</th>
                  <th className="py-3 px-4 text-left font-semibold">Guru Pengampu</th>
                  <th className="py-3 px-4 text-left font-semibold hidden sm:table-cell">Ruang</th>
                  <th className="py-3 px-4 text-right font-semibold">Alokasi</th>
                  <th className="py-3 px-4 text-right font-semibold">Terjadwal</th>
                  <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((alloc) => {
                  const teacher = teacherMap.get(alloc.teacherId);
                  const cls = classMap.get(alloc.classId);
                  const scheduled = data.schedule.filter((s) => s.allocationId === alloc.id).length;
                  const complete = scheduled >= alloc.jpPerWeek;

                  return (
                    <tr key={alloc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                        {cls?.nama || '?'}
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-medium">
                        {alloc.subject}
                        <span className="sm:hidden block text-[11px] text-slate-500">
                          {alloc.specialRoom || cls?.ruangKelas || '-'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <span className="font-mono font-semibold text-blue-800 mr-1.5">
                          {teacher?.kode || '?'}
                        </span>
                        <span>{teacher?.nama || '?'}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 hidden sm:table-cell">
                        {alloc.specialRoom ? (
                          <span className="font-medium text-blue-800">{alloc.specialRoom}</span>
                        ) : (
                          <span>{cls?.ruangKelas || 'Ruang Kelas'}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {alloc.jpPerWeek} JP
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold">
                        <span className={complete ? 'text-emerald-700' : scheduled > 0 ? 'text-amber-700' : 'text-slate-400'}>
                          {scheduled}/{alloc.jpPerWeek}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(alloc)}
                            aria-label="Edit plotting"
                            className="p-2 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-700 min-w-[38px] min-h-[38px] flex items-center justify-center"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAllocation(alloc.id)}
                            aria-label="Hapus plotting"
                            className="p-2 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 min-w-[38px] min-h-[38px] flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Allocation Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit Alokasi Beban Mengajar' : 'Tambah Alokasi Beban Mengajar'}
        subtitle="Hubungkan guru, mata pelajaran, kelas, jumlah JP, dan ruang khusus (bila ada)"
      >
        {editing && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Guru Pengampu
              </label>
              <select
                value={editing.teacherId}
                onChange={(e) => handleTeacherChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              >
                {data.teachers.map((t) => {
                  const used = data.allocations
                    .filter((a) => a.teacherId === t.id && a.id !== editing.id)
                    .reduce((s, a) => s + a.jpPerWeek, 0);
                  return (
                    <option key={t.id} value={t.id}>
                      {t.kode} — {t.nama} (teralokasi {used}/{t.maxJP} JP)
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mata Pelajaran
                </label>
                <input
                  type="text"
                  list="subject-suggestions"
                  value={editing.subject}
                  onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
                  placeholder="Misal: Matematika"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                />
                <datalist id="subject-suggestions">
                  {Array.from(new Set(data.teachers.flatMap((t) => t.mapel))).map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kelas
                </label>
                <select
                  value={editing.classId}
                  onChange={(e) => setEditing({ ...editing, classId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                >
                  {data.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nama} ({c.ruangKelas})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jumlah JP / Minggu
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={editing.jpPerWeek}
                  onChange={(e) =>
                    setEditing({ ...editing, jpPerWeek: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ruang Khusus (Opsional)
                </label>
                <select
                  value={editing.specialRoom}
                  onChange={(e) => setEditing({ ...editing, specialRoom: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                >
                  <option value="">Ruang Kelas Tetap</option>
                  {data.specialRooms.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 min-h-[42px]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 min-h-[42px]"
              >
                Simpan Plotting
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
