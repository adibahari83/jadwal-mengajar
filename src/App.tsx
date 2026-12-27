import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Menu,
  School,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  Allocation,
  AppData,
  DayName,
  ScheduleEntry,
  ScheduleSettings,
  SchoolClass,
  SchoolIdentity,
  Teacher,
} from './types';
import { INITIAL_SEED_DATA } from './data/seed';
import {
  auditSchedule,
  computeUnscheduledReport,
  generateSchedule,
} from './utils/scheduler';
import {
  exportBackupJSON,
  exportToCSV,
  exportToExcel,
  parseBackupJSON,
} from './utils/export';
import { ScheduleView } from './components/ScheduleView';
import { TeachersView } from './components/TeachersView';
import { ClassesView } from './components/ClassesView';
import { AllocationsView } from './components/AllocationsView';
import { ConstraintsView } from './components/ConstraintsView';
import { SettingsView } from './components/SettingsView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';

const STORAGE_KEY = 'jadwal_mengajar_anti_bentrok_v1';

function loadInitialData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_SEED_DATA;
    const parsed = parseBackupJSON(raw);
    return parsed;
  } catch {
    return INITIAL_SEED_DATA;
  }
}

interface NavItem {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'jadwal', label: 'Matriks Jadwal', shortLabel: 'Jadwal', icon: Calendar },
  { id: 'guru', label: 'Data Guru', shortLabel: 'Guru', icon: Users },
  { id: 'kelas', label: 'Kelas & Ruang', shortLabel: 'Kelas', icon: School },
  { id: 'plotting', label: 'Beban Mengajar', shortLabel: 'Plotting', icon: BookOpen },
  { id: 'kendala', label: 'Kendala & Rekap', shortLabel: 'Kendala', icon: AlertCircle },
  { id: 'pengaturan', label: 'Identitas & Pengaturan', shortLabel: 'Atur', icon: Settings },
];

export default function App() {
  const [data, setData] = useState<AppData>(loadInitialData);
  const [activeTab, setActiveTab] = useState<ActiveTab>('jadwal');
  const [isGenerating, setIsGenerating] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'warning' | 'error' } | null>(null);

  // Auto-persist every state change into localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Storage quota full fallback
    }
  }, [data]);

  const showToast = (text: string, tone: 'success' | 'warning' | 'error' = 'success') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  const conflicts = useMemo(() => auditSchedule(data), [data]);
  const unscheduled = useMemo(() => computeUnscheduledReport(data), [data]);
  const issueCount = conflicts.length + unscheduled.length;

  const handleGenerate = () => {
    if (data.teachers.length === 0 || data.classes.length === 0 || data.allocations.length === 0) {
      showToast('Lengkapi data guru, kelas, dan plotting terlebih dahulu.', 'warning');
      return;
    }

    setIsGenerating(true);
    window.setTimeout(() => {
      try {
        const result = generateSchedule(data);
        setData((prev) => ({
          ...prev,
          schedule: result.schedule,
          lastGeneration: {
            unscheduled: result.unscheduled,
            totalTargetJP: result.totalTargetJP,
            totalScheduledJP: result.totalScheduledJP,
            durationMs: result.durationMs,
            generatedAt: result.generatedAt,
            attemptsUsed: result.attemptsUsed,
          },
        }));

        if (result.unscheduled.length === 0) {
          showToast(
            `Berhasil menyusun ${result.totalScheduledJP}/${result.totalTargetJP} JP bebas bentrok (${result.durationMs} ms).`,
            'success'
          );
        } else {
          const sisa = result.unscheduled.reduce((s, u) => s + u.remainingJP, 0);
          showToast(
            `${result.totalScheduledJP}/${result.totalTargetJP} JP terjadwal. ${sisa} JP belum masuk — cek tab Kendala.`,
            'warning'
          );
        }
      } finally {
        setIsGenerating(false);
      }
    }, 40);
  };

  const handleClearSchedule = () => {
    setData((prev) => ({ ...prev, schedule: [], lastGeneration: null }));
    showToast('Jadwal berhasil dikosongkan.', 'success');
  };

  const handleMoveOrSwap = (
    sourceId: string,
    targetDay: DayName,
    targetJP: number,
    _targetClassId: string,
    targetEntryId?: string | null
  ) => {
    setData((prev) => {
      const source = prev.schedule.find((e) => e.id === sourceId);
      if (!source) return prev;
      const target = targetEntryId ? prev.schedule.find((e) => e.id === targetEntryId) : undefined;

      const updated = prev.schedule.map((entry) => {
        if (entry.id === source.id) {
          return { ...entry, day: targetDay, jp: targetJP };
        }
        if (target && entry.id === target.id) {
          return { ...entry, day: source.day, jp: source.jp };
        }
        return entry;
      });
      return { ...prev, schedule: updated };
    });

    showToast(
      targetEntryId ? 'Jadwal berhasil ditukar tanpa bentrok.' : 'Jadwal berhasil dipindahkan tanpa bentrok.',
      'success'
    );
  };

  const handleAddManualEntry = (entry: Omit<ScheduleEntry, 'id'>) => {
    setData((prev) => ({
      ...prev,
      schedule: [
        ...prev.schedule,
        { ...entry, id: `sch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` },
      ],
    }));
    showToast(`${entry.subject} berhasil ditempatkan pada ${entry.day} JP ${entry.jp}.`, 'success');
  };

  const handleDeleteEntry = (entryId: string) => {
    setData((prev) => ({
      ...prev,
      schedule: prev.schedule.filter((e) => e.id !== entryId),
    }));
    showToast('Slot jadwal dihapus.', 'success');
  };

  // CRUD Teachers
  const handleSaveTeacher = (teacher: Teacher) => {
    setData((prev) => {
      const exists = prev.teachers.some((t) => t.id === teacher.id);
      const teachers = exists
        ? prev.teachers.map((t) => (t.id === teacher.id ? teacher : t))
        : [...prev.teachers, teacher];
      return { ...prev, teachers };
    });
    showToast(`Data guru ${teacher.nama} disimpan.`, 'success');
  };

  const handleDeleteTeacher = (teacherId: string) => {
    setData((prev) => ({
      ...prev,
      teachers: prev.teachers.filter((t) => t.id !== teacherId),
      allocations: prev.allocations.filter((a) => a.teacherId !== teacherId),
      schedule: prev.schedule.filter((s) => s.teacherId !== teacherId),
    }));
    showToast('Data guru dihapus.', 'success');
  };

  // CRUD Classes & Special Rooms
  const handleSaveClass = (cls: SchoolClass) => {
    setData((prev) => {
      const exists = prev.classes.some((c) => c.id === cls.id);
      const classes = exists
        ? prev.classes.map((c) => (c.id === cls.id ? cls : c))
        : [...prev.classes, cls];
      // Keep non-special room labels synced in schedule
      const schedule = prev.schedule.map((s) =>
        s.classId === cls.id && !s.isSpecialRoom ? { ...s, room: cls.ruangKelas } : s
      );
      return { ...prev, classes, schedule };
    });
    showToast(`Data kelas ${cls.nama} disimpan.`, 'success');
  };

  const handleDeleteClass = (classId: string) => {
    setData((prev) => ({
      ...prev,
      classes: prev.classes.filter((c) => c.id !== classId),
      allocations: prev.allocations.filter((a) => a.classId !== classId),
      schedule: prev.schedule.filter((s) => s.classId !== classId),
    }));
    showToast('Data kelas dihapus.', 'success');
  };

  const handleAddSpecialRoom = (roomName: string) => {
    setData((prev) => ({ ...prev, specialRooms: [...prev.specialRooms, roomName] }));
    showToast(`Ruang khusus "${roomName}" ditambahkan.`, 'success');
  };

  const handleRemoveSpecialRoom = (roomName: string) => {
    setData((prev) => ({
      ...prev,
      specialRooms: prev.specialRooms.filter((r) => r !== roomName),
      allocations: prev.allocations.map((a) =>
        a.specialRoom.toLowerCase() === roomName.toLowerCase() ? { ...a, specialRoom: '' } : a
      ),
    }));
    showToast(`Ruang khusus "${roomName}" dihapus.`, 'success');
  };

  // CRUD Allocations
  const handleSaveAllocation = (alloc: Allocation) => {
    setData((prev) => {
      const exists = prev.allocations.some((a) => a.id === alloc.id);
      const allocations = exists
        ? prev.allocations.map((a) => (a.id === alloc.id ? alloc : a))
        : [...prev.allocations, alloc];
      const cls = prev.classes.find((c) => c.id === alloc.classId);
      const isSpecialRoom = Boolean(alloc.specialRoom.trim());
      const room = isSpecialRoom ? alloc.specialRoom.trim() : cls?.ruangKelas || '-';
      // Sync existing schedule rows for this allocation and trim excess if JP reduced
      let kept = 0;
      const schedule = prev.schedule
        .filter((s) => {
          if (s.allocationId !== alloc.id) return true;
          kept++;
          return kept <= alloc.jpPerWeek;
        })
        .map((s) =>
          s.allocationId === alloc.id
            ? {
                ...s,
                teacherId: alloc.teacherId,
                classId: alloc.classId,
                subject: alloc.subject,
                room,
                isSpecialRoom,
              }
            : s
        );
      return { ...prev, allocations, schedule };
    });
    showToast('Alokasi beban mengajar disimpan.', 'success');
  };

  const handleDeleteAllocation = (allocationId: string) => {
    setData((prev) => ({
      ...prev,
      allocations: prev.allocations.filter((a) => a.id !== allocationId),
      schedule: prev.schedule.filter((s) => s.allocationId !== allocationId),
    }));
    showToast('Alokasi beban mengajar dihapus.', 'success');
  };

  // School & Settings
  const handleUpdateSchool = (school: SchoolIdentity) => {
    setData((prev) => ({ ...prev, school }));
  };

  const handleUpdateSettings = (settings: ScheduleSettings) => {
    setData((prev) => ({ ...prev, settings }));
  };

  const handleImportJSON = (fileText: string) => {
    try {
      const imported = parseBackupJSON(fileText);
      setData(imported);
      showToast('Cadangan JSON berhasil dipulihkan.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membaca berkas JSON.', 'error');
    }
  };

  const handleResetSeed = () => {
    setData(INITIAL_SEED_DATA);
    showToast('Data dikembalikan ke contoh awal.', 'success');
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30 no-print">
        <div className="px-5 py-5 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <img
              src="./icon.svg"
              alt="Logo Jadwal Mengajar Anti Bentrok"
              className="w-8 h-8 rounded-lg shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold font-display tracking-tight text-slate-900 leading-tight truncate">
                Jadwal Anti Bentrok
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                {data.school.namaSekolah}
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[42px] ${
                  active
                    ? 'bg-blue-50 text-blue-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'kendala' && issueCount > 0 && (
                  <span className="text-xs font-mono tabular-nums font-bold text-rose-700 shrink-0">
                    {issueCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <PWAInstallButton variant="sidebar" />
          <div className="text-[11px] text-slate-500 leading-relaxed">
            Tahun Pelajaran {data.school.tahunPelajaran} · {data.school.semester}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Compact Sticky Top Header (<=56px on mobile) */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./icon.svg"
              alt="Logo"
              className="w-7 h-7 rounded-md shrink-0 lg:hidden"
            />
            <h1 className="text-sm sm:text-base font-bold font-display text-slate-900 truncate">
              {activeNav.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block lg:hidden">
              <PWAInstallButton variant="compact" />
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Buka menu lainnya"
              className="lg:hidden inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 min-w-[40px] min-h-[40px]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden lg:block text-xs text-slate-500 whitespace-nowrap">
              {data.school.namaSekolah} · {data.school.tahunPelajaran} ({data.school.semester})
            </div>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 px-4 py-5 lg:px-6 lg:py-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'jadwal' && (
            <ScheduleView
              data={data}
              conflicts={conflicts}
              unscheduled={unscheduled}
              onGenerate={handleGenerate}
              onClearSchedule={handleClearSchedule}
              onMoveOrSwap={handleMoveOrSwap}
              onAddManualEntry={handleAddManualEntry}
              onDeleteEntry={handleDeleteEntry}
              onExportExcel={() => {
                exportToExcel(data);
                showToast('Berkas Excel (.xlsx) berhasil diunduh.', 'success');
              }}
              onExportCSV={() => {
                exportToCSV(data);
                showToast('Berkas CSV berhasil diunduh.', 'success');
              }}
              onJumpToConstraints={() => setActiveTab('kendala')}
              isGenerating={isGenerating}
            />
          )}

          {activeTab === 'guru' && (
            <TeachersView
              data={data}
              onSaveTeacher={handleSaveTeacher}
              onDeleteTeacher={handleDeleteTeacher}
            />
          )}

          {activeTab === 'kelas' && (
            <ClassesView
              data={data}
              onSaveClass={handleSaveClass}
              onDeleteClass={handleDeleteClass}
              onAddSpecialRoom={handleAddSpecialRoom}
              onRemoveSpecialRoom={handleRemoveSpecialRoom}
            />
          )}

          {activeTab === 'plotting' && (
            <AllocationsView
              data={data}
              onSaveAllocation={handleSaveAllocation}
              onDeleteAllocation={handleDeleteAllocation}
            />
          )}

          {activeTab === 'kendala' && (
            <ConstraintsView
              data={data}
              conflicts={conflicts}
              unscheduled={unscheduled}
              onGenerate={handleGenerate}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'pengaturan' && (
            <SettingsView
              data={data}
              onUpdateSchool={handleUpdateSchool}
              onUpdateSettings={handleUpdateSettings}
              onExportJSON={() => {
                exportBackupJSON(data);
                showToast('Backup JSON berhasil diunduh.', 'success');
              }}
              onImportJSON={handleImportJSON}
              onResetSeed={handleResetSeed}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (5 thumb-friendly targets, h-16) */}
      <nav
        aria-label="Navigasi bawah"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center no-print"
      >
        {NAV_ITEMS.filter((i) => i.id !== 'pengaturan').map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] relative transition-colors ${
                active ? 'text-blue-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] mt-0.5 leading-none">{item.shortLabel}</span>
              {item.id === 'kendala' && issueCount > 0 && (
                <span className="absolute top-2 right-3 text-[9px] font-mono font-bold text-rose-700">
                  {issueCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Drawer (Settings & Install) */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs no-print"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
        >
          <div className="w-72 max-w-[85vw] bg-white h-full flex flex-col border-l border-slate-200 shadow-xl">
            <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold font-display text-slate-900">
                Menu Aplikasi
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Tutup menu"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 min-w-[38px] min-h-[38px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileDrawerOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] ${
                      active
                        ? 'bg-blue-50 text-blue-800 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'kendala' && issueCount > 0 && (
                      <span className="text-xs font-mono font-bold text-rose-700">
                        {issueCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="p-4 border-t border-slate-200 space-y-2.5">
              <PWAInstallButton variant="sidebar" />
              <div className="text-[11px] text-slate-500">
                {data.school.namaSekolah} · TP {data.school.tahunPelajaran}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto z-50 rounded-lg px-4 py-3 text-xs sm:text-sm font-medium shadow-lg border no-print ${
            toast.tone === 'success'
              ? 'bg-slate-900 text-white border-slate-800'
              : toast.tone === 'warning'
                ? 'bg-amber-600 text-white border-amber-700'
                : 'bg-rose-600 text-white border-rose-700'
          }`}
        >
          {toast.text}
        </div>
      )}

      <OfflineBanner />
    </div>
  );
}
