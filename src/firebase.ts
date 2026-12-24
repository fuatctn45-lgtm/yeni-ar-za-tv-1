import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  query,
  where,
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

function mapDocToChatMessage(
  id: string,
  data: any,
  source: 'mesajlar' | 'messages' = 'mesajlar',
  fromTimestampQuery: boolean = false
): ChatMessage {
  const isFieldSource = source === 'messages';
  const rawSender = (
    data.senderName ||
    data.gonderen ||
    data.isim ||
    data.sender ||
    data.userName ||
    data.ad ||
    (isFieldSource ? 'Sahadan Bildirim' : '')
  )
    .toString()
    .trim();

  const rawText = (
    data.text ||
    data.mesaj ||
    data.metin ||
    data.message ||
    data.icerik ||
    ''
  )
    .toString()
    .trim();

  const rawDiscipline = (
    data.senderDiscipline ||
    data.disiplin ||
    data.discipline ||
    data.role ||
    data.rol ||
    (isFieldSource ? 'Saha' : '')
  )
    .toString()
    .trim();

  const senderLower = rawSender.toLocaleLowerCase('tr-TR');
  const isFieldReport =
    isFieldSource ||
    fromTimestampQuery ||
    senderLower.includes('sahadan') ||
    rawDiscipline.toLocaleLowerCase('tr-TR') === 'saha' ||
    Boolean(data.gonderen || data.mesaj || data.metin);

  return {
    id: isFieldSource ? `field-${id}` : id,
    senderName: rawSender || (isFieldReport ? 'Sahadan Bildirim' : 'Ekip'),
    senderDiscipline: rawDiscipline || (isFieldReport ? 'Saha' : ''),
    senderUid: data.senderUid || null,
    text: rawText,
    machine:
      typeof (data.machine || data.makine) === 'string' && (data.machine || data.makine).trim()
        ? (data.machine || data.makine).trim()
        : null,
    faultId: typeof data.faultId === 'string' && data.faultId.trim() ? data.faultId.trim() : null,
    createdAt: data.createdAt || data.timestamp || data.tarih || null,
    source,
    isFieldReport,
  };
}

function getChatCreatedAtMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  if (typeof val?._seconds === 'number') return val._seconds * 1000;
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

function mergeChatStreams(
  groups: ChatMessage[][],
  maxMessages: number
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const list of groups) {
    for (const item of list) {
      if (!item || !item.id || !item.text) continue;
      const existing = byId.get(item.id);
      if (!existing) {
        byId.set(item.id, item);
      } else {
        // createdAt / mesajlar kaydı varsa isFieldReport ve zaman bilgisini koruyarak birleştir
        const existingMs = getChatCreatedAtMs(existing.createdAt);
        const nextMs = getChatCreatedAtMs(item.createdAt);
        byId.set(item.id, {
          ...existing,
          ...item,
          createdAt: nextMs >= existingMs ? item.createdAt : existing.createdAt,
          isFieldReport: existing.isFieldReport || item.isFieldReport,
        });
      }
    }
  }
  const combined = Array.from(byId.values());
  combined.sort((a, b) => getChatCreatedAtMs(b.createdAt) - getChatCreatedAtMs(a.createdAt));
  return combined.slice(0, maxMessages);
}

const FIELD_MESSAGES_MAX_TIMESTAMP = Timestamp.fromDate(new Date('2100-01-01T00:00:00Z'));

/**
 * Kota dostu Ekip Sohbeti (mesajlar) + i-istek (mesajlar/timestamp) + Sahadan Bildirimler (messages) canlı dinleyicisi:
 * - Her akıştan yalnızca en son `maxMessages` (varsayılan 25) mesajı okur (`orderBy + limit`), `id` bazlı tekilleştirir.
 * - `messages` koleksiyonunda `createdAt < Timestamp(2100)` filtresiyle yalnızca gerçek saha bildirimleri (Timestamp) okunur.
 * - Periyodik sorgu/polling yoktur; yalnızca yeni mesaj gelince tek okuma harcar.
 * - Kota dolumu veya yetki hatasında tekrar bağlanıp kota tüketmez.
 */
export function subscribeToMesajlar(
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: any) => void,
  maxMessages: number = 25
): () => void {
  let isDisposed = false;
  let teamCreatedAtMessages: ChatMessage[] = [];
  let teamTimestampMessages: ChatMessage[] = [];
  let fieldCollectionMessages: ChatMessage[] = [];

  let teamUnsub: (() => void) | null = null;
  let teamTsUnsub: (() => void) | null = null;
  let fieldUnsub: (() => void) | null = null;

  let teamReconnectTimer: any = null;
  let teamTsReconnectTimer: any = null;
  let fieldReconnectTimer: any = null;

  let teamRetryDelayMs = 20000;
  let teamTsRetryDelayMs = 20000;
  let fieldRetryDelayMs = 20000;

  const emitMerged = () => {
    if (isDisposed) return;
    onData(
      mergeChatStreams(
        [teamCreatedAtMessages, teamTimestampMessages, fieldCollectionMessages],
        maxMessages
      )
    );
  };

  function connectTeamCreatedAt() {
    if (isDisposed) return;
    try {
      const q = query(
        collection(db, 'mesajlar'),
        orderBy('createdAt', 'desc'),
        limit(maxMessages)
      );
      teamUnsub = onSnapshot(
        q,
        (snapshot) => {
          if (isDisposed) return;
          teamRetryDelayMs = 20000;
          const items: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            const msg = mapDocToChatMessage(docSnap.id, docSnap.data(), 'mesajlar', false);
            if (msg.text) items.push(msg);
          });
          teamCreatedAtMessages = items;
          emitMerged();
        },
        (error) => {
          if (isDisposed) return;
          handleFirestoreError(error, OperationType.GET, 'mesajlar');
          if (onError) onError(error);
          if (teamUnsub) {
            try {
              teamUnsub();
            } catch (e) {}
            teamUnsub = null;
          }
          const code = (error as any)?.code || '';
          if (code === 'resource-exhausted' || code === 'permission-denied') return;
          clearTimeout(teamReconnectTimer);
          teamReconnectTimer = setTimeout(connectTeamCreatedAt, teamRetryDelayMs);
          teamRetryDelayMs = Math.min(60000, teamRetryDelayMs * 2);
        }
      );
    } catch (err) {
      if (isDisposed) return;
      if (onError) onError(err);
    }
  }

  function connectTeamTimestamp() {
    if (isDisposed) return;
    try {
      const q = query(
        collection(db, 'mesajlar'),
        orderBy('timestamp', 'desc'),
        limit(maxMessages)
      );
      teamTsUnsub = onSnapshot(
        q,
        (snapshot) => {
          if (isDisposed) return;
          teamTsRetryDelayMs = 20000;
          const items: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            // Yalnızca createdAt içermeyen veya timestamp ile yazılmış i-istek kayıtlarını yakala
            const msg = mapDocToChatMessage(docSnap.id, data, 'mesajlar', !data?.createdAt);
            if (msg.text) items.push(msg);
          });
          teamTimestampMessages = items;
          emitMerged();
        },
        (error) => {
          if (isDisposed) return;
          handleFirestoreError(error, OperationType.GET, 'mesajlar(timestamp)');
          if (teamTsUnsub) {
            try {
              teamTsUnsub();
            } catch (e) {}
            teamTsUnsub = null;
          }
          const code = (error as any)?.code || '';
          if (code === 'resource-exhausted' || code === 'permission-denied') return;
          clearTimeout(teamTsReconnectTimer);
          teamTsReconnectTimer = setTimeout(connectTeamTimestamp, teamTsRetryDelayMs);
          teamTsRetryDelayMs = Math.min(60000, teamTsRetryDelayMs * 2);
        }
      );
    } catch (err) {
      if (isDisposed) return;
      handleFirestoreError(err, OperationType.GET, 'mesajlar(timestamp)');
    }
  }

  function connectFieldCollection() {
    if (isDisposed) return;
    try {
      const q = query(
        collection(db, 'messages'),
        where('createdAt', '<', FIELD_MESSAGES_MAX_TIMESTAMP),
        orderBy('createdAt', 'desc'),
        limit(maxMessages)
      );
      fieldUnsub = onSnapshot(
        q,
        (snapshot) => {
          if (isDisposed) return;
          fieldRetryDelayMs = 20000;
          const items: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            const msg = mapDocToChatMessage(docSnap.id, docSnap.data(), 'messages', false);
            if (msg.text) items.push(msg);
          });
          fieldCollectionMessages = items;
          emitMerged();
        },
        (error) => {
          if (isDisposed) return;
          handleFirestoreError(error, OperationType.GET, 'messages');
          if (fieldUnsub) {
            try {
              fieldUnsub();
            } catch (e) {}
            fieldUnsub = null;
          }
          const code = (error as any)?.code || '';
          if (code === 'resource-exhausted' || code === 'permission-denied') return;
          clearTimeout(fieldReconnectTimer);
          fieldReconnectTimer = setTimeout(connectFieldCollection, fieldRetryDelayMs);
          fieldRetryDelayMs = Math.min(60000, fieldRetryDelayMs * 2);
        }
      );
    } catch (err) {
      if (isDisposed) return;
      handleFirestoreError(err, OperationType.GET, 'messages');
    }
  }

  connectTeamCreatedAt();
  connectTeamTimestamp();
  connectFieldCollection();

  return () => {
    isDisposed = true;
    clearTimeout(teamReconnectTimer);
    clearTimeout(teamTsReconnectTimer);
    clearTimeout(fieldReconnectTimer);
    if (teamUnsub) {
      try {
        teamUnsub();
      } catch (e) {}
    }
    if (teamTsUnsub) {
      try {
        teamTsUnsub();
      } catch (e) {}
    }
    if (fieldUnsub) {
      try {
        fieldUnsub();
      } catch (e) {}
    }
  };
}

/**
 * Manuel yenileme için sınırlı mesaj okuması (mesajlar + timestamp + Sahadan Bildirimler, kota dostu limitli sorgu)
 */
export async function fetchMesajlarDirect(maxMessages: number = 25): Promise<ChatMessage[]> {
  const teamQuery = query(
    collection(db, 'mesajlar'),
    orderBy('createdAt', 'desc'),
    limit(maxMessages)
  );
  const teamTsQuery = query(
    collection(db, 'mesajlar'),
    orderBy('timestamp', 'desc'),
    limit(maxMessages)
  );
  const fieldQuery = query(
    collection(db, 'messages'),
    where('createdAt', '<', FIELD_MESSAGES_MAX_TIMESTAMP),
    orderBy('createdAt', 'desc'),
    limit(maxMessages)
  );

  const [teamRes, teamTsRes, fieldRes] = await Promise.allSettled([
    getDocs(teamQuery),
    getDocs(teamTsQuery),
    getDocs(fieldQuery),
  ]);

  const teamItems: ChatMessage[] = [];
  if (teamRes.status === 'fulfilled') {
    teamRes.value.forEach((docSnap) => {
      const msg = mapDocToChatMessage(docSnap.id, docSnap.data(), 'mesajlar', false);
      if (msg.text) teamItems.push(msg);
    });
  } else {
    handleFirestoreError(teamRes.reason, OperationType.GET, 'mesajlar');
  }

  const teamTsItems: ChatMessage[] = [];
  if (teamTsRes.status === 'fulfilled') {
    teamTsRes.value.forEach((docSnap) => {
      const data = docSnap.data();
      const msg = mapDocToChatMessage(docSnap.id, data, 'mesajlar', !data?.createdAt);
      if (msg.text) teamTsItems.push(msg);
    });
  } else {
    handleFirestoreError(teamTsRes.reason, OperationType.GET, 'mesajlar(timestamp)');
  }

  const fieldItems: ChatMessage[] = [];
  if (fieldRes.status === 'fulfilled') {
    fieldRes.value.forEach((docSnap) => {
      const msg = mapDocToChatMessage(docSnap.id, docSnap.data(), 'messages', false);
      if (msg.text) fieldItems.push(msg);
    });
  } else {
    handleFirestoreError(fieldRes.reason, OperationType.GET, 'messages');
  }

  return mergeChatStreams([teamItems, teamTsItems, fieldItems], maxMessages);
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
