import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  subscribeToArizalar,
  subscribeToBakimOplari,
  subscribeToMesajlar,
  fetchAllArizalarDirect,
  fetchBakimOplariDirect,
  fetchMesajlarDirect
} from './firebase';
import { Ariza, BakimOp, ChatMessage } from './types';
import {
  parseFirestoreDate,
  formatTimeOnly,
  getEffectiveProductionDate,
  isCreatedToday
} from './utils/date';
import { soundFx } from './utils/audio';
import { TvHeader } from './components/TvHeader';
import { ArizaRow } from './components/ArizaRow';
import { ArizaDetailModal } from './components/ArizaDetailModal';
import { OperatorsSidebar } from './components/OperatorsSidebar';
import {
  FontSettingsMenu,
  FontSettings,
  getDefaultFontSettings,
  loadFontSettings,
  saveFontSettings,
} from './components/FontSettingsMenu';
import { getJobTypeConfig, getJobTypeSortRank } from './utils/jobColors';
import { getActiveTechnicians, isFaultClosed, getArizaStatusInfo, formatShortName } from './utils/technicians';
import { isLightColor } from './utils/theme';
import {
  X,
  AlertTriangle,
  Clock,
  User,
  Wrench,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

export default function App() {
  const [arizalar, setArizalar] = useState<Ariza[]>([]);
  const [bakimOplari, setBakimOplari] = useState<BakimOp[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncTime, setLastSyncTime] = useState<string>('');
  const [selectedAriza, setSelectedAriza] = useState<Ariza | null>(null);

  // Anlık yeni arıza uyarı modalı (ekranın ortasında 20 saniye geri sayar ve otomatik kapanır; sesli okuma kapalı)
  const NEW_ARRIVAL_ALERT_SECONDS = 20;
  const [newArrivalAlert, setNewArrivalAlert] = useState<Ariza | null>(null);
  const [alertTriggerSeq, setAlertTriggerSeq] = useState<number>(0);
  const [alertRemainingSec, setAlertRemainingSec] = useState<number>(NEW_ARRIVAL_ALERT_SECONDS);

  // Yeni gelen arıza bildirim uyarı modalı: tam 20 saniye geri sayar ve otomatik kapanır
  const hasActiveAlert = Boolean(newArrivalAlert);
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

  const autoScroll = false; // TV modunda varsayılan sabit veya kullanıcı kontrollü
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

  // Yazı boyutu ayarları (Bakım Opları & Arıza Satırları, 4px - 60px, localStorage kalıcı)
  const [fontSettings, setFontSettings] = useState<FontSettings>(() => loadFontSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  useEffect(() => {
    saveFontSettings(fontSettings);
    if (typeof document !== 'undefined') {
      document.body.style.backgroundColor = fontSettings.backgroundColor;
    }
  }, [fontSettings]);

  // Bu oturumda anlık olarak canlı düşen arızaların kimlikleri
  const [sessionNewArrivalIds, setSessionNewArrivalIds] = useState<Set<string>>(new Set());

  const prevCountRef = useRef<number>(0);
  const prevSigRef = useRef<string>('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // 1. Firestore canlı dinleyicisi (Real-time snapshot)
  useEffect(() => {
    const markSync = () => {
      setLastSyncTime(
        new Date().toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    };

    const unsubArizalar = subscribeToArizalar(
      (data, newlyAddedItems = []) => {
        setIsOnline(true);
        markSync();

        // Eğer anlık yeni bir veya daha fazla arıza eklendiyse:
        // Yeni arıza bildirimini ekranın ortasında 20 saniye geri sayım modalıyla aç (sesli okuma kapalı)
        if (newlyAddedItems.length > 0) {
          const newest = newlyAddedItems[newlyAddedItems.length - 1];
          setNewArrivalAlert(newest);
          setAlertTriggerSeq((n) => n + 1);

          setSessionNewArrivalIds((prev) => {
            const next = new Set(prev);
            newlyAddedItems.forEach((it) => next.add(it.id));
            return next;
          });

          // En yeni kayıt en üste geldiği için otomatik olarak ekranı en başa sar
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
          }
        } else if (prevCountRef.current > 0 && data.length > prevCountRef.current) {
          const newest = data[0];
          if (newest) {
            setNewArrivalAlert(newest);
            setAlertTriggerSeq((n) => n + 1);
          }
        }

        // Eğer ekrandaki bildirimdeki arıza kapatıldıysa modalı hemen kapat
        setNewArrivalAlert((curr) => {
          if (!curr) return null;
          const updated = data.find((d) => d.id === curr.id);
          if (updated && isFaultClosed(updated)) {
            return null;
          }
          return updated || curr;
        });

        // Kapatılan arızaları en üstte tutma setinden derhal temizle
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
        setArizalar(data);
      },
      () => {
        setIsOnline(false);
      }
    );

    const unsubBakimOplari = subscribeToBakimOplari((ops) => {
      setBakimOplari(ops);
      markSync();
    });

    // Kota dostu Ekip Sohbeti dinleyicisi (yalnızca son 25 mesaj, periyodik sorgusuz)
    const unsubMesajlar = subscribeToMesajlar((msgs) => {
      setMessages(msgs);
    }, undefined, 25);

    // Tarayıcı ağ durumu dinleyicisi (sıfır Firestore okuması ile anlık bağlantı kontrolü)
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubArizalar();
      unsubBakimOplari();
      unsubMesajlar();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 2. TV Otomatik Kaydırma Mekanizması
  useEffect(() => {
    if (!isAutoScrollActive) return;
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
  }, [isAutoScrollActive]);

  // Manuel Yenileme
  const handleManualRefresh = async () => {
    try {
      const [freshData, freshOps, freshMsgs] = await Promise.all([
        fetchAllArizalarDirect(),
        fetchBakimOplariDirect().catch(() => null),
        fetchMesajlarDirect(25).catch(() => null),
      ]);
      setArizalar(freshData);
      if (freshOps) setBakimOplari(freshOps);
      if (freshMsgs) setMessages(freshMsgs);
      setLastSyncTime(
        new Date().toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      soundFx.playChime();
    } catch (err) {
      console.error(err);
    }
  };

  // 3. Sıralama Fonksiyonu: HER YENİ GELEN KESİNLİKLE EN ÜSTE GELECEK
  const getSortTimestamp = (a: Ariza): number => {
    // Canlı oturumda yeni düşen bir kayıt henüz kapatılmadıysa en üstte tut
    if (sessionNewArrivalIds.has(a.id) && !isFaultClosed(a)) {
      return Number.MAX_SAFE_INTEGER;
    }
    const d = parseFirestoreDate(a.createdAt);
    if (!d || isNaN(d.getTime())) {
      // Henüz server timestamp yazılmamış yeni kayıtları en üstte tutmak için şu anki zamanı ver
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
  const effectiveDate = useMemo(() => getEffectiveProductionDate(arizalar, new Date()), [arizalar, currentDayKey]);

  // Kullanıcı Kuralı: "durum kaplı ise ekranda gösterme zaten arıza kapatılmış"
  // Kapatılan arızalar (Kapalı, Kapatıldı, Tamamlandı, Çözüldü) açık arıza ekranında kesinlikle yer almaz.
  const { activeArizalar, devredenArizalar } = useMemo(() => {
    const active: Ariza[] = [];
    const devreden: Ariza[] = [];
    const closed: Ariza[] = [];
    const nowDate = new Date();

    arizalar.forEach((a) => {
      // 1. Kapalı, Kapatıldı, Çözüldü veya Tamamlandı ise doğrudan kapatılanlar listesine alınır
      if (isFaultClosed(a)) {
        closed.push(a);
        return;
      }

      // 2. Kullanıcı Kuralı: "müdahel olan makineleri üste taşı sarkanda olsa dahi"
      // Müdahale altındaki veya duraklatılan (çay molası vb.) makineler ana üst tabloda görünür kalır
      const stInfo = getArizaStatusInfo(a);
      if (stInfo.isUnderIntervention || stInfo.isPaused) {
        active.push(a);
        return;
      }

      // 3. Planlı Bakımlar (müdahalede olmayan açık planlı bakımlar) devreden/sarkan bölümüne alınır
      if (getJobTypeConfig(a.jobType).key === 'planli_bakim') {
        devreden.push(a);
        return;
      }

      // 4. 24:00 sonrası ertesi güne girildiğinde dünden kalan henüz çözülmemiş açık arızalar
      const isToday = isCreatedToday(a.createdAt, effectiveDate, nowDate);
      if (!isToday) {
        devreden.push(a);
        return;
      }

      // 5. Bugün açılmış ve henüz tamamlanmamış/kapatılmamış açık arızalar
      active.push(a);
    });

    // 1. Üst tablo sıralaması: Müdahale edilen makineler EN ÜSTTE, ardından duraklatılanlar, ardından en yeni gelenler
    active.sort((a, b) => {
      const infoA = getArizaStatusInfo(a);
      const infoB = getArizaStatusInfo(b);
      const rankA = infoA.isUnderIntervention ? 0 : infoA.isPaused ? 1 : 2;
      const rankB = infoB.isUnderIntervention ? 0 : infoB.isPaused ? 1 : 2;
      if (rankA !== rankB) {
        return rankA - rankB;
      }
      return getSortTimestamp(b) - getSortTimestamp(a);
    });

    // 2. Kullanıcı İstekleri:
    // - "devredeb aızaları tür,ne göre sıral sıralma 1 mek 2 elek 3 isg 4 tekrar eden 5 planlam gibi olsun sıralam"
    // - "devreden arızalada eğer müdahale varsa onu yukarı taşı"
    devreden.sort((a, b) => {
      // 1. Öncelik: Eğer arızaya müdahale varsa (MÜDAHALE durumundaysa) en yukarı taşınır
      const hasInterventionA = getArizaStatusInfo(a).isUnderIntervention;
      const hasInterventionB = getArizaStatusInfo(b).isUnderIntervention;

      if (hasInterventionA !== hasInterventionB) {
        return hasInterventionA ? -1 : 1;
      }

      // 2. Öncelik: Tür sıralaması (1: Mekanik, 2: Elektrik, 3: İSG, 4: Tekrar Eden, 5: Planlama, 6: Diğer)
      const rankA = getJobTypeSortRank(a.jobType);
      const rankB = getJobTypeSortRank(b.jobType);
      if (rankA !== rankB) {
        return rankA - rankB; // 1: Mekanik, 2: Elektrik, 3: İSG, 4: Tekrar Eden, 5: Planlama, 6: Diğer
      }

      // 3. Öncelik: Tarih/saat damgasına göre en yeni kayıtlar
      return getSortTimestamp(b) - getSortTimestamp(a);
    });

    return { activeArizalar: active, devredenArizalar: devreden, closedArizalar: closed };
  }, [arizalar, effectiveDate, sessionNewArrivalIds, currentDayKey]);

  // Sarkan / Devreden arızaları iş türüne göre grupla (1. Mekanik, 2. Elektrik, 3. İSG, 4. Tekrar Eden, 5. Planlı Bakım, 6. Diğer)
  const devredenGroups = useMemo(() => {
    const groupOrder: Record<string, { name: string; shortName: string; hex: string; textColor: string; rank: number }> = {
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


  // Sayaçlar (Fabrika TV Panosu) - Sadece açık arızalar sayılır, kapatılanlar kesinlikle hariçtir
  const allUnresolved = useMemo(
    () => arizalar.filter((a) => !isFaultClosed(a)),
    [arizalar]
  );
  const totalOpen = allUnresolved.length;

  const activeInterventionsCount = useMemo(
    () => allUnresolved.filter((a) => getArizaStatusInfo(a).isUnderIntervention).length,
    [allUnresolved]
  );

  const waitingPartsCount = useMemo(
    () => allUnresolved.filter((a) => getArizaStatusInfo(a).isWaitingParts).length,
    [allUnresolved]
  );

  // Bugün açık arızalar
  const todayCount = activeArizalar.length;

  // Önceki günlerden devreden / sarkan açık arızalar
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
      {/* ÜST MENÜ: Kompakt, köşeli, temel göstergeler */}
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
      />

      {/* ANA GÖVDE: SOLDA OPERATÖRLER (AŞAĞI DOĞRU), SAĞDA ARIZA TABLOSU */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <OperatorsSidebar
          bakimOplari={bakimOplari}
          activeFaults={allUnresolved}
          allArizalar={arizalar}
          messages={messages}
          onSelectAriza={(a) => setSelectedAriza(a)}
          fontSize={fontSettings.operatorFontSize}
          fontWeight={fontSettings.operatorFontWeight}
          messageFontSize={fontSettings.messageFontSize}
          backgroundColor={fontSettings.backgroundColor}
        />

        {/* ANA TABLO LİSTESİ: EXCEL GİBİ ÇİZGİLİ, EN GENİŞE GÖRE OTO UYARLANAN HİZALI SÜTUNLAR */}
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
              {/* EXCEL BAŞLIK SATIRI (Sabit Yapışkan, Çizgili Hücreler, Oto Genişlik + Max Açıklama) */}
              <thead style={thBgStyle} className="sticky top-0 z-20 shadow-md">
                <tr className={`uppercase text-[length:var(--ariza-head-fs)] font-bold leading-none ${lightBg ? 'text-black' : 'text-slate-200'}`}>
                  <th style={thBgStyle} className={`w-px border-y border-r first:border-l ${thBorderClass} px-2 py-1 text-left font-black tracking-wide whitespace-nowrap ${lightBg ? 'text-black' : 'text-amber-300'}`}>
                    DURUM
                  </th>
                  <th style={thBgStyle} className={`w-px border-y border-r first:border-l ${thBorderClass} px-2.5 py-1 text-left font-black tracking-tight whitespace-nowrap ${lightBg ? 'text-black' : 'text-white'}`}>
                    MAKİNE
                  </th>
                  <th style={thBgStyle} className={`w-full min-w-[140px] border-y border-r first:border-l ${thBorderClass} px-2 py-1 text-left font-black tracking-tight whitespace-nowrap ${lightBg ? 'text-black' : 'text-white'}`}>
                    İŞ AÇIKLAMASI
                  </th>
                  <th style={thBgStyle} className={`w-px border-y border-r first:border-l ${thBorderClass} px-2.5 py-1 text-left font-bold whitespace-nowrap`}>
                    ARIZA TÜRÜ
                  </th>
                  <th style={thBgStyle} className={`w-px border-y border-r first:border-l ${thBorderClass} px-2.5 py-1 text-left font-bold whitespace-nowrap`}>
                    ARIZAYI AÇAN
                  </th>
                  <th style={thBgStyle} className={`w-px border-y border-r first:border-l ${thBorderClass} px-2.5 py-1 text-left font-bold whitespace-nowrap`}>
                    BAKIMCILAR (ANA / YRD)
                  </th>
                  <th style={thBgStyle} className={`w-px border-y border-r first:border-l ${thBorderClass} px-2 py-1 text-left font-bold whitespace-nowrap`}>
                    AÇILMA SAATİ
                  </th>
                  <th style={thBgStyle} className={`w-px border-y border-r first:border-l ${thBorderClass} px-1 py-1 text-center font-bold text-[9px] whitespace-nowrap`}>
                    DETAY
                  </th>
                </tr>
              </thead>

              {/* TABLO GÖVDESİ */}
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
                {/* İş Türüne Göre Hızlı Grup Sayaçları */}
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
                <span className={`text-[9.5px] font-mono hidden sm:inline ${lightBg ? 'text-black/70' : 'text-slate-300'}`}>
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
                          {/* İş Türü Grup Başlık Satırı (Tıklanabilir Açılır/Kapanır) */}
                          <tr
                            onClick={() => toggleDevredenGroup(group.key)}
                            style={thBgStyle}
                            className="cursor-pointer select-none hover:brightness-95"
                          >
                            <td
                              colSpan={8}
                              className={`border-y-2 px-2.5 py-1 ${thBorderClass}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    style={{ backgroundColor: group.hex, color: group.textColor }}
                                    className="inline-flex items-center justify-center px-2 py-0.5 text-[length:var(--ariza-head-fs)] font-black uppercase tracking-wide border border-black/40 leading-tight"
                                  >
                                    {group.name}
                                  </span>
                                  <span className={`text-[length:var(--ariza-head-fs)] font-mono font-black ${lightBg ? 'text-black' : 'text-slate-200'}`}>
                                    ({group.items.length} KAYIT)
                                  </span>
                                </div>
                                <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase ${lightBg ? 'text-black/75' : 'text-slate-300'}`}>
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

                          {/* Grup Satırları */}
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
      </div>

      {/* YENİ GELEN ARIZA UYARI MODALI (Ekranın Ortasında 20 Saniye Geri Sayar ve Otomatik Kapanır) */}
      {newArrivalAlert && (() => {
        const alertJobCfg = getJobTypeConfig(newArrivalAlert.jobType);
        const { anaBakimci: alertAna, yardimciBakimcilar: alertYardimcilar } = getActiveTechnicians(newArrivalAlert);
        const progressPct = Math.max(0, Math.min(100, (alertRemainingSec / NEW_ARRIVAL_ALERT_SECONDS) * 100));

        return (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Yeni Arıza Bildirimi"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-xs"
          >
            <div className="w-full max-w-2xl bg-slate-950 border-4 border-red-600 shadow-[0_0_50px_rgba(220,38,38,0.55)] overflow-hidden flex flex-col">
              {/* Üst Alarm Başlığı + 20 Saniye Geri Sayım */}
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

              {/* 20 Saniye Geri Sayım İlerleme Çubuğu */}
              <div className="w-full h-2 bg-slate-900 overflow-hidden">
                <div
                  style={{ width: `${progressPct}%` }}
                  className="h-full bg-[#FFD700] transition-[width] duration-1000 ease-linear"
                />
              </div>

              {/* Arıza Bilgileri */}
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

                {/* İş Açıklaması */}
                <div className="bg-slate-900 border-l-4 border-red-500 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1">
                    İŞ AÇIKLAMASI
                  </div>
                  <div className="text-lg sm:text-xl font-black text-yellow-200 leading-snug break-words">
                    {newArrivalAlert.description || 'Açıklama girilmedi'}
                  </div>
                </div>

                {/* Meta Bilgiler */}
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

              {/* Alt Butonlar */}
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

      {/* YAZI BOYUTU & ANDROID TV ÖLÇEK AYARLARI MENÜSÜ (Ölçekten bağımsız net görünüm) */}
      {isSettingsOpen && (
        <FontSettingsMenu
          settings={fontSettings}
          onChange={setFontSettings}
          onReset={() => setFontSettings(getDefaultFontSettings())}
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
