export type ArizaStatus = 'Açık' | 'Müdahalede' | 'Müdahale Ediliyor' | 'İşlemde' | 'Duraklatıldı' | 'Parça Bekliyor' | 'Devredildi' | 'Tamamlandı' | 'Çözüldü';

export interface Intervention {
  timestamp: string;
  startedAt?: string;
  endedAt?: string;
  operator: string;
  role: 'Ana Bakımcı' | 'Ana Operatör' | 'Yardımcı' | string;
  status: string;
  action?: string;
  actionTaken?: string;
  logAction?: string;
  durationMin?: number;
  minutes?: number;
  helpers?: string[];
}

export interface Ariza {
  id: string;
  machine: string;
  jobType: string;
  costCenter?: string;
  shift?: string;
  status: ArizaStatus | string;
  description: string;
  userName?: string;
  photoUrl?: string;
  photoUploadStatus?: string;
  partsChanged?: string;
  actionTaken?: string;
  resolvedData?: any;
  createdAt?: any; // Firestore Timestamp or string or Date
  startedBy?: string;
  assignedTo?: string | null;
  startedAt?: any;
  activeStartedAt?: any;
  lastInterventionBy?: string;
  lastInterventionAt?: string;
  interventions?: Intervention[];
  pausedOperators?: string[];
  breakReason?: string;
  breakPausedAt?: any;
  helpers?: string[];
  hasExplicitHelpersField?: boolean;
  helperJoinedAt?: Record<string, any> | null;
  anaBakimci?: string;
  yardimciBakimci?: string | string[];
  arizaLog?: string;
  durum?: string;
  completedAt?: any;
  completedBy?: string;
  closedAt?: any;
  closedBy?: string;
}

export interface Operator {
  id: string;
  name: string;
  shortName?: string;
  role: 'admin' | 'teknisyen' | string;
  pin?: string;
  photo?: string;
  qrExemptUntil?: number;
}

export interface BakimOp {
  id: string;
  name: string;
  discipline: string; // 'Elektrik' | 'Mekanik' | 'Admin' | ...
  role: string; // 'operator' | 'admin' | ...
  photoUrl?: string | null;
  activeFaultId?: string | null;
  activeFaultMachine?: string | null;
  activeJobKind?: string | null;
  activeRole?: string | null; // 'primary' | 'helper' | ...
  updatedAt?: any;
}

export interface AppConfig {
  operators: Operator[];
  stoppageReasons: string[];
  faultReasons: string[];
  rootCauses?: string[];
}

export interface PlantSettings {
  machines: string[];
  operators: string[];
  shifts: string[];
  syncSettings?: {
    exportUrl?: string;
    exportTime?: string;
    lastSyncDate?: string;
  };
}

export type ScreenMode = 'tumu' | 'arizalar' | 'ekip';
export type SecondScreenLayout = 'auto' | 'horizontal' | 'vertical';
export type OperatorCardStyle = 'row' | 'grid';
export type ChatStyle = 'classic' | 'whatsapp';

export interface ChatMessage {
  id: string;
  senderName: string;
  senderDiscipline: string;
  senderUid?: string | null;
  text: string;
  machine?: string | null;
  faultId?: string | null;
  createdAt?: any;
  source?: 'mesajlar' | 'messages';
  isFieldReport?: boolean;
}
