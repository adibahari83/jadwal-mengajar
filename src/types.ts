export type DayName = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';

export const ALL_DAYS: DayName[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export interface SchoolIdentity {
  namaSekolah: string;
  npsn: string;
  alamat: string;
  kota: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  namaWakaKurikulum: string;
  nipWakaKurikulum: string;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
}

export interface BreakSlot {
  id: string;
  afterJP: number;
  label: string;
  durationMinutes: number;
}

export interface LockedSlot {
  id: string;
  day: DayName;
  jp: number;
  label: string; // e.g., "Upacara Bendera", "Literasi Pagi", "Pembiasaan"
}

export interface ScheduleSettings {
  activeDays: DayName[];
  jpPerDay: number;
  jpDurationMinutes: number;
  startTime: string; // "07:00"
  breaks: BreakSlot[];
  lockedSlots: LockedSlot[];
  preferConsecutiveBlocks: boolean;
}

export interface Teacher {
  id: string;
  nama: string;
  nip: string;
  kode: string;
  mapel: string[];
  maxJP: number;
  unavailableSlots: string[]; // "Day|JP" e.g. "Jumat|7"
  unavailableDays: DayName[]; // quick full-day day-off
}

export interface SchoolClass {
  id: string;
  nama: string;
  tingkat: string;
  ruangKelas: string;
}

export interface Allocation {
  id: string;
  teacherId: string;
  subject: string;
  classId: string;
  jpPerWeek: number;
  specialRoom: string; // "" means regular homeroom
}

export interface ScheduleEntry {
  id: string;
  allocationId: string;
  day: DayName;
  jp: number;
  classId: string;
  teacherId: string;
  subject: string;
  room: string;
  isSpecialRoom: boolean;
}

export interface UnscheduledItem {
  allocationId: string;
  teacherId: string;
  teacherName: string;
  teacherCode: string;
  classId: string;
  className: string;
  subject: string;
  specialRoom: string;
  targetJP: number;
  scheduledJP: number;
  remainingJP: number;
  reason: string;
  details: string;
}

export interface ConflictDetail {
  type: 'teacher' | 'class' | 'room' | 'unavailable' | 'locked' | 'maxjp';
  message: string;
  day: DayName;
  jp: number;
  entryIds: string[];
}

export interface GenerationResult {
  schedule: ScheduleEntry[];
  unscheduled: UnscheduledItem[];
  totalTargetJP: number;
  totalScheduledJP: number;
  durationMs: number;
  generatedAt: string;
  attemptsUsed: number;
}

export interface AppData {
  version: number;
  school: SchoolIdentity;
  settings: ScheduleSettings;
  teachers: Teacher[];
  classes: SchoolClass[];
  specialRooms: string[];
  allocations: Allocation[];
  schedule: ScheduleEntry[];
  lastGeneration: Omit<GenerationResult, 'schedule'> | null;
}

export type ActiveTab =
  | 'jadwal'
  | 'guru'
  | 'kelas'
  | 'plotting'
  | 'kendala'
  | 'pengaturan';
