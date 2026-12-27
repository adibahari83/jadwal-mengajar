import React, { useMemo, useState } from 'react';
import { CalendarOff, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { AppData, DayName, Teacher } from '../types';
import { slotKey } from '../utils/time';
import { Modal } from './Modal';

interface TeachersViewProps {
  data: AppData;
  onSaveTeacher: (teacher: Teacher) => void;
  onDeleteTeacher: (teacherId: string) => void;
}

const emptyForm = (): Teacher => ({
  id: '',
  nama: '',
  nip: '',
  kode: '',
  mapel: [],
  maxJP: 24,
  unavailableDays: [],
  unavailableSlots: [],
});

export const TeachersView: React.FC<TeachersViewProps> = ({
  data,
  onSaveTeacher,
  onDeleteTeacher,
}) => {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [mapelInput, setMapelInput] = useState('');
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.teachers;
    return data.teachers.filter(
      (t) =>
        t.nama.toLowerCase().includes(q) ||
        t.kode.toLowerCase().includes(q) ||
        t.nip.toLowerCase().includes(q) ||
        t.mapel.some((m) => m.toLowerCase().includes(q))
    );
  }, [data.teachers, query]);

  const openCreate = () => {
    setEditing(emptyForm());
    setMapelInput('');
    setError('');
  };

  const openEdit = (teacher: Teacher) => {
    setEditing({
      ...teacher,
      mapel: [...teacher.mapel],
      unavailableDays: [...teacher.unavailableDays],
      unavailableSlots: [...teacher.unavailableSlots],
    });
    setMapelInput(teacher.mapel.join(', '));
    setError('');
  };

  const toggleDayOff = (day: DayName) => {
    if (!editing) return;
    const exists = editing.unavailableDays.includes(day);
    setEditing({
      ...editing,
      unavailableDays: exists
        ? editing.unavailableDays.filter((d) => d !== day)
        : [...editing.unavailableDays, day],
    });
  };

  const toggleSlotOff = (day: DayName, jp: number) => {
    if (!editing) return;
    const sk = slotKey(day, jp);
    const exists = editing.unavailableSlots.includes(sk);
    setEditing({
      ...editing,
      unavailableSlots: exists
        ? editing.unavailableSlots.filter((s) => s !== sk)
        : [...editing.unavailableSlots, sk],
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const nama = editing.nama.trim();
    const kode = editing.kode.trim().toUpperCase();
    const mapelList = mapelInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (!nama) {
      setError('Nama guru wajib diisi.');
      return;
    }
    if (!kode) {
      setError('Kode guru wajib diisi (misal: AFZ).');
      return;
    }
    const duplicateKode = data.teachers.some(
      (t) => t.id !== editing.id && t.kode.toUpperCase() === kode
    );
    if (duplicateKode) {
      setError(`Kode guru "${kode}" sudah dipakai oleh guru lain.`);
      return;
    }
    if (mapelList.length === 0) {
      setError('Minimal masukkan satu mata pelajaran yang diampu.');
      return;
    }
    if (editing.maxJP < 1 || editing.maxJP > 60) {
      setError('Batas maksimal JP harus antara 1 hingga 60.');
      return;
    }

    onSaveTeacher({
      ...editing,
      id: editing.id || `t-${Date.now().toString(36)}`,
      nama,
      kode,
      nip: editing.nip.trim(),
      mapel: mapelList,
      maxJP: Number(editing.maxJP),
    });
    setEditing(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, kode, NIP, atau mapel..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Guru</span>
        </button>
      </div>

      {/* Desktop Table & Mobile Stacked Rows */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">
              Tidak ada data guru yang sesuai pencarian.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 text-left font-semibold">Kode & Nama Guru</th>
                  <th className="py-3 px-4 text-left font-semibold hidden md:table-cell">NIP</th>
                  <th className="py-3 px-4 text-left font-semibold">Mata Pelajaran</th>
                  <th className="py-3 px-4 text-right font-semibold">Beban / Maks</th>
                  <th className="py-3 px-4 text-left font-semibold hidden sm:table-cell">Tidak Tersedia</th>
                  <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((teacher) => {
                  const targetJP = data.allocations
                    .filter((a) => a.teacherId === teacher.id)
                    .reduce((s, a) => s + a.jpPerWeek, 0);
                  const scheduledJP = data.schedule.filter((s) => s.teacherId === teacher.id).length;
                  const offCount =
                    teacher.unavailableDays.length * data.settings.jpPerDay +
                    teacher.unavailableSlots.length;

                  return (
                    <tr key={teacher.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{teacher.nama}</div>
                        <div className="text-xs text-slate-500 font-mono mt-0.5">
                          Kode: {teacher.kode}
                          <span className="md:hidden"> · {teacher.nip || '-'}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 hidden md:table-cell">
                        {teacher.nip || '-'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {teacher.mapel.join(', ')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <span className={targetJP > teacher.maxJP ? 'text-rose-700 font-bold' : 'text-slate-900 font-semibold'}>
                          {scheduledJP}/{targetJP}
                        </span>
                        <span className="text-slate-400"> · maks {teacher.maxJP} JP</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 hidden sm:table-cell">
                        {teacher.unavailableDays.length > 0 ? (
                          <span>Libur: {teacher.unavailableDays.join(', ')}</span>
                        ) : teacher.unavailableSlots.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-800">
                            <CalendarOff className="w-3.5 h-3.5 shrink-0" />
                            <span className="font-mono tabular-nums">{offCount} slot</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">Selalu tersedia</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(teacher)}
                            aria-label={`Edit ${teacher.nama}`}
                            className="p-2 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition-colors min-w-[38px] min-h-[38px] flex items-center justify-center"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(teacher)}
                            aria-label={`Hapus ${teacher.nama}`}
                            className="p-2 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 transition-colors min-w-[38px] min-h-[38px] flex items-center justify-center"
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

      {/* Add / Edit Teacher Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit Data Guru' : 'Tambah Data Guru'}
        subtitle="Atur identitas, batas beban mengajar, dan hari/jam tidak tersedia"
        maxWidthClass="sm:max-w-2xl"
      >
        {editing && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lengkap & Gelar
                </label>
                <input
                  type="text"
                  value={editing.nama}
                  onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                  placeholder="Misal: Drs. Ahmad Fauzi"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kode Guru
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={editing.kode}
                  onChange={(e) => setEditing({ ...editing, kode: e.target.value.toUpperCase() })}
                  placeholder="AFZ"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NIP (Opsional)
                </label>
                <input
                  type="text"
                  value={editing.nip}
                  onChange={(e) => setEditing({ ...editing, nip: e.target.value })}
                  placeholder="197504122003121004"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Maks JP / Minggu
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={editing.maxJP}
                  onChange={(e) =>
                    setEditing({ ...editing, maxJP: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mata Pelajaran yang Diampu (pisahkan dengan koma)
              </label>
              <input
                type="text"
                value={mapelInput}
                onChange={(e) => setMapelInput(e.target.value)}
                placeholder="Misal: Matematika, Matematika Peminatan"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>

            {/* Day-Off & Slot Unavailability Grid */}
            <div className="pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                <label className="text-xs font-semibold text-slate-800">
                  Hari / Jam Tidak Tersedia (Day-Off)
                </label>
                <span className="text-[11px] text-slate-500">
                  Klik nama hari untuk libur penuh, atau klik sel JP tertentu
                </span>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-center text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="py-2 px-2 text-slate-600 font-semibold w-12">JP</th>
                      {data.settings.activeDays.map((day) => {
                        const fullOff = editing.unavailableDays.includes(day);
                        return (
                          <th key={day} className="py-1.5 px-1 border-l border-slate-200">
                            <button
                              type="button"
                              onClick={() => toggleDayOff(day)}
                              className={`w-full rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                                fullOff
                                  ? 'bg-rose-600 text-white'
                                  : 'text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              {day.slice(0, 3)}
                              {fullOff ? ' (Off)' : ''}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: data.settings.jpPerDay }, (_, i) => i + 1).map((jp) => (
                      <tr key={jp} className="border-t border-slate-100">
                        <td className="py-1.5 px-2 font-mono text-slate-500 font-medium tabular-nums">
                          {jp}
                        </td>
                        {data.settings.activeDays.map((day) => {
                          const fullOff = editing.unavailableDays.includes(day);
                          const slotOff = editing.unavailableSlots.includes(slotKey(day, jp));
                          const isOff = fullOff || slotOff;
                          return (
                            <td key={day} className="p-1 border-l border-slate-100">
                              <button
                                type="button"
                                disabled={fullOff}
                                onClick={() => toggleSlotOff(day, jp)}
                                className={`w-full h-7 rounded text-[10px] font-semibold transition-colors ${
                                  isOff
                                    ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                    : 'bg-white text-emerald-700 border border-slate-200 hover:bg-slate-50'
                                } ${fullOff ? 'opacity-70 cursor-not-allowed' : ''}`}
                              >
                                {isOff ? 'Off' : 'OK'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 min-h-[42px]"
              >
                Simpan Guru
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Confirm */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Data Guru?"
        subtitle={
          deleteTarget
            ? `Alokasi dan jadwal milik ${deleteTarget.nama} juga akan dihapus.`
            : undefined
        }
        maxWidthClass="sm:max-w-sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 min-h-[42px]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              if (deleteTarget) onDeleteTeacher(deleteTarget.id);
              setDeleteTarget(null);
            }}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 min-h-[42px]"
          >
            Hapus
          </button>
        </div>
      </Modal>
    </div>
  );
};
