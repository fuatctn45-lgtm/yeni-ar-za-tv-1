import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  updateDoc,
  setDoc,
  addDoc,
  serverTimestamp,
  getDocs,
  getDoc,
  Timestamp
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { Ariza, AppConfig, PlantSettings, Intervention, BakimOp, ChatMessage } from './types';

// Skill error handling format
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

// Initialize Firebase App
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Connect to default Firestore database where real collections (arizalar, settings, ayarlar) exist
export const db = getFirestore(app);

/**
 * Subscribe to all 'arizalar' documents with real-time updates and change detection
 */
/**
 * Firestore dökümanını Ariza arayüzüne eksiksiz dönüştüren yardımcı fonksiyon.
 * Ana Bakımcı, Yardımcı Bakımcı(lar) ve Arıza Logları dahil tüm alanları destekler.
 */
function mapDocToAriza(id: string, data: any): Ariza {
  const hasExplicitAssignedTo = Object.prototype.hasOwnProperty.call(data, 'assignedTo');
  const rawAssignedTo = hasExplicitAssignedTo
    ? typeof data.assignedTo === 'string'
      ? data.assignedTo.trim()
      : null
    : undefined;

  const anaBakimci =
    hasExplicitAssignedTo
      ? rawAssignedTo || ''
      : (
          data.anaBakimci ||
          data.startedBy ||
          data.mainOperator ||
          data.leadOperator ||
          ''
        ).trim();

  const hasExplicitHelpersField = Array.isArray(data.helpers);
  const rawHelpers = hasExplicitHelpersField
    ? data.helpers
    : data.yardimciBakimci ||
      data.yardimcilar ||
      data['yardımcılar'] ||
      data.yardimci ||
      [];
  const helpersList: string[] = [];
  if (Array.isArray(rawHelpers)) {
    rawHelpers.forEach((h: any) => {
      if (typeof h === 'string' && h.trim()) helpersList.push(h.trim());
    });
  } else if (typeof rawHelpers === 'string' && rawHelpers.trim()) {
    rawHelpers.split(',').forEach((s: string) => {
      if (s.trim()) helpersList.push(s.trim());
    });
  }

  // Veritabanındaki müdahaleler / interventions dizisini tüm formatlarda eşle
  const rawInterventionsList =
    Array.isArray(data['müdahaleler'])
      ? data['müdahaleler']
      : Array.isArray(data.mudahaleler)
      ? data.mudahaleler
      : Array.isArray(data.interventions)
      ? data.interventions
      : Array.isArray(data.logs)
      ? data.logs
      : Array.isArray(data.arizaLoglari)
      ? data.arizaLoglari
      : [];

  const rawInterventions: Intervention[] = rawInterventionsList.map((item: any) => ({
    timestamp: item.timestamp || item.endedAt || item.startedAt || item.zaman || item['zaman damgası'] || item.tarih || '',
    startedAt: item.startedAt || '',
    endedAt: item.endedAt || '',
    operator: item.operator || item['operatör'] || item.kullanici || '',
    role: item.role || item.rol || 'Ana Bakımcı',
    status: item.status || item.durum || '',
    action: item.action || '',
    actionTaken: item.actionTaken || item.action || item['Gerçekleştirilen eylem'] || item.yapilanIslem || item.eylem || '',
    logAction: item.logAction || item.action || item.actionTaken || item['Gerçekleştirilen eylem'] || '',
    durationMin: item.durationMin ?? item.minutes ?? item['SüreMin'] ?? item.sure ?? 0,
    minutes: item.minutes ?? item.durationMin ?? 0,
    helpers: Array.isArray(item.helpers) ? item.helpers : Array.isArray(item['yardımcılar']) ? item['yardımcılar'] : [],
  }));

  const logText =
    data.arizaLog ||
    data.actionTaken ||
    data['Gerçekleştirilen eylem'] ||
    data.yapilanIslem ||
    data.log ||
    '';

  // Veritabanındaki en güncel durum metni:
  // ÖNCELİK 1: Dökümanın kendi güncel durum/status alanı (KOLONLU MATKAP gibi dökümanlarda en yetkili anlık durum)
  // ÖNCELİK 2: Yalnızca dökümanda hiçbir durum yazmıyorsa son müdahale adımındaki durum
  const docDurum = (data.durum || data.status || '').trim();
  const lastInvStatus =
    rawInterventions.length > 0 ? (rawInterventions[rawInterventions.length - 1].status || '') : '';

  const finalDurum = (docDurum || lastInvStatus || 'Açık').trim();

  return {
    id,
    machine: data.machine || data.makine || data.makineAdi || data.machineName || 'Bilinmeyen Makine',
    jobType: data.jobType || data['işTürü'] || data.isTuru || data.is_turu || data.arizaTuru || data.type || 'Mekanik Arıza',
    costCenter: data.costCenter || data['maliyet merkezi'] || data.masrafMerkezi || '',
    shift: data.shift || data.vardiya || '',
    status: finalDurum,
    description:
      data.description ||
      data['Tanım'] ||
      data.tanim ||
      data['işAçıklaması'] ||
      data['iş açıklaması'] ||
      data.isAciklamasi ||
      data.is_aciklamasi ||
      data.aciklama ||
      data.arizaAciklamasi ||
      data.aciklamasi ||
      data.detail ||
      data.sorun ||
      data.not ||
      data.notlar ||
      data.talep ||
      '',
    userName:
      data.userName ||
      data.createdBy ||
      data.reportedBy ||
      data.openedBy ||
      data.arizaAcan ||
      data.bildiren ||
      data.kullaniciAdi ||
      data.kullanici ||
      data['operatör'] ||
      '',
    photoUrl: data.photoUrl || '',
    photoUploadStatus: data.photoUploadStatus || '',
    partsChanged: data.partsChanged || '',
    actionTaken: logText,
    resolvedData: data.resolvedData || null,
    createdAt: data.createdAt || data['oluşturulma tarihi'] || data.olusturmaTarihi,
    startedBy: anaBakimci,
    assignedTo: hasExplicitAssignedTo ? rawAssignedTo : anaBakimci,
    startedAt: data.startedAt || '',
    activeStartedAt: data.activeStartedAt || null,
    lastInterventionBy: data.lastInterventionBy || '',
    lastInterventionAt: data.lastInterventionAt || data.startedAt || '',
    interventions: rawInterventions,
    pausedOperators: Array.isArray(data.pausedOperators) ? data.pausedOperators : [],
    breakReason: (() => {
      const direct = (data.breakReason || data.pauseReason || '').trim();
      if (direct) return direct;
      if (Array.isArray(data.breakLogs) && data.breakLogs.length > 0) {
        for (let i = data.breakLogs.length - 1; i >= 0; i--) {
          const entry = data.breakLogs[i];
          if (entry && !entry.resumedAt && typeof entry.reason === 'string' && entry.reason.trim()) {
            return entry.reason.trim();
          }
        }
      }
      return '';
    })(),
    breakPausedAt: (() => {
      if (data.breakPausedAt || data.pausedAt) return data.breakPausedAt || data.pausedAt;
      if (Array.isArray(data.breakLogs) && data.breakLogs.length > 0) {
        for (let i = data.breakLogs.length - 1; i >= 0; i--) {
          const entry = data.breakLogs[i];
          if (entry && !entry.resumedAt && entry.startedAt) {
            return entry.startedAt;
          }
        }
      }
      return null;
    })(),
    helpers: helpersList,
    hasExplicitHelpersField,
    helperJoinedAt: data.helperJoinedAt && typeof data.helperJoinedAt === 'object' ? data.helperJoinedAt : null,
    anaBakimci,
    yardimciBakimci: helpersList,
    arizaLog: logText,
    durum: finalDurum,
    completedAt: data.completedAt || data.closedAt || data.resolvedAt || '',
    completedBy: data.completedBy || data.closedBy || data.resolvedBy || '',
    closedAt: data.closedAt || data.completedAt || '',
    closedBy: data.closedBy || data.completedBy || '',
  };
}

/**
 * Subscribe to all 'arizalar' documents with real-time updates, self-healing auto-reconnect
 */
export function subscribeToArizalar(
  onData: (arizalar: Ariza[], newlyAddedItems?: Ariza[]) => void,
  onError?: (err: any) => void
): () => void {
  let isInitialLoad = true;
  let isDisposed = false;
  let activeUnsub: (() => void) | null = null;
  let reconnectTimer: any = null;
  let retryDelayMs = 15000;

  function scheduleReconnect(error?: any) {
    const code = error?.code || '';
    // Kota dolumu veya yetki hatasında tekrar bağlanıp kota harcama
    if (code === 'resource-exhausted' || code === 'permission-denied') {
      return;
    }
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      connect();
    }, retryDelayMs);
    retryDelayMs = Math.min(60000, retryDelayMs * 2);
  }

  function connect() {
    if (isDisposed) return;
    try {
      const colRef = collection(db, 'arizalar');
      activeUnsub = onSnapshot(
        colRef,
        (snapshot) => {
          if (isDisposed) return;
          retryDelayMs = 15000;
          const items: Ariza[] = [];
          const newItems: Ariza[] = [];

          snapshot.forEach((docSnap) => {
            items.push(mapDocToAriza(docSnap.id, docSnap.data()));
          });

          // Detect newly arriving jobs after initial boot
          if (!isInitialLoad) {
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'added') {
                newItems.push(mapDocToAriza(change.doc.id, change.doc.data()));
              }
            });
          }

          isInitialLoad = false;
          onData(items, newItems);
        },
        (error) => {
          if (isDisposed) return;
          console.warn('[Firestore Live Listener Warning]:', error);
          handleFirestoreError(error, OperationType.GET, 'arizalar');
          if (onError) onError(error);

          if (activeUnsub) {
            try {
              activeUnsub();
            } catch (e) {}
            activeUnsub = null;
          }
          scheduleReconnect(error);
        }
      );
    } catch (err) {
      if (isDisposed) return;
      console.warn('[Firestore Connect Error]:', err);
      if (onError) onError(err);
      scheduleReconnect(err);
    }
  }

  connect();

  return () => {
    isDisposed = true;
    clearTimeout(reconnectTimer);
    if (activeUnsub) {
      try {
        activeUnsub();
      } catch (e) {}
    }
  };
}

/**
 * Direct fetch all 'arizalar' documents (for manual refresh / ping)
 */
export async function fetchAllArizalarDirect(): Promise<Ariza[]> {
  try {
    const colRef = collection(db, 'arizalar');
    const snapshot = await getDocs(colRef);
    const items: Ariza[] = [];
    snapshot.forEach((docSnap) => {
      items.push(mapDocToAriza(docSnap.id, docSnap.data()));
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'arizalar');
    throw error;
  }
}

/**
 * Subscribe to settings/config (operators, reasons)
 */
export function subscribeToConfig(onData: (config: AppConfig) => void) {
  const docRef = doc(db, 'settings', 'config');
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        onData({
          operators: Array.isArray(data.operators) ? data.operators : [],
          stoppageReasons: Array.isArray(data.stoppageReasons) ? data.stoppageReasons : [],
          faultReasons: Array.isArray(data.faultReasons) ? data.faultReasons : [],
          rootCauses: Array.isArray(data.rootCauses) ? data.rootCauses : [],
        });
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/config');
    }
  );
}

function mapDocToBakimOp(id: string, data: any): BakimOp {
  return {
    id,
    name: (data.name || data.ad || '').trim(),
    discipline: (data.discipline || data.disiplin || '').trim(),
    role: (data.role || data.rol || 'operator').trim(),
    photoUrl: data.photoUrl || null,
    activeFaultId: data.activeFaultId || null,
    activeFaultMachine: data.activeFaultMachine || null,
    activeJobKind: data.activeJobKind || null,
    activeRole: data.activeRole || null,
    updatedAt: data.updatedAt || null,
  };
}

/**
 * Subscribe to 'bakimOplari' collection in real time (Elektrik / Mekanik / Admin & aktif müdahale durumu)
 */
export function subscribeToBakimOplari(
  onData: (ops: BakimOp[]) => void,
  onError?: (err: any) => void
): () => void {
  let isDisposed = false;
  let activeUnsub: (() => void) | null = null;
  let reconnectTimer: any = null;
  let retryDelayMs = 15000;

  function scheduleReconnect(error?: any) {
    const code = error?.code || '';
    if (code === 'resource-exhausted' || code === 'permission-denied') {
      return;
    }
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      connect();
    }, retryDelayMs);
    retryDelayMs = Math.min(60000, retryDelayMs * 2);
  }

  function connect() {
    if (isDisposed) return;
    try {
      const colRef = collection(db, 'bakimOplari');
      activeUnsub = onSnapshot(
        colRef,
        (snapshot) => {
          if (isDisposed) return;
          retryDelayMs = 15000;
          const items: BakimOp[] = [];
          snapshot.forEach((docSnap) => {
            const op = mapDocToBakimOp(docSnap.id, docSnap.data());
            if (op.name) {
              items.push(op);
            }
          });
          onData(items);
        },
        (error) => {
          if (isDisposed) return;
          handleFirestoreError(error, OperationType.GET, 'bakimOplari');
          if (onError) onError(error);
          if (activeUnsub) {
            try {
              activeUnsub();
            } catch (e) {}
            activeUnsub = null;
          }
          scheduleReconnect(error);
        }
      );
    } catch (err) {
      if (isDisposed) return;
      if (onError) onError(err);
      scheduleReconnect(err);
    }
  }

  connect();

  return () => {
    isDisposed = true;
    clearTimeout(reconnectTimer);
    if (activeUnsub) {
      try {
        activeUnsub();
      } catch (e) {}
    }
  };
}

/**
 * Direct fetch all 'bakimOplari' documents (for heartbeat & manual refresh)
 */
export async function fetchBakimOplariDirect(): Promise<BakimOp[]> {
  try {
    const colRef = collection(db, 'bakimOplari');
    const snapshot = await getDocs(colRef);
    const items: BakimOp[] = [];
    snapshot.forEach((docSnap) => {
      const op = mapDocToBakimOp(docSnap.id, docSnap.data());
      if (op.name) {
        items.push(op);
      }
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'bakimOplari');
    throw error;
  }
}

function mapDocToChatMessage(id: string, data: any): ChatMessage {
  return {
    id,
    senderName: (data.senderName || data.sender || data.userName || '').trim(),
    senderDiscipline: (data.senderDiscipline || data.discipline || data.role || '').trim(),
    senderUid: data.senderUid || null,
    text: (data.text || data.message || '').trim(),
    machine: typeof data.machine === 'string' && data.machine.trim() ? data.machine.trim() : null,
    faultId: typeof data.faultId === 'string' && data.faultId.trim() ? data.faultId.trim() : null,
    createdAt: data.createdAt || data.timestamp || null,
  };
}

/**
 * Kota dostu Ekip Sohbeti (mesajlar) canlı dinleyicisi:
 * - Yalnızca en son `maxMessages` (varsayılan 25) mesajı okur (`orderBy + limit`).
 * - Periyodik sorgu/polling yoktur; yalnızca yeni mesaj gelince tek okuma harcar.
 * - Kota dolumu veya yetki hatasında tekrar bağlanıp kota tüketmez.
 */
export function subscribeToMesajlar(
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: any) => void,
  maxMessages: number = 25
): () => void {
  let isDisposed = false;
  let activeUnsub: (() => void) | null = null;
  let reconnectTimer: any = null;
  let retryDelayMs = 20000;

  function scheduleReconnect(error?: any) {
    const code = error?.code || '';
    if (code === 'resource-exhausted' || code === 'permission-denied') {
      return;
    }
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      connect();
    }, retryDelayMs);
    retryDelayMs = Math.min(60000, retryDelayMs * 2);
  }

  function connect() {
    if (isDisposed) return;
    try {
      const q = query(
        collection(db, 'mesajlar'),
        orderBy('createdAt', 'desc'),
        limit(maxMessages)
      );
      activeUnsub = onSnapshot(
        q,
        (snapshot) => {
          if (isDisposed) return;
          retryDelayMs = 20000;
          const items: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            const msg = mapDocToChatMessage(docSnap.id, docSnap.data());
            if (msg.text) {
              items.push(msg);
            }
          });
          // Kronolojik sıraya çevir (en eski üstte, en yeni altta)
          items.reverse();
          onData(items);
        },
        (error) => {
          if (isDisposed) return;
          handleFirestoreError(error, OperationType.GET, 'mesajlar');
          if (onError) onError(error);
          if (activeUnsub) {
            try {
              activeUnsub();
            } catch (e) {}
            activeUnsub = null;
          }
          scheduleReconnect(error);
        }
      );
    } catch (err) {
      if (isDisposed) return;
      if (onError) onError(err);
      scheduleReconnect(err);
    }
  }

  connect();

  return () => {
    isDisposed = true;
    clearTimeout(reconnectTimer);
    if (activeUnsub) {
      try {
        activeUnsub();
      } catch (e) {}
    }
  };
}

/**
 * Manuel yenileme için sınırlı mesaj okuması (kota dostu limitli sorgu)
 */
export async function fetchMesajlarDirect(maxMessages: number = 25): Promise<ChatMessage[]> {
  try {
    const q = query(
      collection(db, 'mesajlar'),
      orderBy('createdAt', 'desc'),
      limit(maxMessages)
    );
    const snapshot = await getDocs(q);
    const items: ChatMessage[] = [];
    snapshot.forEach((docSnap) => {
      const msg = mapDocToChatMessage(docSnap.id, docSnap.data());
      if (msg.text) {
        items.push(msg);
      }
    });
    items.reverse();
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'mesajlar');
    throw error;
  }
}

/**
 * Fetch machines & shifts from ayarlar collection
 */
export async function fetchPlantSettings(): Promise<PlantSettings> {
  const result: PlantSettings = {
    machines: [],
    operators: [],
    shifts: [],
  };

  try {
    const machinesSnap = await getDoc(doc(db, 'ayarlar', 'machines'));
    if (machinesSnap.exists() && Array.isArray(machinesSnap.data().list)) {
      result.machines = machinesSnap.data().list;
    }

    const shiftsSnap = await getDoc(doc(db, 'ayarlar', 'shifts'));
    if (shiftsSnap.exists() && Array.isArray(shiftsSnap.data().list)) {
      result.shifts = shiftsSnap.data().list;
    }

    const opsSnap = await getDoc(doc(db, 'ayarlar', 'operators'));
    if (opsSnap.exists() && Array.isArray(opsSnap.data().list)) {
      result.operators = opsSnap.data().list;
    }

    const syncSnap = await getDoc(doc(db, 'ayarlar', 'syncSettings'));
    if (syncSnap.exists()) {
      result.syncSettings = syncSnap.data() as any;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'ayarlar');
  }

  return result;
}

/**
 * Update Ariza Status & Interventions
 */
export async function updateArizaIntervention(
  arizaId: string,
  newStatus: string,
  operatorName: string,
  role: string = 'Ana Bakımcı',
  logAction: string = 'DURUM GÜNCELLENDİ',
  actionTakenText: string = '',
  partsChangedText: string = '',
  existingInterventions: Intervention[] = []
) {
  const nowIso = new Date().toISOString();
  const newIntervention: Intervention = {
    timestamp: nowIso,
    operator: operatorName,
    role,
    status: newStatus,
    logAction,
    actionTaken: actionTakenText,
    durationMin: 1,
    helpers: [],
  };

  const updatedInterventions = [...existingInterventions, newIntervention];

  const updatePayload: Record<string, any> = {
    status: newStatus,
    lastInterventionBy: operatorName,
    lastInterventionAt: nowIso,
    interventions: updatedInterventions,
  };

  if (actionTakenText) {
    updatePayload.actionTaken = actionTakenText;
  }
  if (partsChangedText) {
    updatePayload.partsChanged = partsChangedText;
  }
  if (newStatus.toLowerCase().includes('müdahale') || newStatus.toLowerCase().includes('mudahale')) {
    updatePayload.status = 'Müdahale Ediliyor';
    updatePayload.startedBy = operatorName;
    updatePayload.assignedTo = operatorName;
    updatePayload.startedAt = nowIso;
  }
  if (newStatus === 'Tamamlandı' || newStatus === 'Çözüldü') {
    updatePayload.resolvedData = {
      resolvedAt: nowIso,
      resolvedBy: operatorName,
      actionTaken: actionTakenText,
    };
  }

  try {
    const docRef = doc(db, 'arizalar', arizaId);
    await updateDoc(docRef, updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `arizalar/${arizaId}`);
    throw err;
  }
}

/**
 * Create a new Ariza record
 */
export async function createAriza(payload: {
  machine: string;
  jobType: string;
  costCenter: string;
  shift: string;
  userName: string;
  description: string;
  photoUrl?: string;
}) {
  try {
    const colRef = collection(db, 'arizalar');
    const docData = {
      ...payload,
      status: 'Açık',
      photoUploadStatus: payload.photoUrl ? 'Var' : 'Yok',
      createdAt: serverTimestamp(),
      interventions: [],
      partsChanged: '-',
      actionTaken: '',
      resolvedData: null,
      helpers: [],
      pausedOperators: [],
    };
    const res = await addDoc(colRef, docData);
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'arizalar');
    throw err;
  }
}
