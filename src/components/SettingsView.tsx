import React, { useRef, useState } from 'react';
import { Download, Lock, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { ALL_DAYS, AppData, DayName, ScheduleSettings, SchoolIdentity } from '../types';
import { Modal } from './Modal';

interface SettingsViewProps {
  data: AppData;
  onUpdateSchool: (school: SchoolIdentity) => void;
  onUpdateSettings: (settings: ScheduleSettings) => void;
  onExportJSON: () => void;
  onImportJSON: (fileText: string) => void;
  onResetSeed: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  onUpdateSchool,
  onUpdateSettings,
  onExportJSON,
  onImportJSON,
  onResetSeed,
}) => {
  const [school, setSchool] = useState<SchoolIdentity>(data.school);
  const [settings, setSettings] = useState<ScheduleSettings>(data.settings);
  const [savedNote, setSavedNote] = useState('');
  const [newBreakAfter, setNewBreakAfter] = useState(4);
  const [newBreakLabel, setNewBreakLabel] = useState('Istirahat');
  const [newBreakDur, setNewBreakDur] = useState(15);
  const [newLockDay, setNewLockDay] = useState<DayName>('Senin');
  const [newLockJP, setNewLockJP] = useState(1);
  const [newLockLabel, setNewLockLabel] = useState('Upacara Bendera');
  const [confirmReset, setConfirmReset] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const notify = (msg: string) => {
    setSavedNote(msg);
    setTimeout(() => setSavedNote(''), 3000);
  };

  const handleSaveSchool = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSchool(school);
    notify('Identitas sekolah berhasil disimpan.');
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (settings.activeDays.length === 0) return;
    onUpdateSettings(settings);
    notify('Pengaturan waktu dan slot terkunci berhasil disimpan.');
  };

  const setActiveDayPreset = (preset: '5hari' | '6hari') => {
    const days: DayName[] =
      preset === '5hari'
        ? ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']
        : [...ALL_DAYS];
    setSettings({ ...settings, activeDays: days });
  };

  const addBreak = () => {
    const label = newBreakLabel.trim() || 'Istirahat';
    setSettings({
      ...settings,
      breaks: [
        ...settings.breaks,
        {
          id: `brk-${Date.now().toString(36)}`,
          afterJP: Math.max(1, Math.min(settings.jpPerDay, Number(newBreakAfter) || 1)),
          label,
          durationMinutes: Math.max(5, Number(newBreakDur) || 15),
        },
      ].sort((a, b) => a.afterJP - b.afterJP),
    });
  };

  const removeBreak = (id: string) => {
    setSettings({
      ...settings,
      breaks: settings.breaks.filter((b) => b.id !== id),
    });
  };

  const addLockedSlot = () => {
    const label = newLockLabel.trim() || 'Kegiatan Sekolah';
    const exists = settings.lockedSlots.some((l) => l.day === newLockDay && l.jp === newLockJP);
    if (exists) return;
    setSettings({
      ...settings,
      lockedSlots: [
        ...settings.lockedSlots,
        {
          id: `lck-${Date.now().toString(36)}`,
          day: newLockDay,
          jp: Math.max(1, Math.min(settings.jpPerDay, Number(newLockJP) || 1)),
          label,
        },
      ],
    });
  };

  const removeLockedSlot = (id: string) => {
    setSettings({
      ...settings,
      lockedSlots: settings.lockedSlots.filter((l) => l.id !== id),
    });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJSON(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {savedNote && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {savedNote}
        </div>
      )}

      {/* 1. Identitas Sekolah */}
      <form
        onSubmit={handleSaveSchool}
        className="rounded-xl bg-white border border-slate-200 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900 font-display">
            Identitas Sekolah & Kop Cetak
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Digunakan pada judul aplikasi, ekspor Excel, kop surat, dan tanda tangan PDF.
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Sekolah
              </label>
              <input
                type="text"
                value={school.namaSekolah}
                onChange={(e) => setSchool({ ...school, namaSekolah: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NPSN</label>
              <input
                type="text"
                value={school.npsn}
                onChange={(e) => setSchool({ ...school, npsn: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat</label>
              <input
                type="text"
                value={school.alamat}
                onChange={(e) => setSchool({ ...school, alamat: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kota / Kabupaten
              </label>
              <input
                type="text"
                value={school.kota}
                onChange={(e) => setSchool({ ...school, kota: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tahun Pelajaran
              </label>
              <input
                type="text"
                value={school.tahunPelajaran}
                onChange={(e) => setSchool({ ...school, tahunPelajaran: e.target.value })}
                placeholder="2025/2026"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
              <select
                value={school.semester}
                onChange={(e) =>
                  setSchool({ ...school, semester: e.target.value as 'Ganjil' | 'Genap' })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                value={school.namaKepalaSekolah}
                onChange={(e) => setSchool({ ...school, namaKepalaSekolah: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NIP Kepala Sekolah
              </label>
              <input
                type="text"
                value={school.nipKepalaSekolah}
                onChange={(e) => setSchool({ ...school, nipKepalaSekolah: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Waka Kurikulum
              </label>
              <input
                type="text"
                value={school.namaWakaKurikulum}
                onChange={(e) => setSchool({ ...school, namaWakaKurikulum: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NIP Waka Kurikulum
              </label>
              <input
                type="text"
                value={school.nipWakaKurikulum}
                onChange={(e) => setSchool({ ...school, nipWakaKurikulum: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 min-h-[42px]"
            >
              Simpan Identitas
            </button>
          </div>
        </div>
      </form>

      {/* 2. Pengaturan Hari Aktif, Jam Pelajaran, Istirahat & Slot Terkunci */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl bg-white border border-slate-200 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900 font-display">
            Pengaturan Waktu, Istirahat & Slot Terkunci
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Slot istirahat dan kegiatan sekolah otomatis dikunci dari penjadwalan mata pelajaran.
          </p>
        </div>

        <div className="p-5 space-y-5">
          {/* Active Days */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Hari Aktif Sekolah
            </label>
            <div className="inline-flex rounded-lg bg-slate-100 p-1 gap-1">
              <button
                type="button"
                onClick={() => setActiveDayPreset('5hari')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors min-h-[38px] ${
                  settings.activeDays.length === 5
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Senin–Jumat (5 Hari)
              </button>
              <button
                type="button"
                onClick={() => setActiveDayPreset('6hari')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors min-h-[38px] ${
                  settings.activeDays.length === 6
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Senin–Sabtu (6 Hari)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jumlah JP / Hari
              </label>
              <input
                type="number"
                min={4}
                max={12}
                value={settings.jpPerDay}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    jpPerDay: Math.max(4, Math.min(12, Number(e.target.value) || 8)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Durasi / JP (Menit)
              </label>
              <input
                type="number"
                min={25}
                max={60}
                value={settings.jpDurationMinutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    jpDurationMinutes: Math.max(25, Math.min(60, Number(e.target.value) || 45)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jam Mulai (JP 1)
              </label>
              <input
                type="time"
                value={settings.startTime}
                onChange={(e) => setSettings({ ...settings, startTime: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[42px]"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={settings.preferConsecutiveBlocks}
              onChange={(e) =>
                setSettings({ ...settings, preferConsecutiveBlocks: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 leading-relaxed">
              <strong>Utamakan blok 2 JP berurutan</strong> saat menyusun jadwal otomatis (mapel dengan alokasi &ge; 2 JP diprioritaskan berdampingan tanpa melewati jam istirahat).
            </span>
          </label>

          {/* Breaks */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="text-xs font-bold text-slate-800">Jadwal Istirahat</div>
            <div className="space-y-2">
              {settings.breaks.map((brk) => (
                <div
                  key={brk.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{brk.label}</span>
                    <span className="text-slate-500 font-mono tabular-nums">
                      {' '}· Setelah JP {brk.afterJP} · {brk.durationMinutes} menit
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeBreak(brk.id)}
                    aria-label="Hapus istirahat"
                    className="p-1.5 text-slate-400 hover:text-rose-700 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newBreakLabel}
                onChange={(e) => setNewBreakLabel(e.target.value)}
                placeholder="Label istirahat"
                className="flex-1 min-w-[140px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs min-h-[38px]"
              />
              <label className="text-xs text-slate-600 flex items-center gap-1">
                Setelah JP
                <input
                  type="number"
                  min={1}
                  max={settings.jpPerDay}
                  value={newBreakAfter}
                  onChange={(e) => setNewBreakAfter(Number(e.target.value))}
                  className="w-14 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono tabular-nums min-h-[38px]"
                />
              </label>
              <label className="text-xs text-slate-600 flex items-center gap-1">
                Durasi
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={newBreakDur}
                  onChange={(e) => setNewBreakDur(Number(e.target.value))}
                  className="w-14 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono tabular-nums min-h-[38px]"
                />
                mnt
              </label>
              <button
                type="button"
                onClick={addBreak}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          </div>

          {/* Locked Slots (Upacara / Literasi / dll) */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="text-xs font-bold text-slate-800">
              Slot Terkunci (Upacara / Literasi / Pembiasaan)
            </div>
            <div className="space-y-2">
              {settings.lockedSlots.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada slot terkunci.</p>
              ) : (
                settings.lockedSlots.map((lck) => (
                  <div
                    key={lck.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="font-semibold text-slate-900">{lck.label}</span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        · {lck.day} JP {lck.jp}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLockedSlot(lck.id)}
                      aria-label="Hapus slot terkunci"
                      className="p-1.5 text-slate-400 hover:text-rose-700 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={newLockDay}
                onChange={(e) => setNewLockDay(e.target.value as DayName)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs min-h-[38px]"
              >
                {settings.activeDays.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <label className="text-xs text-slate-600 flex items-center gap-1">
                JP
                <input
                  type="number"
                  min={1}
                  max={settings.jpPerDay}
                  value={newLockJP}
                  onChange={(e) => setNewLockJP(Number(e.target.value))}
                  className="w-14 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono tabular-nums min-h-[38px]"
                />
              </label>
              <input
                type="text"
                value={newLockLabel}
                onChange={(e) => setNewLockLabel(e.target.value)}
                placeholder="Nama kegiatan"
                className="flex-1 min-w-[140px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs min-h-[38px]"
              />
              <button
                type="button"
                onClick={addLockedSlot}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Kunci
              </button>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 min-h-[42px]"
            >
              Simpan Pengaturan Waktu
            </button>
          </div>
        </div>
      </form>

      {/* 3. Backup Data Lokal (JSON) & Reset */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900 font-display">
            Cadangan & Pemulihan Data Lokal (JSON)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Seluruh data tersimpan otomatis di perangkat ini tanpa server. Gunakan backup JSON untuk memindahkan data antar perangkat.
          </p>
        </div>

        <div className="p-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onExportJSON}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 min-h-[44px]"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor Backup (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 min-h-[44px]"
          >
            <Upload className="w-4 h-4" />
            <span>Impor Backup (JSON)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 min-h-[44px] sm:ml-auto"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Data Contoh</span>
          </button>
        </div>
      </div>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset ke Data Contoh Awal?"
        subtitle="Seluruh perubahan Anda akan diganti dengan contoh awal (SMA Negeri 1 Nusantara, 5 guru, 3 kelas)."
        maxWidthClass="sm:max-w-sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setConfirmReset(false)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 min-h-[42px]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onResetSeed();
              setConfirmReset(false);
            }}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 min-h-[42px]"
          >
            Ya, Reset Data
          </button>
        </div>
      </Modal>
    </div>
  );
};
