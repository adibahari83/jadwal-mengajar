import * as XLSX from 'xlsx';
import { AppData } from '../types';
import { computeUnscheduledReport } from './scheduler';
import { buildPeriodTimeline, isSlotLocked } from './time';

function safeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 60);
}

export function exportToExcel(data: AppData) {
  const wb = XLSX.utils.book_new();
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t]));
  const timeline = buildPeriodTimeline(data.settings);

  // Sheet 1: Master Jadwal Sekolah
  const masterRows: (string | number)[][] = [
    [`JADWAL PELAJARAN - ${data.school.namaSekolah.toUpperCase()}`],
    [`Tahun Pelajaran ${data.school.tahunPelajaran} · Semester ${data.school.semester} · NPSN: ${data.school.npsn}`],
    [],
    ['Hari', 'JP', 'Waktu', ...data.classes.map((c) => `${c.nama} (${c.ruangKelas})`)],
  ];

  for (const day of data.settings.activeDays) {
    for (const row of timeline) {
      if (row.type === 'break') {
        masterRows.push([day, 'IST', `${row.startTime}-${row.endTime}`, ...data.classes.map(() => row.label)]);
        continue;
      }
      const jp = row.jp!;
      const locked = isSlotLocked(data.settings, day, jp);
      const cells = data.classes.map((cls) => {
        if (locked) return `[TERKUNCI] ${locked.label}`;
        const entry = data.schedule.find((s) => s.day === day && s.jp === jp && s.classId === cls.id);
        if (!entry) return '-';
        const t = teacherMap.get(entry.teacherId);
        return `${entry.subject} (${t?.kode || '?'})${entry.isSpecialRoom ? ` [${entry.room}]` : ''}`;
      });
      masterRows.push([day, jp, `${row.startTime}-${row.endTime}`, ...cells]);
    }
  }

  const wsMaster = XLSX.utils.aoa_to_sheet(masterRows);
  wsMaster['!cols'] = [{ wch: 10 }, { wch: 6 }, { wch: 14 }, ...data.classes.map(() => ({ wch: 28 }))];
  XLSX.utils.book_append_sheet(wb, wsMaster, 'Master Jadwal');

  // Sheet 2: Rekap Beban Mengajar Guru
  const rekapRows: (string | number)[][] = [
    ['Kode', 'Nama Guru', 'NIP', 'Mata Pelajaran', 'Target JP', 'Terjadwal JP', 'Sisa JP', 'Batas Maks JP', 'Status'],
  ];

  for (const t of data.teachers) {
    const targetJP = data.allocations.filter((a) => a.teacherId === t.id).reduce((s, a) => s + a.jpPerWeek, 0);
    const scheduledJP = data.schedule.filter((s) => s.teacherId === t.id).length;
    const sisa = Math.max(0, targetJP - scheduledJP);
    const status = scheduledJP > t.maxJP ? 'Melebihi Batas' : sisa === 0 && targetJP > 0 ? 'Terpenuhi' : targetJP === 0 ? 'Tanpa Beban' : 'Belum Lengkap';
    rekapRows.push([t.kode, t.nama, t.nip || '-', t.mapel.join(', '), targetJP, scheduledJP, sisa, t.maxJP, status]);
  }
  const wsRekap = XLSX.utils.aoa_to_sheet(rekapRows);
  wsRekap['!cols'] = [
    { wch: 8 },
    { wch: 28 },
    { wch: 22 },
    { wch: 22 },
    { wch: 11 },
    { wch: 13 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRekap, 'Rekap Guru');

  // Sheet 3: Laporan Kendala & Sisa JP
  const unscheduled = computeUnscheduledReport(data);
  const kendalaRows: (string | number)[][] = [
    ['Kelas', 'Mata Pelajaran', 'Guru', 'Ruang Khusus', 'Target JP', 'Terjadwal', 'Sisa JP', 'Alasan Kendala', 'Keterangan'],
  ];
  if (unscheduled.length === 0) {
    kendalaRows.push(['-', 'Semua alokasi JP telah terpenuhi tanpa bentrok', '-', '-', '-', '-', 0, 'Bebas Kendala', '-']);
  } else {
    for (const u of unscheduled) {
      kendalaRows.push([u.className, u.subject, `${u.teacherName} (${u.teacherCode})`, u.specialRoom || '-', u.targetJP, u.scheduledJP, u.remainingJP, u.reason, u.details]);
    }
  }
  const wsKendala = XLSX.utils.aoa_to_sheet(kendalaRows);
  wsKendala['!cols'] = [
    { wch: 12 },
    { wch: 20 },
    { wch: 26 },
    { wch: 16 },
    { wch: 10 },
    { wch: 10 },
    { wch: 9 },
    { wch: 30 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsKendala, 'Laporan Kendala');

  const filename = `Jadwal_${safeFilename(data.school.namaSekolah)}_${safeFilename(data.school.tahunPelajaran)}_${data.school.semester}.xlsx`;
  XLSX.writeFile(wb, filename);
}

export function exportToCSV(data: AppData) {
  const teacherMap = new Map(data.teachers.map((t) => [t.id, t]));
  const timeline = buildPeriodTimeline(data.settings);

  const escapeCsv = (val: string | number) => {
    const str = String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [];
  lines.push(['Hari', 'JP', 'Waktu', ...data.classes.map((c) => c.nama)].map(escapeCsv).join(','));

  for (const day of data.settings.activeDays) {
    for (const row of timeline) {
      if (row.type === 'break') {
        lines.push([day, 'IST', `${row.startTime}-${row.endTime}`, ...data.classes.map(() => row.label)].map(escapeCsv).join(','));
        continue;
      }
      const jp = row.jp!;
      const locked = isSlotLocked(data.settings, day, jp);
      const cells = data.classes.map((cls) => {
        if (locked) return `[TERKUNCI] ${locked.label}`;
        const entry = data.schedule.find((s) => s.day === day && s.jp === jp && s.classId === cls.id);
        if (!entry) return '';
        const t = teacherMap.get(entry.teacherId);
        return `${entry.subject} (${t?.kode || '?'})${entry.isSpecialRoom ? ` [${entry.room}]` : ''}`;
      });
      lines.push([day, jp, `${row.startTime}-${row.endTime}`, ...cells].map(escapeCsv).join(','));
    }
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Jadwal_${safeFilename(data.school.namaSekolah)}_${data.school.semester}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportBackupJSON(data: AppData) {
  const payload = JSON.stringify(
    {
      ...data,
      exportedAt: new Date().toISOString(),
      app: 'Jadwal Mengajar Anti Bentrok',
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Backup_Jadwal_${safeFilename(data.school.namaSekolah)}_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBackupJSON(rawText: string): AppData {
  const parsed = JSON.parse(rawText);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !parsed.school ||
    !parsed.settings ||
    !Array.isArray(parsed.teachers) ||
    !Array.isArray(parsed.classes) ||
    !Array.isArray(parsed.allocations) ||
    !Array.isArray(parsed.schedule)
  ) {
    throw new Error('Struktur berkas cadangan JSON tidak sesuai format aplikasi Jadwal Mengajar Anti Bentrok.');
  }
  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    school: parsed.school,
    settings: parsed.settings,
    teachers: parsed.teachers,
    classes: parsed.classes,
    specialRooms: Array.isArray(parsed.specialRooms) ? parsed.specialRooms : [],
    allocations: parsed.allocations,
    schedule: parsed.schedule,
    lastGeneration: parsed.lastGeneration || null,
  };
}
