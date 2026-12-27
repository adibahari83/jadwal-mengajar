import { AppData } from '../types';

export const SUBJECT_COLOR_PALETTE = [
  { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-900', sub: 'text-blue-700', hex: '#EFF6FF' },
  { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-900', sub: 'text-emerald-700', hex: '#ECFDF5' },
  { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-900', sub: 'text-amber-700', hex: '#FFFBEB' },
  { bg: 'bg-cyan-50', border: 'border-cyan-200', text: 'text-cyan-900', sub: 'text-cyan-700', hex: '#ECFEFF' },
  { bg: 'bg-slate-100', border: 'border-slate-300', text: 'text-slate-900', sub: 'text-slate-700', hex: '#F1F5F9' },
  { bg: 'bg-teal-50', border: 'border-teal-200', text: 'text-teal-900', sub: 'text-teal-700', hex: '#F0FDFA' },
  { bg: 'bg-sky-50', border: 'border-sky-200', text: 'text-sky-900', sub: 'text-sky-700', hex: '#F0F9FF' },
  { bg: 'bg-rose-50', border: 'border-rose-200', text: 'text-rose-900', sub: 'text-rose-700', hex: '#FFF1F2' },
];

export function getSubjectColor(subject: string) {
  let hash = 0;
  for (let i = 0; i < subject.length; i++) {
    hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_COLOR_PALETTE[hash % SUBJECT_COLOR_PALETTE.length];
}

export const INITIAL_SEED_DATA: AppData = {
  version: 1,
  school: {
    namaSekolah: 'SMA Negeri 1 Nusantara',
    npsn: '20512345',
    alamat: 'Jl. Pendidikan No. 45, Klojen',
    kota: 'Kota Malang',
    namaKepalaSekolah: 'Dr. H. Budi Santoso, M.Pd.',
    nipKepalaSekolah: '196805141994031006',
    namaWakaKurikulum: 'Siti Rahmawati, S.Pd., M.Si.',
    nipWakaKurikulum: '197909222005012012',
    tahunPelajaran: '2025/2026',
    semester: 'Ganjil',
  },
  settings: {
    activeDays: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'],
    jpPerDay: 8,
    jpDurationMinutes: 45,
    startTime: '07:00',
    breaks: [
      { id: 'brk-1', afterJP: 3, label: 'Istirahat 1', durationMinutes: 15 },
      { id: 'brk-2', afterJP: 6, label: 'Istirahat 2 / Ishoma', durationMinutes: 30 },
    ],
    lockedSlots: [
      { id: 'lck-1', day: 'Senin', jp: 1, label: 'Upacara Bendera' },
      { id: 'lck-2', day: 'Jumat', jp: 1, label: 'Senam / Literasi Pagi' },
    ],
    preferConsecutiveBlocks: true,
  },
  specialRooms: ['Lab Komputer', 'Lab IPA'],
  teachers: [
    {
      id: 't-1',
      nama: 'Drs. Ahmad Fauzi',
      nip: '197504122003121004',
      kode: 'AFZ',
      mapel: ['Matematika'],
      maxJP: 24,
      unavailableDays: [],
      unavailableSlots: ['Jumat|7', 'Jumat|8'],
    },
    {
      id: 't-2',
      nama: 'Sri Wahyuni, S.Pd.',
      nip: '198208212008012011',
      kode: 'SWY',
      mapel: ['Bahasa Indonesia'],
      maxJP: 24,
      unavailableDays: [],
      unavailableSlots: ['Rabu|1', 'Rabu|2'],
    },
    {
      id: 't-3',
      nama: 'Rizky Pratama, S.Kom.',
      nip: '199001152019031008',
      kode: 'RZP',
      mapel: ['Informatika'],
      maxJP: 24,
      unavailableDays: [],
      unavailableSlots: ['Selasa|7', 'Selasa|8'],
    },
    {
      id: 't-4',
      nama: 'Dewi Lestari, M.Pd.',
      nip: '198611032010012015',
      kode: 'DWL',
      mapel: ['IPA / Fisika'],
      maxJP: 24,
      unavailableDays: [],
      unavailableSlots: ['Kamis|7', 'Kamis|8'],
    },
    {
      id: 't-5',
      nama: 'Hendra Wijaya, S.Pd.',
      nip: '198805292014021006',
      kode: 'HDW',
      mapel: ['Bahasa Inggris'],
      maxJP: 24,
      unavailableDays: [],
      unavailableSlots: ['Senin|8'],
    },
  ],
  classes: [
    { id: 'c-1', nama: 'X-IPA-1', tingkat: 'X', ruangKelas: 'R.101' },
    { id: 'c-2', nama: 'X-IPA-2', tingkat: 'X', ruangKelas: 'R.102' },
    { id: 'c-3', nama: 'X-IPA-3', tingkat: 'X', ruangKelas: 'R.103' },
  ],
  allocations: [
    // X-IPA-1 (22 JP)
    { id: 'a-1', teacherId: 't-1', subject: 'Matematika', classId: 'c-1', jpPerWeek: 5, specialRoom: '' },
    { id: 'a-2', teacherId: 't-2', subject: 'Bahasa Indonesia', classId: 'c-1', jpPerWeek: 4, specialRoom: '' },
    { id: 'a-3', teacherId: 't-3', subject: 'Informatika', classId: 'c-1', jpPerWeek: 4, specialRoom: 'Lab Komputer' },
    { id: 'a-4', teacherId: 't-4', subject: 'IPA / Fisika', classId: 'c-1', jpPerWeek: 5, specialRoom: 'Lab IPA' },
    { id: 'a-5', teacherId: 't-5', subject: 'Bahasa Inggris', classId: 'c-1', jpPerWeek: 4, specialRoom: '' },

    // X-IPA-2 (22 JP)
    { id: 'a-6', teacherId: 't-1', subject: 'Matematika', classId: 'c-2', jpPerWeek: 5, specialRoom: '' },
    { id: 'a-7', teacherId: 't-2', subject: 'Bahasa Indonesia', classId: 'c-2', jpPerWeek: 4, specialRoom: '' },
    { id: 'a-8', teacherId: 't-3', subject: 'Informatika', classId: 'c-2', jpPerWeek: 4, specialRoom: 'Lab Komputer' },
    { id: 'a-9', teacherId: 't-4', subject: 'IPA / Fisika', classId: 'c-2', jpPerWeek: 5, specialRoom: 'Lab IPA' },
    { id: 'a-10', teacherId: 't-5', subject: 'Bahasa Inggris', classId: 'c-2', jpPerWeek: 4, specialRoom: '' },

    // X-IPA-3 (22 JP)
    { id: 'a-11', teacherId: 't-1', subject: 'Matematika', classId: 'c-3', jpPerWeek: 5, specialRoom: '' },
    { id: 'a-12', teacherId: 't-2', subject: 'Bahasa Indonesia', classId: 'c-3', jpPerWeek: 4, specialRoom: '' },
    { id: 'a-13', teacherId: 't-3', subject: 'Informatika', classId: 'c-3', jpPerWeek: 4, specialRoom: 'Lab Komputer' },
    { id: 'a-14', teacherId: 't-4', subject: 'IPA / Fisika', classId: 'c-3', jpPerWeek: 5, specialRoom: 'Lab IPA' },
    { id: 'a-15', teacherId: 't-5', subject: 'Bahasa Inggris', classId: 'c-3', jpPerWeek: 4, specialRoom: '' },
  ],
  schedule: [],
  lastGeneration: null,
};
