import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  subscribeToArizalar,
  subscribeToBakimOplari,
  subscribeToMesajlar,
  fetchAllArizalarDirect,
  fetchBakimOplariDirect,
  fetchMesajlarDirect,
} from './firebase';
import { Ariza, BakimOp, ChatMessage, ScreenMode } from './types';
import {
  parseFirestoreDate,
  formatTimeOnly,
  getEffectiveProductionDate,
  isCreatedToday,
} from './utils/date';
import { soundFx } from './utils/audio';
import { TvHeader } from './components/TvHeader';
import { ArizaRow } from './components/ArizaRow';
import { ArizaDetailModal } from './components/ArizaDetailModal';
import { OperatorsSidebar } from './components/OperatorsSidebar';
import { TeamChatPanel } from './components/TeamChatPanel';
import {
  FontSettingsMenu,
  FontSettings,
  clampChatWidthPercent,
  getDefaultFontSettings,
  loadFontSettings,
  saveFontSettings,
} from './components/FontSettingsMenu';
import { getJobTypeConfig, getJobTypeSortRank } from './utils/jobColors';
import {
  getActiveTechnicians,
  isFaultClosed,
  getArizaStatusInfo,
  formatShortName,
} from './utils/technicians';
import { isLightColor } from './utils/theme';
import {
  X,
  AlertTriangle,
  Clock,
  User,
  Wrench,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

const SYNC_CHANNEL_NAME = 'andon_tv_sync_v1';
const SECONDARY_FALLBACK_MS = 2500;

function parseScreenModeFromUrl(): ScreenMode {
  if (typeof window === 'undefined') return 'tumu';
  try {
    const raw = (new URLSearchParams(window.location.search).get('ekran') || '')
      .trim()
      .toLowerCase();
    if (raw === 'arizalar' || raw === 'ekip' || raw === 'tumu') {
      return raw;
    }
  } catch {
    // ignore URL parse error
  }
  return 'tumu';
}

function serializeForBroadcast<T>(val: T): T {
  if (val === null || val === undefined) return val;
  if (typeof val !== 'object') return val;
  if (val instanceof Date) return val.toISOString() as unknown as T;
  if (typeof (val as any).seconds === 'number' && typeof (val as any).nanoseconds === 'number') {
    return {
      seconds: (val as any).seconds,
      nanoseconds: (val as any).nanoseconds,
    } as unknown as T;
  }
  if (Array.isArray(val)) {
    return val.map((item) => serializeForBroadcast(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (typeof v === 'function') continue;
    out[k] = serializeForBroadcast(v);
  }
  return out as T;
}

export default function App() {
  const [screenMode, setScreenMode] = useState<ScreenMode>(() => parseScreenModeFromUrl());
  const [isPortraitViewport, setIsPortraitViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  const [arizalar, setArizalar] = useState<Ariza[]>([]);
  const [bakimOplari, setBakimOplari] = useState<BakimOp[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncTime, setLastSyncTime] = useState<string>('');
  const [selectedAriza, setSelectedAriza] = useState<Ariza | null>(null);

  // Anlık yeni arıza uyarı modalı (ekranın ortasında 20 saniye geri sayar ve otomatik kapanır; ?ekran=ekip modunda gizli)
  const NEW_ARRIVAL_ALERT_SECONDS = 20;
  const [newArrivalAlert, setNewArrivalAlert] = useState<Ariza | null>(null);
  const [alertTriggerSeq, setAlertTriggerSeq] = useState<number>(0);
  const [alertRemainingSec, setAlertRemainingSec] = useState<number>(NEW_ARRIVAL_ALERT_SECONDS);

  // Tarayıcı geri/ileri ve pencere yönü (yatay / dikey monitör) takibi
  useEffect(() => {
    const handlePopState = () => {
      const next = parseScreenModeFromUrl();
      setScreenMode(next);
      setFontSettings(loadFontSettings(next));
    };
    const handleResize = () => {
      setIsPortraitViewport(window.innerHeight > window.innerWidth);
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleChangeScreenMode = useCallback((nextMode: ScreenMode) => {
    setScreenMode(nextMode);
    setFontSettings(loadFontSettings(nextMode));
    if (nextMode === 'ekip') {
      setNewArrivalAlert(null);
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('ekran', nextMode);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
  }, []);

  const handleOpenSecondaryScreen = useCallback((targetMode: 'ekip' | 'arizalar') => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('ekran', targetMode);
      window.open(url.toString(), '_blank');
    } catch {
      // fallback
    }
  }, []);

  // Yeni gelen arıza bildirim uyarı modalı: tam 20 saniye geri sayar ve otomatik kapanır
  const hasActiveAlert = Boolean(newArrivalAlert) && screenMode !== 'ekip';
  useEffect(() => {
    if (!hasActiveAlert) return;

    setAlertRemainingSec(NEW_ARRIVAL_ALERT_SECONDS);

    const countdownInterval = setInterval(() => {
      setAlertRemainingSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const closeTimer = setTimeout(() => {
      setNewArrivalAlert(null);
    }, NEW_ARRIVAL_ALERT_SECONDS * 1000);

    return () => {
      clearInterval(countdownInterval);
      clearTimeout(closeTimer);
    };
  }, [hasActiveAlert, alertTriggerSeq]);

  const [isAutoScrollActive, setIsAutoScrollActive] = useState(false);

  // Sarkan / Devreden arızalar bölümü açılır-kapanır durumu (varsayılan kapalı, tıklayınca açılır)
  const [isDevredenOpen, setIsDevredenOpen] = useState<boolean>(false);
  // Sarkan içindeki iş türü gruplarının daraltılma durumu (varsayılan hepsi açık)
  const [collapsedDevredenGroups, setCollapsedDevredenGroups] = useState<Record<string, boolean>>({});

  const toggleDevredenGroup = (groupKey: string) => {
    setCollapsedDevredenGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  // Devreden / Sarkan ekranı açıkken fare (veya dokunma/klavye) 10 sn hareketsiz kalırsa otomatik küçült
  useEffect(() => {
    if (!isDevredenOpen) return;

    const DEVREDEN_IDLE_CLOSE_MS = 10_000;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const resetIdleTimer = () => {
      if (idleTimer !== null) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        setIsDevredenOpen(false);
      }, DEVREDEN_IDLE_CLOSE_MS);
    };

    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'wheel',
      'touchstart',
      'touchmove',
      'keydown',
    ];

    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));
    resetIdleTimer();

    return () => {
      if (idleTimer !== null) clearTimeout(idleTimer);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [isDevredenOpen]);

  // Ekran moduna göre bağımsız yazı boyutu & renk ayarları (localStorage kalıcı)
  const [fontSettings, setFontSettings] = useState<FontSettings>(() =>
    loadFontSettings(parseScreenModeFromUrl())
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  useEffect(() => {
    saveFontSettings(fontSettings, screenMode);
    if (typeof document !== 'undefined') {
      document.body.style.backgroundColor = fontSettings.backgroundColor;
    }
  }, [fontSettings, screenMode]);

  // Bu oturumda anlık olarak canlı düşen arızaların kimlikleri
  const [sessionNewArrivalIds, setSessionNewArrivalIds] = useState<Set<string>>(new Set());

  const prevCountRef = useRef<number>(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const secondScreenSplitRef = useRef<HTMLDivElement>(null);

  // BroadcastChannel için güncel durum referansları (1. monitör -> 2. monitör sıfır ek okuma paylaşımı)
  const latestArizalarRef = useRef<Ariza[]>([]);
  const latestBakimOplariRef = useRef<BakimOp[]>([]);
  const latestSyncTimeRef = useRef<string>('');
  const latestOnlineRef = useRef<boolean>(true);
  const primaryChannelRef = useRef<BroadcastChannel | null>(null);

  const broadcastPrimaryState = useCallback(() => {
    const ch = primaryChannelRef.current;
    if (!ch) return;
    try {
      ch.postMessage({
        type: 'SYNC_STATE',
        arizalar: serializeForBroadcast(latestArizalarRef.current),
        bakimOplari: serializeForBroadcast(latestBakimOplariRef.current),
        isOnline: latestOnlineRef.current,
        lastSyncTime: latestSyncTimeRef.current,
      });
    } catch {
      // BroadcastChannel kapalıysa sessizce geç
    }
  }, []);

  // 1. Firestore canlı dinleyicileri + BroadcastChannel Çift Monitör Kota Koruması
  useEffect(() => {
    let isDisposed = false;

    const markSync = () => {
      const nowStr = new Date().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      latestSyncTimeRef.current = nowStr;
      setLastSyncTime(nowStr);
    };

    const handleOnline = () => {
      latestOnlineRef.current = true;
      setIsOnline(true);
    };
    const handleOffline = () => {
      latestOnlineRef.current = false;
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const hasBroadcastChannel = typeof BroadcastChannel !== 'undefined';

    // === A) BİRİNCİL MONİTÖR MODU (?ekran=tumu veya ?ekran=arizalar) ===
    if (screenMode !== 'ekip') {
      let channel: BroadcastChannel | null = null;
      if (hasBroadcastChannel) {
        try {
          channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
          primaryChannelRef.current = channel;
          channel.onmessage = (evt: MessageEvent) => {
            if (evt?.data?.type === 'REQUEST_SYNC') {
              broadcastPrimaryState();
            }
          };
        } catch {
          channel = null;
          primaryChannelRef.current = null;
        }
      }

      const handlePageUnload = () => {
        try {
          channel?.postMessage({ type: 'PRIMARY_CLOSED' });
        } catch {
          // ignore
        }
      };
      window.addEventListener('pagehide', handlePageUnload);
      window.addEventListener('beforeunload', handlePageUnload);

      const unsubArizalar = subscribeToArizalar(
        (data, newlyAddedItems = []) => {
          if (isDisposed) return;
          latestOnlineRef.current = true;
          setIsOnline(true);
          markSync();

          if (newlyAddedItems.length > 0) {
            const newest = newlyAddedItems[newlyAddedItems.length - 1];
            setNewArrivalAlert(newest);
            setAlertTriggerSeq((n) => n + 1);

            setSessionNewArrivalIds((prev) => {
              const next = new Set(prev);
              newlyAddedItems.forEach((it) => next.add(it.id));
              return next;
            });

            if (scrollContainerRef.current) {
              try {
                scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
              } catch {
                scrollContainerRef.current.scrollTop = 0;
              }
            }
          } else if (prevCountRef.current > 0 && data.length > prevCountRef.current) {
            const newest = data[0];
            if (newest) {
              setNewArrivalAlert(newest);
              setAlertTriggerSeq((n) => n + 1);
            }
          }

          setNewArrivalAlert((curr) => {
            if (!curr) return null;
            const updated = data.find((d) => d.id === curr.id);
            if (updated && isFaultClosed(updated)) {
              return null;
            }
            return updated || curr;
          });

          setSessionNewArrivalIds((prev) => {
            const next = new Set(prev);
            data.forEach((d) => {
              if (isFaultClosed(d)) {
                next.delete(d.id);
              }
            });
            return next;
          });

          prevCountRef.current = data.length;
          latestArizalarRef.current = data;
          setArizalar(data);
          broadcastPrimaryState();
        },
        () => {
          if (isDisposed) return;
          latestOnlineRef.current = false;
          setIsOnline(false);
        }
      );

      const unsubBakimOplari = subscribeToBakimOplari((ops) => {
        if (isDisposed) return;
        latestBakimOplariRef.current = ops;
        setBakimOplari(ops);
        markSync();
        broadcastPrimaryState();
      });

      // ?ekran=arizalar modunda mesaj dinleyicisi HİÇ AÇILMAZ (Firebase kota tasarrufu!)
      const unsubMesajlar =
        screenMode === 'tumu'
          ? subscribeToMesajlar((msgs) => {
              if (!isDisposed) setMessages(msgs);
            }, undefined, 25)
          : () => {};

      // 2. monitörün birincil ekranın hâlâ açık olduğunu bilmesi için hafif yerel nabız (sıfır Firestore okuması)
      const heartbeatTimer = setInterval(() => {
        try {
          channel?.postMessage({ type: 'PRIMARY_HEARTBEAT' });
        } catch {
          // ignore
        }
      }, 15_000);

      return () => {
        isDisposed = true;
        clearInterval(heartbeatTimer);
        unsubArizalar();
        unsubBakimOplari();
        unsubMesajlar();
        window.removeEventListener('pagehide', handlePageUnload);
        window.removeEventListener('beforeunload', handlePageUnload);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        if (channel) {
          try {
            channel.postMessage({ type: 'PRIMARY_CLOSED' });
            channel.close();
          } catch {
            // ignore
          }
        }
        primaryChannelRef.current = null;
      };
    }

    // === B) 2. MONİTÖR MODU (?ekran=ekip) ===
    // 1) Ekip Sohbeti canlı dinleyicisi açılır (1. monitör ?ekran=arizalar modundayken bunu açmadığı için çift okuma olmaz)
    const unsubMesajlar = subscribeToMesajlar((msgs) => {
      if (!isDisposed) setMessages(msgs);
    }, undefined, 25);

    // 2) Önce BroadcastChannel ile 1. monitörden arizalar & bakimOplari dinle (sıfır ek Firestore okuması).
    //    2.5 saniye içinde yanıt gelmezse veya 1. monitör kapanırsa otomatik doğrudan Firestore'a bağlan.
    let directUnsubArizalar: (() => void) | null = null;
    let directUnsubOps: (() => void) | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let primaryLivenessTimer: ReturnType<typeof setTimeout> | null = null;
    let syncedFromPrimary = false;

    const detachDirectFirestore = () => {
      if (directUnsubArizalar) {
        try {
          directUnsubArizalar();
        } catch {
          // ignore
        }
        directUnsubArizalar = null;
      }
      if (directUnsubOps) {
        try {
          directUnsubOps();
        } catch {
          // ignore
        }
        directUnsubOps = null;
      }
    };

    const attachDirectFirestore = () => {
      if (isDisposed || directUnsubArizalar || directUnsubOps) return;
      directUnsubArizalar = subscribeToArizalar(
        (data) => {
          if (isDisposed) return;
          setIsOnline(true);
          markSync();
          latestArizalarRef.current = data;
          setArizalar(data);
        },
        () => {
          if (!isDisposed) setIsOnline(false);
        }
      );
      directUnsubOps = subscribeToBakimOplari((ops) => {
        if (isDisposed) return;
        latestBakimOplariRef.current = ops;
        setBakimOplari(ops);
        markSync();
      });
    };

    const resetPrimaryLiveness = () => {
      if (primaryLivenessTimer) clearTimeout(primaryLivenessTimer);
      primaryLivenessTimer = setTimeout(() => {
        if (!isDisposed) {
          syncedFromPrimary = false;
          attachDirectFirestore();
        }
      }, 35_000);
    };

    let channel: BroadcastChannel | null = null;
    if (hasBroadcastChannel) {
      try {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.onmessage = (evt: MessageEvent) => {
          if (isDisposed || !evt?.data) return;
          const payload = evt.data;
          if (payload.type === 'SYNC_STATE') {
            syncedFromPrimary = true;
            if (fallbackTimer) {
              clearTimeout(fallbackTimer);
              fallbackTimer = null;
            }
            // Birincil pencere canlı yayına geçtiyse fazladan Firestore dinleyicisini hemen kapat
            detachDirectFirestore();
            resetPrimaryLiveness();

            if (Array.isArray(payload.arizalar)) {
              latestArizalarRef.current = payload.arizalar;
              setArizalar(payload.arizalar);
            }
            if (Array.isArray(payload.bakimOplari)) {
              latestBakimOplariRef.current = payload.bakimOplari;
              setBakimOplari(payload.bakimOplari);
            }
            if (typeof payload.isOnline === 'boolean') {
              setIsOnline(payload.isOnline);
            }
            if (typeof payload.lastSyncTime === 'string' && payload.lastSyncTime) {
              setLastSyncTime(payload.lastSyncTime);
            } else {
              markSync();
            }
          } else if (payload.type === 'PRIMARY_HEARTBEAT') {
            if (syncedFromPrimary) {
              resetPrimaryLiveness();
            }
          } else if (payload.type === 'PRIMARY_CLOSED') {
            syncedFromPrimary = false;
            if (primaryLivenessTimer) clearTimeout(primaryLivenessTimer);
            attachDirectFirestore();
          }
        };

        // Birincil ekrandan anında son veriyi iste
        channel.postMessage({ type: 'REQUEST_SYNC' });

        // 2.5 saniye içinde 1. monitörden yanıt gelmezse doğrudan Firestore'a bağlan
        fallbackTimer = setTimeout(() => {
          if (!isDisposed && !syncedFromPrimary) {
            attachDirectFirestore();
          }
        }, SECONDARY_FALLBACK_MS);
      } catch {
        attachDirectFirestore();
      }
    } else {
      attachDirectFirestore();
    }

    return () => {
      isDisposed = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (primaryLivenessTimer) clearTimeout(primaryLivenessTimer);
      unsubMesajlar();
      detachDirectFirestore();
      if (channel) {
        try {
          channel.close();
        } catch {
          // ignore
        }
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [screenMode, broadcastPrimaryState]);

  // 2. TV Otomatik Kaydırma Mekanizması
  useEffect(() => {
    if (!isAutoScrollActive || screenMode === 'ekip') return;
    const interval = setInterval(() => {
      if (!scrollContainerRef.current) return;
      const el = scrollContainerRef.current;
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 15;
      if (atBottom) {
        el.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ top: 280, behavior: 'smooth' });
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [isAutoScrollActive, screenMode]);

  // Manuel Yenileme
  const handleManualRefresh = async () => {
    try {
      const [freshData, freshOps, freshMsgs] = await Promise.all([
        fetchAllArizalarDirect(),
        fetchBakimOplariDirect().catch(() => null),
        screenMode === 'arizalar' ? Promise.resolve(null) : fetchMesajlarDirect(25).catch(() => null),
      ]);
      latestArizalarRef.current = freshData;
      setArizalar(freshData);
      if (freshOps) {
        latestBakimOplariRef.current = freshOps;
        setBakimOplari(freshOps);
      }
      if (freshMsgs) setMessages(freshMsgs);
      const syncNow = new Date().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      latestSyncTimeRef.current = syncNow;
      setLastSyncTime(syncNow);
      if (screenMode !== 'ekip') {
        broadcastPrimaryState();
      }
      soundFx.playChime();
    } catch (err) {
      console.error(err);
    }
  };

  // 3. Sıralama Fonksiyonu: En yeni arıza her zaman en üstte, eski arızalar aşağı doğru kayar
  const getSortTimestamp = (a: Ariza): number => {
    const d = parseFirestoreDate(a.createdAt);
    if (!d || isNaN(d.getTime())) {
      return Date.now();
    }
    return d.getTime();
  };

  // Gece 00:00 geçildiğinde sayfa yenilenmese bile önceki günün müdahalesiz arızalarını otomatik Sarkan'a düşür
  const getTodayKey = () => {
    const n = new Date();
    return `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`;
  };
  const [currentDayKey, setCurrentDayKey] = useState<string>(() => getTodayKey());

  useEffect(() => {
    const timer = setInterval(() => {
      const nextKey = getTodayKey();
      setCurrentDayKey((prev) => (prev === nextKey ? prev : nextKey));
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  // Fabrika üretim/veri referans tarihi
  const effectiveDate = useMemo(
    () => getEffectiveProductionDate(arizalar, new Date()),
    [arizalar, currentDayKey]
  );

  // Kapatılan arızalar açık arıza ekranında kesinlikle yer almaz.
  const { activeArizalar, devredenArizalar } = useMemo(() => {
    const active: Ariza[] = [];
    const devreden: Ariza[] = [];
    const closed: Ariza[] = [];
    const nowDate = new Date();

    arizalar.forEach((a) => {
      if (isFaultClosed(a)) {
        closed.push(a);
        return;
      }

      const stInfo = getArizaStatusInfo(a);
      if (stInfo.isUnderIntervention || stInfo.isPaused) {
        active.push(a);
        return;
      }

      if (getJobTypeConfig(a.jobType).key === 'planli_bakim') {
        devreden.push(a);
        return;
      }

      const isToday = isCreatedToday(a.createdAt, effectiveDate, nowDate);
      if (!isToday) {
        devreden.push(a);
        return;
      }

      active.push(a);
    });

    active.sort((a, b) => getSortTimestamp(b) - getSortTimestamp(a));

    devreden.sort((a, b) => {
      const hasInterventionA = getArizaStatusInfo(a).isUnderIntervention;
      const hasInterventionB = getArizaStatusInfo(b).isUnderIntervention;
      if (hasInterventionA !== hasInterventionB) {
        return hasInterventionA ? -1 : 1;
      }

      const rankA = getJobTypeSortRank(a.jobType);
      const rankB = getJobTypeSortRank(b.jobType);
      if (rankA !== rankB) {
        return rankA - rankB;
      }

      return getSortTimestamp(b) - getSortTimestamp(a);
    });

    return { activeArizalar: active, devredenArizalar: devreden, closedArizalar: closed };
  }, [arizalar, effectiveDate, sessionNewArrivalIds, currentDayKey]);

  // Sarkan / Devreden arızaları iş türüne göre grupla
  const devredenGroups = useMemo(() => {
    const groupOrder: Record<
      string,
      { name: string; shortName: string; hex: string; textColor: string; rank: number }
    > = {
      mekanik: { name: 'MEKANİK ARIZALARI', shortName: 'MEK', hex: '#00FFFF', textColor: '#000000', rank: 1 },
      elektrik: { name: 'ELEKTRİK ARIZALARI', shortName: 'ELK', hex: '#FFFF00', textColor: '#000000', rank: 2 },
      is_guvenligi: { name: 'İŞ GÜVENLİĞİ', shortName: 'İSG', hex: '#FF0000', textColor: '#FFFFFF', rank: 3 },
      tekrar_eden: { name: 'TEKRAR EDEN ARIZALAR', shortName: 'TEKRAR', hex: '#FF99FF', textColor: '#000000', rank: 4 },
      planli_bakim: { name: 'PLANLI BAKIM', shortName: 'PLANLI', hex: '#FFA500', textColor: '#000000', rank: 5 },
      diger: { name: 'GENEL BAKIM & DİĞER', shortName: 'DİĞER', hex: '#E2E8F0', textColor: '#000000', rank: 6 },
    };

    const map = new Map<
      string,
      { key: string; name: string; shortName: string; hex: string; textColor: string; rank: number; items: Ariza[] }
    >();

    devredenArizalar.forEach((item) => {
      const cfg = getJobTypeConfig(item.jobType);
      const key = cfg.key || 'diger';
      const meta = groupOrder[key] || {
        name: (cfg.name || key).toUpperCase(),
        shortName: (cfg.name || key).slice(0, 6).toUpperCase(),
        hex: cfg.hex,
        textColor: cfg.textColor,
        rank: getJobTypeSortRank(item.jobType),
      };

      let group = map.get(key);
      if (!group) {
        group = { key, ...meta, items: [] };
        map.set(key, group);
      }
      group.items.push(item);
    });

    const groups = Array.from(map.values());
    groups.sort((a, b) => a.rank - b.rank);
    groups.forEach((g) => {
      g.items.sort((a, b) => {
        const invA = getArizaStatusInfo(a).isUnderIntervention;
        const invB = getArizaStatusInfo(b).isUnderIntervention;
        if (invA !== invB) return invA ? -1 : 1;
        return getSortTimestamp(b) - getSortTimestamp(a);
      });
    });

    return groups;
  }, [devredenArizalar, sessionNewArrivalIds]);

  // Sayaçlar - Sadece açık arızalar sayılır
  const allUnresolved = useMemo(() => arizalar.filter((a) => !isFaultClosed(a)), [arizalar]);
  const totalOpen = allUnresolved.length;

  const activeInterventionsCount = useMemo(
    () => allUnresolved.filter((a) => getArizaStatusInfo(a).isUnderIntervention).length,
    [allUnresolved]
  );

  const waitingPartsCount = useMemo(
    () => allUnresolved.filter((a) => getArizaStatusInfo(a).isWaitingParts).length,
    [allUnresolved]
  );

  const todayCount = activeArizalar.length;
  const pendingPreviousDaysCount = devredenArizalar.length;
  const devredenInterventionCount = useMemo(
    () => devredenArizalar.filter((a) => getArizaStatusInfo(a).isUnderIntervention).length,
    [devredenArizalar]
  );

  const scaleFactor = fontSettings.screenScale / 100;
  const scaledDashboardStyle: React.CSSProperties =
    scaleFactor === 1
      ? { width: '100vw', height: '100vh' }
      : {
          width: `${100 / scaleFactor}vw`,
          height: `${100 / scaleFactor}vh`,
          transform: `scale(${scaleFactor})`,
          transformOrigin: 'top left',
        };

  const lightBg = isLightColor(fontSettings.backgroundColor);
  const thBgStyle = { backgroundColor: fontSettings.backgroundColor };
  const thBorderClass = lightBg ? 'border-black/25' : 'border-white/20';

  // 2. Monitör yerleşimi: Otomatik (yatayda yan yana, dikeyde üst-alt) veya kullanıcı seçimi
  const useVerticalSecondScreen =
    fontSettings.secondScreenLayout === 'vertical' ||
    (fontSettings.secondScreenLayout === 'auto' && isPortraitViewport);

  const chatWidthPct = clampChatWidthPercent(fontSettings.chatWidthPercent, 45);
  const opsWidthPct = 100 - chatWidthPct;

  // 2. Monitörde Bakım Opları ile Ekip Sohbeti arasındaki ayırıcıyı fare/dokunma ile sürükleyerek boyutlandırma
  const handleStartSplitResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const container = secondScreenSplitRef.current;
      if (!container) return;

      const updateFromClientPos = (clientX: number, clientY: number) => {
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const rawChatPct = useVerticalSecondScreen
          ? ((rect.bottom - clientY) / rect.height) * 100
          : ((rect.right - clientX) / rect.width) * 100;
        const nextPct = clampChatWidthPercent(rawChatPct, 45);
        setFontSettings((prev) =>
          prev.chatWidthPercent === nextPct ? prev : { ...prev, chatWidthPercent: nextPct }
        );
      };

      const handlePointerMove = (moveEvent: PointerEvent) => {
        updateFromClientPos(moveEvent.clientX, moveEvent.clientY);
      };
      const handlePointerUp = () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    },
    [useVerticalSecondScreen]
  );

  return (
    <div
      style={{ backgroundColor: fontSettings.backgroundColor }}
      className={`relative w-screen h-screen font-sans select-none overflow-hidden transition-colors duration-200 ${
        lightBg ? 'text-black' : 'text-slate-100'
      }`}
    >
      <div
        style={{ ...scaledDashboardStyle, backgroundColor: fontSettings.backgroundColor }}
        className="flex flex-col overflow-hidden transition-colors duration-200"
      >
        {/* ÜST MENÜ */}
        <TvHeader
          totalOpen={totalOpen}
          activeInterventionsCount={activeInterventionsCount}
          todayCount={todayCount}
          pendingPreviousDaysCount={pendingPreviousDaysCount}
          waitingPartsCount={waitingPartsCount}
          isOnline={isOnline}
          lastSyncTime={lastSyncTime}
          onRefresh={handleManualRefresh}
          autoScroll={isAutoScrollActive}
          onToggleAutoScroll={() => setIsAutoScrollActive(!isAutoScrollActive)}
          isDevredenOpen={isDevredenOpen}
          onToggleDevreden={() => setIsDevredenOpen((prev) => !prev)}
          isSettingsOpen={isSettingsOpen}
          onToggleSettings={() => setIsSettingsOpen((prev) => !prev)}
          backgroundColor={fontSettings.backgroundColor}
          headerBgColor={fontSettings.headerBgColor}
          headerTextColor={fontSettings.headerTextColor}
          screenMode={screenMode}
          onChangeScreenMode={handleChangeScreenMode}
          onOpenSecondaryScreen={handleOpenSecondaryScreen}
        />

        {/* ANA GÖVDE: 3 EKRAN MODUNA GÖRE DÜZEN */}
        {screenMode === 'ekip' ? (
          /* 2. MONİTÖR TAM EKRAN MODU: YALNIZCA BAKIM OPLARI & EKİP SOHBETİ */
          <div
            ref={secondScreenSplitRef}
            className={`flex-1 min-h-0 flex overflow-hidden ${
              useVerticalSecondScreen ? 'flex-col' : 'flex-row'
            }`}
          >
            <div
              style={
                useVerticalSecondScreen
                  ? { height: `${opsWidthPct}%` }
                  : { width: `${opsWidthPct}%` }
              }
              className={`min-h-0 min-w-0 flex flex-col overflow-hidden ${
                useVerticalSecondScreen ? 'w-full' : 'h-full'
              }`}
            >
              <OperatorsSidebar
                bakimOplari={bakimOplari}
                activeFaults={allUnresolved}
                allArizalar={arizalar}
                messages={messages}
                onSelectAriza={(a) => setSelectedAriza(a)}
                fontSize={fontSettings.operatorFontSize}
                fontWeight={fontSettings.operatorFontWeight}
                durationFontSize={fontSettings.operatorDurationFontSize}
                cardStyle={fontSettings.operatorCardStyle}
                messageFontSize={fontSettings.messageFontSize}
                backgroundColor={fontSettings.backgroundColor}
                panelBgColor={fontSettings.operatorsBgColor}
                panelTextColor={fontSettings.operatorsTextColor}
                hideChat={true}
                fullScreenMode={true}
              />
            </div>

            {/* Sürüklenebilir Ayırıcı Çubuk (Genişlik/Yükseklik Ayarı) */}
            <div
              role="separator"
              aria-orientation={useVerticalSecondScreen ? 'horizontal' : 'vertical'}
              aria-label="Ekip Sohbeti boyutunu sürükleyerek ayarla"
              title="Ekip Sohbeti genişliğini sürükleyerek ayarlayın"
              onPointerDown={handleStartSplitResize}
              className={`shrink-0 group flex items-center justify-center touch-none transition-colors ${
                useVerticalSecondScreen
                  ? 'h-2 w-full cursor-row-resize'
                  : 'w-2 h-full cursor-col-resize'
              } ${
                lightBg
                  ? 'bg-black/15 hover:bg-cyan-600/50'
                  : 'bg-white/10 hover:bg-cyan-400/50'
              }`}
            >
              <span
                className={`rounded-full transition-colors ${
                  useVerticalSecondScreen ? 'w-10 h-1' : 'h-10 w-1'
                } ${
                  lightBg
                    ? 'bg-black/35 group-hover:bg-cyan-700'
                    : 'bg-white/35 group-hover:bg-cyan-300'
                }`}
              />
            </div>

            <div
              style={
                useVerticalSecondScreen
                  ? { height: `${chatWidthPct}%` }
                  : { width: `${chatWidthPct}%` }
              }
              className={`min-h-0 min-w-0 flex flex-col overflow-hidden ${
                useVerticalSecondScreen ? 'w-full' : 'h-full'
              }`}
            >
              <TeamChatPanel
                messages={messages}
                allArizalar={arizalar}
                onSelectAriza={(a) => setSelectedAriza(a)}
                fontSize={fontSettings.messageFontSize}
                backgroundColor={fontSettings.backgroundColor}
                panelBgColor={fontSettings.chatBgColor}
                cardBgColor={fontSettings.chatCardBgColor}
                textColor={fontSettings.chatTextColor}
                chatStyle={fontSettings.chatStyle}
                fullScreenMode={true}
              />
            </div>
          </div>
        ) : (
          /* KLASİK (?ekran=tumu) veya 1. MONİTÖR SADECE ARIZALAR (?ekran=arizalar) */
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {screenMode === 'tumu' && (
              <OperatorsSidebar
                bakimOplari={bakimOplari}
                activeFaults={allUnresolved}
                allArizalar={arizalar}
                messages={messages}
                onSelectAriza={(a) => setSelectedAriza(a)}
                fontSize={fontSettings.operatorFontSize}
                fontWeight={fontSettings.operatorFontWeight}
                durationFontSize={fontSettings.operatorDurationFontSize}
                cardStyle={fontSettings.operatorCardStyle}
                messageFontSize={fontSettings.messageFontSize}
                sidebarWidthPercent={fontSettings.chatWidthPercent}
                chatStyle={fontSettings.chatStyle}
                backgroundColor={fontSettings.backgroundColor}
                panelBgColor={fontSettings.operatorsBgColor}
                panelTextColor={fontSettings.operatorsTextColor}
                chatBgColor={fontSettings.chatBgColor}
                chatCardBgColor={fontSettings.chatCardBgColor}
                chatTextColor={fontSettings.chatTextColor}
              />
            )}

            {/* ANA TABLO LİSTESİ (%100 genişlik ?ekran=arizalar modunda) */}
            <main
              ref={scrollContainerRef}
              style={
                {
                  backgroundColor: fontSettings.backgroundColor,
                  '--ariza-main-fs': `${fontSettings.arizaRowFontSize}px`,
                  '--ariza-sec-fs': `${Math.max(4, Math.round(fontSettings.arizaRowFontSize * 0.85))}px`,
                  '--ariza-badge-fs': `${Math.max(4, Math.round(fontSettings.arizaRowFontSize * 0.85))}px`,
                  '--ariza-new-fs': `${Math.max(4, Math.round(fontSettings.arizaRowFontSize * 0.7))}px`,
                  '--ariza-head-fs': `${Math.max(6, Math.min(28, Math.round(fontSettings.arizaRowFontSize * 0.85)))}px`,
                } as React.CSSProperties
              }
              className="flex-1 min-w-0 overflow-auto flex flex-col justify-between scroll-smooth transition-colors duration-200"
            >
              <div className="w-full flex-1 flex flex-col justify-between min-h-full">
                {/* 1. AKTİF / BUGÜNÜN AÇIK ARIZALARI TABLOSU (EN ÜSTTE) */}
                <div className="w-full">
                  <table className="w-full border-separate border-spacing-x-0 border-spacing-y-[3px] text-left table-auto">
                    <thead style={thBgStyle} className="sticky top-0 z-20 shadow-md">
                      <tr
                        className={`uppercase text-[length:var(--ariza-head-fs)] font-bold leading-none ${
                          lightBg ? 'text-black' : 'text-slate-200'
                        }`}
                      >
                        <th
                          style={thBgStyle}
                          className={`w-px border-y border-r first:border-l ${thBorderClass} px-2 py-1 text-left font-black tracking-wide whitespace-nowrap ${
                            lightBg ? 'text-black' : 'text-amber-300'
                          }`}
                        >
                          DURUM
                        </th>
                        <th
                          style={thBgStyle}
                          className={`w-px border-y border-r first:border-l ${thBorderClass} px-2.5 py-1 text-left font-black tracking-tight whitespace-nowrap ${
                            lightBg ? 'text-black' : 'text-white'
                          }`}
                        >
                          MAKİNE
                        </th>
                        <th
                          style={thBgStyle}
                          className={`w-full min-w-[140px] border-y border-r first:border-l ${thBorderClass} px-2 py-1 text-left font-black tracking-tight whitespace-nowrap ${
                            lightBg ? 'text-black' : 'text-white'
                          }`}
                        >
                          İŞ AÇIKLAMASI
                        </th>
                        <th
                          style={thBgStyle}
                          className={`w-px border-y border-r first:border-l ${thBorderClass} px-2.5 py-1 text-left font-bold whitespace-nowrap`}
                        >
                          ARIZA TÜRÜ
                        </th>
                        <th
                          style={thBgStyle}
                          className={`w-px border-y border-r first:border-l ${thBorderClass} px-2.5 py-1 text-left font-bold whitespace-nowrap`}
                        >
                          ARIZAYI AÇAN
                        </th>
                        <th
                          style={thBgStyle}
                          className={`w-px border-y border-r first:border-l ${thBorderClass} px-2.5 py-1 text-left font-bold whitespace-nowrap`}
                        >
                          BAKIMCILAR (ANA / YRD)
                        </th>
                        <th
                          style={thBgStyle}
                          className={`w-px border-y border-r first:border-l ${thBorderClass} px-2 py-1 text-left font-bold whitespace-nowrap`}
                        >
                          AÇILMA SAATİ
                        </th>
                        <th
                          style={thBgStyle}
                          className={`w-px border-y border-r first:border-l ${thBorderClass} px-1 py-1 text-center font-bold text-[9px] whitespace-nowrap`}
                        >
                          DETAY
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {activeArizalar.length === 0 ? (
                        <tr style={thBgStyle}>
                          <td
                            colSpan={8}
                            className={`p-2.5 text-center text-[10.5px] font-bold uppercase tracking-wider border ${thBorderClass} ${
                              lightBg ? 'text-black/60' : 'text-slate-400'
                            }`}
                          >
                            Şu an bugüne ait bekleyen veya işlem gören açık arıza kaydı bulunmuyor.
                          </td>
                        </tr>
                      ) : (
                        activeArizalar.map((ariza) => (
                          <ArizaRow
                            key={ariza.id}
                            ariza={ariza}
                            isOld={false}
                            isNewArrival={sessionNewArrivalIds.has(ariza.id)}
                            isLightBg={lightBg}
                            onSelect={(a) => setSelectedAriza(a)}
                          />
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* 2. SARKAN / DEVREDEN AÇIK ARIZALAR & PLANLI BAKIMLAR (AÇILIR KAPANIR - EN ALTA SABİT) */}
                <div className="mt-auto pt-2 w-full">
                  <button
                    type="button"
                    onClick={() => setIsDevredenOpen((prev) => !prev)}
                    aria-expanded={isDevredenOpen}
                    style={thBgStyle}
                    className={`w-full border-y-2 text-[11px] font-bold uppercase px-2.5 py-1 flex items-center justify-between gap-2 tracking-wider shadow-xs cursor-pointer transition-colors ${
                      lightBg
                        ? 'border-black/40 text-black hover:brightness-95'
                        : 'border-amber-500/80 text-amber-400 hover:brightness-110'
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center justify-center w-4 h-4 border shrink-0 ${
                          lightBg
                            ? 'bg-black/10 border-black/40 text-black'
                            : 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                        }`}
                      >
                        {isDevredenOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronUp className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <span className={`font-black ${lightBg ? 'text-black' : 'text-amber-300'}`}>
                        SARKAN / DEVREDEN ARIZALAR & PLANLI BAKIMLAR ({devredenArizalar.length} KAYIT)
                      </span>
                      {devredenInterventionCount > 0 && (
                        <span className="inline-flex items-center gap-1 bg-cyan-950 text-cyan-300 border border-cyan-400/80 px-1.5 py-0.2 text-[9.5px] font-black">
                          <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-andon-blink" />
                          {devredenInterventionCount} MÜDAHALE
                        </span>
                      )}
                      <div className="hidden md:flex items-center gap-1">
                        {devredenGroups.map((g) => (
                          <span
                            key={g.key}
                            style={{ backgroundColor: g.hex, color: g.textColor }}
                            className="px-1.5 py-0.5 text-[9.5px] font-black leading-none border border-black/40"
                          >
                            {g.shortName}: {g.items.length}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[9.5px] font-mono hidden sm:inline ${
                          lightBg ? 'text-black/70' : 'text-slate-300'
                        }`}
                      >
                        İŞ TÜRÜNE GÖRE GRUPLU
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-black ${
                          lightBg
                            ? 'bg-black text-white border-black'
                            : 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                        }`}
                      >
                        {isDevredenOpen ? 'GİZLE' : 'AÇ'}
                        {isDevredenOpen ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronUp className="w-3 h-3" />
                        )}
                      </span>
                    </div>
                  </button>

                  {isDevredenOpen && (
                    <table className="w-full border-separate border-spacing-x-0 border-spacing-y-[3px] text-left table-auto">
                      <tbody>
                        {devredenGroups.length === 0 ? (
                          <tr style={thBgStyle}>
                            <td
                              colSpan={8}
                              className={`p-2.5 text-center text-[10.5px] font-bold uppercase tracking-wider border ${thBorderClass} ${
                                lightBg ? 'text-black/60' : 'text-slate-400'
                              }`}
                            >
                              Devreden açık arıza veya planlı bakım bulunmuyor.
                            </td>
                          </tr>
                        ) : (
                          devredenGroups.map((group) => {
                            const isGroupCollapsed = Boolean(collapsedDevredenGroups[group.key]);
                            return (
                              <React.Fragment key={group.key}>
                                <tr
                                  onClick={() => toggleDevredenGroup(group.key)}
                                  style={thBgStyle}
                                  className="cursor-pointer select-none hover:brightness-95"
                                >
                                  <td colSpan={8} className={`border-y-2 px-2.5 py-1 ${thBorderClass}`}>
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-2">
                                        <span
                                          style={{ backgroundColor: group.hex, color: group.textColor }}
                                          className="inline-flex items-center justify-center px-2 py-0.5 text-[length:var(--ariza-head-fs)] font-black uppercase tracking-wide border border-black/40 leading-tight"
                                        >
                                          {group.name}
                                        </span>
                                        <span
                                          className={`text-[length:var(--ariza-head-fs)] font-mono font-black ${
                                            lightBg ? 'text-black' : 'text-slate-200'
                                          }`}
                                        >
                                          ({group.items.length} KAYIT)
                                        </span>
                                      </div>
                                      <span
                                        className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase ${
                                          lightBg ? 'text-black/75' : 'text-slate-300'
                                        }`}
                                      >
                                        {isGroupCollapsed ? 'GÖSTER' : 'GİZLE'}
                                        {isGroupCollapsed ? (
                                          <ChevronDown className="w-3.5 h-3.5" />
                                        ) : (
                                          <ChevronUp className="w-3.5 h-3.5" />
                                        )}
                                      </span>
                                    </div>
                                  </td>
                                </tr>

                                {!isGroupCollapsed &&
                                  group.items.map((ariza) => (
                                    <ArizaRow
                                      key={ariza.id}
                                      ariza={ariza}
                                      isOld={true}
                                      isNewArrival={sessionNewArrivalIds.has(ariza.id)}
                                      isLightBg={lightBg}
                                      onSelect={(a) => setSelectedAriza(a)}
                                    />
                                  ))}
                              </React.Fragment>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </main>
          </div>
        )}
      </div>

      {/* YENİ GELEN ARIZA UYARI MODALI (?ekran=ekip modunda gizlenir) */}
      {screenMode !== 'ekip' &&
        newArrivalAlert &&
        (() => {
          const alertJobCfg = getJobTypeConfig(newArrivalAlert.jobType);
          const { anaBakimci: alertAna, yardimciBakimcilar: alertYardimcilar } =
            getActiveTechnicians(newArrivalAlert);
          const progressPct = Math.max(
            0,
            Math.min(100, (alertRemainingSec / NEW_ARRIVAL_ALERT_SECONDS) * 100)
          );

          return (
            <div
              role="alertdialog"
              aria-modal="true"
              aria-label="Yeni Arıza Bildirimi"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-xs"
            >
              <div className="w-full max-w-2xl bg-slate-950 border-4 border-red-600 shadow-[0_0_50px_rgba(220,38,38,0.55)] overflow-hidden flex flex-col">
                <div className="bg-red-600 text-white px-5 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AlertTriangle className="w-6 h-6 text-yellow-300 shrink-0 animate-pulse" />
                    <span className="text-base sm:text-lg font-black uppercase tracking-wider truncate">
                      YENİ ARIZA BİLDİRİMİ GELDİ
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="bg-black text-[#FFD700] border-2 border-[#FFD700] px-3 py-1 font-mono text-lg sm:text-xl font-black leading-none tracking-wider">
                      {alertRemainingSec} sn
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewArrivalAlert(null)}
                      className="p-1.5 bg-black/40 hover:bg-black/70 text-white transition-colors cursor-pointer"
                      title="Kapat"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="w-full h-2 bg-slate-900 overflow-hidden">
                  <div
                    style={{ width: `${progressPct}%` }}
                    className="h-full bg-[#FFD700] transition-[width] duration-1000 ease-linear"
                  />
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                        MAKİNE ADI
                      </div>
                      <div className="text-2xl sm:text-3xl font-black uppercase text-white tracking-tight leading-tight mt-0.5 break-words">
                        {newArrivalAlert.machine}
                      </div>
                    </div>
                    <span
                      style={{ backgroundColor: alertJobCfg.hex, color: alertJobCfg.textColor }}
                      className="px-3 py-1.5 text-xs sm:text-sm font-black uppercase tracking-wider border border-black/40 shrink-0"
                    >
                      {newArrivalAlert.jobType || alertJobCfg.name}
                    </span>
                  </div>

                  <div className="bg-slate-900 border-l-4 border-red-500 p-4">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1">
                      İŞ AÇIKLAMASI
                    </div>
                    <div className="text-lg sm:text-xl font-black text-yellow-200 leading-snug break-words">
                      {newArrivalAlert.description || 'Açıklama girilmedi'}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs sm:text-sm">
                    <div className="bg-slate-900/90 border border-slate-800 px-3 py-2">
                      <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-cyan-400" />
                        <span>AÇILMA SAATİ</span>
                      </div>
                      <div className="font-mono font-black text-white mt-0.5">
                        {formatTimeOnly(newArrivalAlert.createdAt)}
                      </div>
                    </div>

                    <div className="bg-slate-900/90 border border-slate-800 px-3 py-2">
                      <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                        <User className="w-3 h-3 text-amber-400" />
                        <span>ARIZAYI AÇAN</span>
                      </div>
                      <div className="font-black text-white uppercase mt-0.5 truncate">
                        {newArrivalAlert.userName ? formatShortName(newArrivalAlert.userName) : '-'}
                      </div>
                    </div>

                    {(alertAna || alertYardimcilar.length > 0) && (
                      <div className="bg-slate-900/90 border border-slate-800 px-3 py-2 col-span-2 sm:col-span-1">
                        <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                          <Wrench className="w-3 h-3 text-emerald-400" />
                          <span>BAKIMCILAR</span>
                        </div>
                        <div className="font-black text-cyan-300 uppercase mt-0.5 truncate">
                          {alertAna ? formatShortName(alertAna) : ''}
                          {alertYardimcilar.length > 0
                            ? ` (${alertYardimcilar.map((h) => formatShortName(h)).join(', ')})`
                            : ''}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-slate-900 border-t border-slate-800 px-5 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-mono text-slate-400">
                    {alertRemainingSec} saniye içinde otomatik kapanacak
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = newArrivalAlert;
                        setNewArrivalAlert(null);
                        setSelectedAriza(target);
                      }}
                      className="px-4 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      Detayı Görüntüle
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewArrivalAlert(null)}
                      className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      Kapat
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* YAZI BOYUTU, RENK & ANDROID TV ÖLÇEK AYARLARI MENÜSÜ */}
      {isSettingsOpen && (
        <FontSettingsMenu
          settings={fontSettings}
          screenMode={screenMode}
          onChange={setFontSettings}
          onReset={() => setFontSettings(getDefaultFontSettings(screenMode))}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {/* DETAY İNCELEME MODALI */}
      {selectedAriza && (
        <ArizaDetailModal
          ariza={selectedAriza}
          onClose={() => setSelectedAriza(null)}
        />
      )}
    </div>
  );
}
