import React, { useState } from 'react';
import { DoorOpen, Edit3, Plus, Trash2 } from 'lucide-react';
import { AppData, SchoolClass } from '../types';
import { Modal } from './Modal';

interface ClassesViewProps {
  data: AppData;
  onSaveClass: (cls: SchoolClass) => void;
  onDeleteClass: (classId: string) => void;
  onAddSpecialRoom: (roomName: string) => void;
  onRemoveSpecialRoom: (roomName: string) => void;
}

export const ClassesView: React.FC<ClassesViewProps> = ({
  data,
  onSaveClass,
  onDeleteClass,
  onAddSpecialRoom,
  onRemoveSpecialRoom,
}) => {
  const [editing, setEditing] = useState<SchoolClass | null>(null);
  const [error, setError] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [roomError, setRoomError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SchoolClass | null>(null);

  const openCreate = () => {
    setEditing({ id: '', nama: '', tingkat: 'X', ruangKelas: '' });
    setError('');
  };

  const openEdit = (cls: SchoolClass) => {
    setEditing({ ...cls });
    setError('');
  };

  const handleSubmitClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const nama = editing.nama.trim();
    const ruangKelas = editing.ruangKelas.trim();

    if (!nama) {
      setError('Nama kelas / rombel wajib diisi (misal: X-IPA-1).');
      return;
    }
    if (!ruangKelas) {
      setError('Ruang kelas wajib diisi (misal: R.101).');
      return;
    }
    const dup = data.classes.some(
      (c) => c.id !== editing.id && c.nama.toLowerCase() === nama.toLowerCase()
    );
    if (dup) {
      setError(`Kelas "${nama}" sudah terdaftar.`);
      return;
    }

    onSaveClass({
      id: editing.id || `c-${Date.now().toString(36)}`,
      nama,
      tingkat: editing.tingkat.trim() || 'X',
      ruangKelas,
    });
    setEditing(null);
  };

  const handleAddRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newRoom.trim();
    if (!cleaned) {
      setRoomError('Nama ruang khusus tidak boleh kosong.');
      return;
    }
    if (data.specialRooms.some((r) => r.toLowerCase() === cleaned.toLowerCase())) {
      setRoomError(`Ruang "${cleaned}" sudah ada dalam daftar.`);
      return;
    }
    onAddSpecialRoom(cleaned);
    setNewRoom('');
    setRoomError('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left 2 cols: Classes / Rombel CRUD */}
      <div className="lg:col-span-2 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 font-display">
              Daftar Kelas & Rombongan Belajar
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Setiap kelas memiliki ruang tetap (homeroom) dan dapat menggunakan ruang khusus saat praktik.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Kelas</span>
          </button>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          {data.classes.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada data kelas. Klik &ldquo;Tambah Kelas&rdquo; untuk memulai.
            </div>
          ) : (
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 text-left font-semibold">Kelas / Rombel</th>
                  <th className="py-3 px-4 text-left font-semibold">Tingkat</th>
                  <th className="py-3 px-4 text-left font-semibold">Ruang Kelas</th>
                  <th className="py-3 px-4 text-right font-semibold">Terjadwal / Target</th>
                  <th className="py-3 px-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.classes.map((cls) => {
                  const target = data.allocations
                    .filter((a) => a.classId === cls.id)
                    .reduce((s, a) => s + a.jpPerWeek, 0);
                  const scheduled = data.schedule.filter((s) => s.classId === cls.id).length;
                  return (
                    <tr key={cls.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">{cls.nama}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">Kelas {cls.tingkat}</td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-700">
                        {cls.ruangKelas}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        <span className="font-semibold text-slate-900">
                          {scheduled}/{target} JP
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(cls)}
                            aria-label={`Edit ${cls.nama}`}
                            className="p-2 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-700 min-w-[38px] min-h-[38px] flex items-center justify-center"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cls)}
                            aria-label={`Hapus ${cls.nama}`}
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
          )}
        </div>
      </div>

      {/* Right col: Special Rooms (Anti-Clash Shared Resources) */}
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 font-display">
            Ruang Khusus & Laboratorium
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tidak dapat dipakai dua kelas berbeda pada hari dan JP yang sama.
          </p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-4">
          <form onSubmit={handleAddRoom} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={newRoom}
                onChange={(e) => {
                  setNewRoom(e.target.value);
                  setRoomError('');
                }}
                placeholder="Misal: Lab Bahasa"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[42px]"
              >
                Tambah
              </button>
            </div>
            {roomError && <p className="text-xs text-rose-600">{roomError}</p>}
          </form>

          <ul className="divide-y divide-slate-100">
            {data.specialRooms.length === 0 ? (
              <li className="py-4 text-center text-xs text-slate-400">
                Belum ada ruang khusus terdaftar.
              </li>
            ) : (
              data.specialRooms.map((room) => {
                const usedCount = data.allocations
                  .filter((a) => a.specialRoom.toLowerCase() === room.toLowerCase())
                  .reduce((s, a) => s + a.jpPerWeek, 0);
                return (
                  <li
                    key={room}
                    className="py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <DoorOpen className="w-4 h-4 text-blue-700 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{room}</div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Beban pakai: {usedCount} JP/minggu
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveSpecialRoom(room)}
                      aria-label={`Hapus ruang ${room}`}
                      className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </div>

      {/* Add/Edit Class Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit Data Kelas' : 'Tambah Data Kelas'}
        maxWidthClass="sm:max-w-md"
      >
        {editing && (
          <form onSubmit={handleSubmitClass} className="space-y-4">
            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Kelas / Rombel
              </label>
              <input
                type="text"
                value={editing.nama}
                onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                placeholder="Misal: VII-A atau X-IPA-1"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tingkat
                </label>
                <input
                  type="text"
                  value={editing.tingkat}
                  onChange={(e) => setEditing({ ...editing, tingkat: e.target.value })}
                  placeholder="X / VII / XI"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ruang Kelas
                </label>
                <input
                  type="text"
                  value={editing.ruangKelas}
                  onChange={(e) => setEditing({ ...editing, ruangKelas: e.target.value })}
                  placeholder="Misal: R.101"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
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
                Simpan Kelas
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Class Confirm */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Kelas?"
        subtitle={
          deleteTarget
            ? `Alokasi dan jadwal untuk kelas ${deleteTarget.nama} juga akan dihapus.`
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
              if (deleteTarget) onDeleteClass(deleteTarget.id);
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
