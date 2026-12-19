import React, { useMemo } from 'react';
import { Wrench, Zap, Shield, User, Pause } from 'lucide-react';
import { Ariza, BakimOp, ChatMessage, Operator } from '../types';
import { getActiveTechnicians, getArizaStatusInfo, formatShortName } from '../utils/technicians';
import { getJobTypeConfig, getJobTypeSortRank, JobTypeConfig } from '../utils/jobColors';
import { formatElapsedTime } from '../utils/date';
import { isLightColor } from '../utils/theme';
import { TeamChatPanel } from './TeamChatPanel';

interface OperatorsSidebarProps {
  bakimOplari: BakimOp[];
  fallbackOperators?: Operator[];
  activeFaults: Ariza[];
  allArizalar: Ariza[];
  messages?: ChatMessage[];
  onSelectAriza: (ariza: Ariza) => void;
  fontSize?: number;
  fontWeight?: 'bold' | 'thin';
  messageFontSize?: number;
  backgroundColor?: string;
}

type DisciplineGroup = 'elektrik' | 'mekanik' | 'admin';

interface OperatorStatusItem {
  id: string;
  key: string;
  name: string;
  group: DisciplineGroup;
  isBusy: boolean;
  isPaused: boolean;
  interventionRole: 'ANA' | 'YRD' | null;
  activeArizalar: Ariza[];
  activeMachineName: string | null;
  activeJobConfig: JobTypeConfig | null;
}

function normalizeName(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function classifyDiscipline(discipline?: string, role?: string): DisciplineGroup {
  const normDisc = normalizeName(discipline || '');
  const normRole = normalizeName(role || '');

  if (normDisc.includes('elektrik') || normDisc.includes('elk') || normDisc.includes('otomasyon')) {
    return 'elektrik';
  }
  if (normDisc.includes('mekanik') || normDisc.includes('mek')) {
    return 'mekanik';
  }
  if (
    normDisc.includes('admin') ||
    normDisc.includes('yonetici') ||
    normRole === 'admin'
  ) {
    return 'admin';
  }
  return 'mekanik';
}

export const OperatorsSidebar: React.FC<OperatorsSidebarProps> = ({
  bakimOplari,
  fallbackOperators = [],
  activeFaults,
  allArizalar,
  messages = [],
  onSelectAriza,
  fontSize = 12,
  fontWeight = 'bold',
  messageFontSize = 12,
  backgroundColor = '#020617',
}) => {
  const isThin = fontWeight === 'thin';
  const lightBg = isLightColor(backgroundColor);
  const { elektrikList, mekanikList, adminList, totalOperators, busyCount } = useMemo(() => {
    const arizaById = new Map<string, Ariza>();
    allArizalar.forEach((a) => arizaById.set(a.id, a));

    // 1. arizalar koleksiyonunda aktif müdahalede veya duraklatılmış (mola) olan operatörleri haritala
    const busyFromFaults = new Map<
      string,
      { displayName: string; role: 'ANA' | 'YRD'; arizalar: Ariza[] }
    >();

    activeFaults.forEach((ariza) => {
      const statusInfo = getArizaStatusInfo(ariza);
      if (!statusInfo.isUnderIntervention && !statusInfo.isPaused) return;

      const { anaBakimci, yardimciBakimcilar } = getActiveTechnicians(ariza);

      if (anaBakimci && anaBakimci.trim()) {
        const key = normalizeName(anaBakimci);
        const existing = busyFromFaults.get(key);
        if (existing) {
          existing.role = 'ANA';
          if (!existing.arizalar.some((a) => a.id === ariza.id)) {
            existing.arizalar.push(ariza);
          }
        } else {
          busyFromFaults.set(key, {
            displayName: anaBakimci.trim(),
            role: 'ANA',
            arizalar: [ariza],
          });
        }
      }

      yardimciBakimcilar.forEach((helper) => {
        if (!helper || !helper.trim()) return;
        const key = normalizeName(helper);
        const existing = busyFromFaults.get(key);
        if (existing) {
          if (!existing.arizalar.some((a) => a.id === ariza.id)) {
            existing.arizalar.push(ariza);
          }
        } else {
          busyFromFaults.set(key, {
            displayName: helper.trim(),
            role: 'YRD',
            arizalar: [ariza],
          });
        }
      });
    });

    // 2. bakimOplari koleksiyonundan tekilleştirilmiş (isim bazlı) operatör listesi oluştur
    // (Aynı isimde mükerrer belge varsa op-* kimlikli belgeyi tercih et ve aktif müdahale bilgisini koru)
    const dedupMap = new Map<
      string,
      {
        id: string;
        key: string;
        name: string;
        group: DisciplineGroup;
        docActiveFaultId: string | null;
        docActiveFaultMachine: string | null;
        docActiveRole: string | null;
      }
    >();

    if (bakimOplari.length > 0) {
      // op-* ile başlayan belgeleri önce işle ki kanonik isim ve id korunsun
      const sortedDocs = [...bakimOplari].sort((a, b) => {
        const aIsCanonical = a.id.startsWith('op-') ? 0 : 1;
        const bIsCanonical = b.id.startsWith('op-') ? 0 : 1;
        if (aIsCanonical !== bIsCanonical) return aIsCanonical - bIsCanonical;
        return a.name.localeCompare(b.name, 'tr-TR');
      });

      sortedDocs.forEach((op) => {
        const cleanName = (op.name || '').trim();
        if (!cleanName) return;
        const key = normalizeName(cleanName);
        const group = classifyDiscipline(op.discipline, op.role);
        const existing = dedupMap.get(key);

        if (existing) {
          if (!existing.docActiveFaultId && op.activeFaultId) {
            existing.docActiveFaultId = op.activeFaultId;
          }
          if (!existing.docActiveFaultMachine && op.activeFaultMachine) {
            existing.docActiveFaultMachine = op.activeFaultMachine;
          }
          if (!existing.docActiveRole && op.activeRole) {
            existing.docActiveRole = op.activeRole;
          }
        } else {
          dedupMap.set(key, {
            id: op.id,
            key,
            name: cleanName,
            group,
            docActiveFaultId: op.activeFaultId || null,
            docActiveFaultMachine: op.activeFaultMachine || null,
            docActiveRole: op.activeRole || null,
          });
        }
      });
    } else if (fallbackOperators.length > 0) {
      fallbackOperators.forEach((op, idx) => {
        const cleanName = (op.name || '').trim();
        if (!cleanName) return;
        const key = normalizeName(cleanName);
        if (dedupMap.has(key)) return;
        dedupMap.set(key, {
          id: op.id || `op-${idx}`,
          key,
          name: cleanName,
          group: classifyDiscipline('', op.role),
          docActiveFaultId: null,
          docActiveFaultMachine: null,
          docActiveRole: null,
        });
      });
    }

    // 3. Her operatörün canlı müdahale durumunu (bakimOplari + arizalar birleşik) hesapla
    const elektrik: OperatorStatusItem[] = [];
    const mekanik: OperatorStatusItem[] = [];
    const admin: OperatorStatusItem[] = [];
    let activeBusyCount = 0;

    dedupMap.forEach((op) => {
      const faultEntry = busyFromFaults.get(op.key);
      const matchedArizalar: Ariza[] = faultEntry ? [...faultEntry.arizalar] : [];

      // bakimOplari belgesindeki activeFaultId'yi de canlı olarak ekle
      if (op.docActiveFaultId) {
        const linkedAriza = arizaById.get(op.docActiveFaultId);
        if (
          linkedAriza &&
          !getArizaStatusInfo(linkedAriza).isResolved &&
          !matchedArizalar.some((a) => a.id === linkedAriza.id)
        ) {
          matchedArizalar.push(linkedAriza);
        }
      }

      matchedArizalar.sort(
        (a, b) => getJobTypeSortRank(a.jobType) - getJobTypeSortRank(b.jobType)
      );

      const hasActiveInterventionFault = matchedArizalar.some(
        (a) => getArizaStatusInfo(a).isUnderIntervention
      );
      const hasPausedFault =
        !hasActiveInterventionFault &&
        matchedArizalar.length > 0 &&
        matchedArizalar.every((a) => getArizaStatusInfo(a).isPaused);

      const hasDocActiveMachine = Boolean(op.docActiveFaultId || op.docActiveFaultMachine);
      const isPaused = hasPausedFault;
      const isBusy = !isPaused && (matchedArizalar.length > 0 || hasDocActiveMachine);
      if (isBusy) activeBusyCount += 1;

      const primaryAriza = matchedArizalar[0] || null;
      const activeMachineName = primaryAriza?.machine || op.docActiveFaultMachine || null;
      const activeJobConfig = primaryAriza ? getJobTypeConfig(primaryAriza.jobType) : null;

      let interventionRole: 'ANA' | 'YRD' | null = null;
      if (isBusy || isPaused) {
        if (faultEntry?.role) {
          interventionRole = faultEntry.role;
        } else if (op.docActiveRole && normalizeName(op.docActiveRole).includes('help')) {
          interventionRole = 'YRD';
        } else if (op.docActiveRole && normalizeName(op.docActiveRole).includes('yard')) {
          interventionRole = 'YRD';
        } else {
          interventionRole = 'ANA';
        }
      }

      const item: OperatorStatusItem = {
        id: op.id,
        key: op.key,
        name: op.name,
        group: op.group,
        isBusy,
        isPaused,
        interventionRole,
        activeArizalar: matchedArizalar,
        activeMachineName,
        activeJobConfig,
      };

      if (op.group === 'elektrik') {
        elektrik.push(item);
      } else if (op.group === 'admin') {
        admin.push(item);
      } else {
        mekanik.push(item);
      }
    });

    // Her grubun içinde aktif müdahalede olanlar en üstte, sonra duraklatılanlar, sonra müsaitler
    const sortGroup = (a: OperatorStatusItem, b: OperatorStatusItem) => {
      const rankA = a.isBusy ? 0 : a.isPaused ? 1 : 2;
      const rankB = b.isBusy ? 0 : b.isPaused ? 1 : 2;
      if (rankA !== rankB) return rankA - rankB;
      return a.name.localeCompare(b.name, 'tr-TR');
    };

    elektrik.sort(sortGroup);
    mekanik.sort(sortGroup);
    admin.sort(sortGroup);

    return {
      elektrikList: elektrik,
      mekanikList: mekanik,
      adminList: admin,
      totalOperators: dedupMap.size,
      busyCount: activeBusyCount,
    };
  }, [bakimOplari, fallbackOperators, activeFaults, allArizalar]);

  const renderOperatorRow = (op: OperatorStatusItem, groupAccentHex: string) => {
    const primaryAriza = op.activeArizalar[0] || null;
    const extraCount = op.activeArizalar.length > 1 ? op.activeArizalar.length - 1 : 0;
    const elapsed = primaryAriza
      ? formatElapsedTime(primaryAriza.startedAt || primaryAriza.createdAt)
      : null;
    const indicatorHex = op.activeJobConfig?.hex || groupAccentHex;

    return (
      <div
        key={op.id}
        onClick={() => {
          if (primaryAriza) {
            onSelectAriza(primaryAriza);
          }
        }}
        title={
          op.activeMachineName
            ? `${op.name} • ${op.isPaused ? 'Duraklatıldı' : 'Müdahale'}: ${op.activeMachineName}${primaryAriza ? ' (Detay için tıklayın)' : ''}`
            : `${op.name} • Müsait`
        }
        className={`transition-all ${
          op.isBusy
            ? lightBg
              ? 'px-[0.55em] py-[0.35em] text-[length:var(--op-active-fs)] bg-slate-950/90 hover:bg-slate-900 cursor-pointer ring-1 ring-inset ring-black/40 opacity-100'
              : 'px-[0.55em] py-[0.35em] text-[length:var(--op-active-fs)] bg-black/45 hover:bg-black/60 cursor-pointer ring-1 ring-inset ring-cyan-400/40 opacity-100'
            : op.isPaused
            ? lightBg
              ? 'px-[0.55em] py-[0.3em] text-[length:var(--op-active-fs)] bg-black/5 hover:bg-black/10 cursor-pointer'
              : 'px-[0.55em] py-[0.3em] text-[length:var(--op-active-fs)] bg-black/25 hover:bg-black/40 cursor-pointer'
            : lightBg
            ? 'px-[0.45em] py-[0.15em] text-[length:var(--op-passive-fs)] bg-transparent opacity-45 hover:opacity-80'
            : 'px-[0.45em] py-[0.15em] text-[length:var(--op-passive-fs)] bg-transparent opacity-40 hover:opacity-75'
        }`}
      >
        {/* 1. Satır: Durum Noktası + Operatör Adı + Durum Rozeti */}
        <div className="flex items-center justify-between gap-1.5">
          <div className={`flex items-center min-w-0 ${op.isBusy || op.isPaused ? 'gap-1.5' : 'gap-1'} ${op.isPaused ? 'opacity-45' : ''}`}>
            {op.isBusy ? (
              <span className="relative flex h-[0.78em] w-[0.78em] shrink-0 text-[length:var(--op-active-fs)]">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-300 opacity-85" />
                <span className="relative inline-flex rounded-full h-full w-full bg-yellow-400 shadow-[0_0_8px_#facc15] animate-andon-blink" />
              </span>
            ) : op.isPaused ? (
              <User className={`w-[0.95em] h-[0.95em] text-[length:var(--op-active-fs)] shrink-0 ${lightBg ? 'text-black/60' : 'text-slate-400'}`} />
            ) : (
              <User className={`w-[0.95em] h-[0.95em] text-[length:var(--op-passive-fs)] shrink-0 ${lightBg ? 'text-black/60' : 'text-slate-400'}`} />
            )}
            <span
              className={`uppercase tracking-tight truncate leading-tight ${
                op.isBusy
                  ? `text-[length:var(--op-active-fs)] text-white ${isThin ? 'font-light' : 'font-black'}`
                  : op.isPaused
                  ? `text-[length:var(--op-active-fs)] ${lightBg ? 'text-black' : 'text-slate-300'} ${isThin ? 'font-light' : 'font-bold'}`
                  : `text-[length:var(--op-passive-fs)] ${lightBg ? 'text-black' : 'text-slate-300'} ${isThin ? 'font-extralight' : 'font-bold'}`
              }`}
            >
              {formatShortName(op.name)}
            </span>
          </div>

          {op.isBusy ? (
            <span
              style={{ backgroundColor: indicatorHex }}
              className={`shrink-0 text-black text-[length:var(--op-badge-fs)] uppercase px-1.5 py-0.5 tracking-wide leading-none shadow-xs ${
                isThin ? 'font-normal' : 'font-black'
              }`}
            >
              {op.interventionRole === 'YRD' ? 'YRD • MÜD' : 'MÜDAHALE'}
            </span>
          ) : op.isPaused ? (
            <span
              className={`shrink-0 inline-flex items-center gap-1 bg-black text-[#FFD700] border border-[#FFD700] text-[length:var(--op-badge-fs)] uppercase px-1.5 py-0.5 tracking-wide leading-none shadow-[0_0_8px_rgba(255,215,0,0.3)] ${
                isThin ? 'font-normal' : 'font-black'
              }`}
              title={primaryAriza?.breakReason ? `Duraklatıldı (${primaryAriza.breakReason})` : 'Duraklatıldı'}
            >
              <Pause className="w-[0.85em] h-[0.85em] shrink-0 fill-[#FFD700] text-[#FFD700]" />
              <span>{primaryAriza?.breakReason ? primaryAriza.breakReason : 'DURAKLATILDI'}</span>
            </span>
          ) : (
            <span
              className={`shrink-0 text-[length:var(--op-passive-badge-fs)] uppercase leading-none ${
                lightBg ? 'text-black/75' : 'text-slate-400'
              } ${isThin ? 'font-extralight' : 'font-semibold'}`}
            >
              MÜSAİT
            </span>
          )}
        </div>

        {/* 2. Satır: Müdahalede veya Duraklatıldı ise hangi makinede olduğu görünür (Duraklatıldıysa pasif/soluk) */}
        {(op.isBusy || op.isPaused) && op.activeMachineName && (
          <div className={`mt-1 pl-4 flex flex-col gap-0.5 ${op.isPaused ? 'opacity-40' : ''}`}>
            <div
              className={`text-[length:var(--op-machine-fs)] uppercase leading-tight truncate ${
                op.isPaused ? 'text-slate-400' : 'text-cyan-200'
              } ${isThin ? 'font-light' : 'font-extrabold'}`}
            >
              {op.activeMachineName}
            </div>
            {(primaryAriza?.description || primaryAriza?.jobType || primaryAriza?.breakReason || elapsed) && (
              <div className="flex items-center justify-between gap-1 text-[length:var(--op-sub-fs)] font-mono text-cyan-300/85 leading-tight">
                <span
                  className={`truncate font-sans ${op.isPaused ? 'text-slate-500' : 'text-slate-300'} ${
                    isThin ? 'font-extralight' : 'font-medium'
                  }`}
                >
                  {op.isPaused && primaryAriza?.breakReason
                    ? `${primaryAriza.breakReason} • ${primaryAriza.description || primaryAriza.jobType}`
                    : primaryAriza?.description || primaryAriza?.jobType || 'Aktif Müdahale'}
                </span>
                {elapsed && (
                  <span
                    className={`shrink-0 ${op.isPaused ? 'text-slate-500' : 'text-cyan-300'} ${
                      isThin ? 'font-light' : 'font-bold'
                    }`}
                  >
                    {elapsed.text}
                    {extraCount > 0 ? ` (+${extraCount})` : ''}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const elektrikBusy = elektrikList.filter((o) => o.isBusy).length;
  const mekanikBusy = mekanikList.filter((o) => o.isBusy).length;
  const adminBusy = adminList.filter((o) => o.isBusy).length;

  const sidebarStyle = {
    '--op-active-fs': `${fontSize}px`,
    '--op-passive-fs': `${Math.max(4, Math.round(fontSize * 0.78))}px`,
    '--op-machine-fs': `${Math.max(4, Math.round(fontSize * 0.9))}px`,
    '--op-sub-fs': `${Math.max(4, Math.round(fontSize * 0.78))}px`,
    '--op-badge-fs': `${Math.max(4, Math.round(fontSize * 0.72))}px`,
    '--op-passive-badge-fs': `${Math.max(4, Math.round(fontSize * 0.62))}px`,
    '--op-group-fs': `${Math.max(4, Math.round(fontSize * 0.88))}px`,
    width: `${Math.min(540, Math.max(110, Math.round(fontSize * 17)))}px`,
    backgroundColor,
  } as React.CSSProperties;

  return (
    <aside
      style={sidebarStyle}
      className={`max-w-[44vw] shrink-0 border-r-2 flex flex-col select-none overflow-hidden transition-[width,background-color] duration-150 ${
        lightBg ? 'border-black/25' : 'border-white/15'
      }`}
    >
      {/* Sol Panel Başlığı */}
      <div
        className={`border-b px-2.5 py-1.5 flex items-center justify-between gap-1 shrink-0 ${
          lightBg ? 'bg-black/10 border-black/25' : 'bg-black/30 border-white/15'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Wrench className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-black' : 'text-cyan-400'}`} />
          <span
            className={`text-[11px] font-black uppercase tracking-wide truncate ${
              lightBg ? 'text-black' : 'text-white'
            }`}
          >
            BAKIM OPLARI
          </span>
        </div>
        <span
          className={`px-1.5 py-0.5 text-[10px] font-mono font-black border shrink-0 ${
            busyCount > 0
              ? 'bg-cyan-950 text-cyan-300 border-cyan-400/70'
              : lightBg
              ? 'bg-black/10 text-black border-black/25'
              : 'bg-black/40 text-slate-300 border-white/15'
          }`}
          title="Müdahaledeki Operatör / Toplam Operatör"
        >
          {busyCount}/{totalOperators} MÜD
        </span>
      </div>

      {/* Veritabanı bakimOplari Disiplinine Göre Gruplanmış Aşağı Doğru Liste */}
      <div className="shrink-0 max-h-[58%] overflow-y-auto">
        {totalOperators === 0 ? (
          <div className={`p-3 text-center text-[10px] font-bold uppercase ${lightBg ? 'text-black/60' : 'text-slate-400'}`}>
            Operatör verisi yükleniyor...
          </div>
        ) : (
          <>
            {/* 1. ELEKTRİK GRUBU */}
            <div className={`border-b-2 ${lightBg ? 'border-black/20' : 'border-white/15'}`}>
              <div className="bg-[#FFFF00] text-black px-2.5 py-1 flex items-center justify-between gap-1 border-y border-black/40 sticky top-0 z-10">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Zap className="w-[1em] h-[1em] text-[length:var(--op-group-fs)] shrink-0 fill-black" />
                  <span className={`text-[length:var(--op-group-fs)] uppercase tracking-wide truncate leading-tight ${isThin ? 'font-normal' : 'font-black'}`}>
                    ELEKTRİK ({elektrikList.length})
                  </span>
                </div>
                {elektrikBusy > 0 && (
                  <span className={`bg-black text-[#FFFF00] text-[length:var(--op-badge-fs)] font-mono px-1.5 py-0.5 leading-none shrink-0 ${isThin ? 'font-normal' : 'font-black'}`}>
                    {elektrikBusy} MÜD
                  </span>
                )}
              </div>

              <div className={`divide-y ${lightBg ? 'divide-black/15' : 'divide-white/10'}`}>
                {elektrikList.length === 0 ? (
                  <div className={`px-2.5 py-2 text-[length:var(--op-passive-fs)] font-bold text-center ${lightBg ? 'text-black/60' : 'text-slate-400'}`}>
                    Kayıtlı elektrik operatörü yok
                  </div>
                ) : (
                  elektrikList.map((op) => renderOperatorRow(op, '#FFFF00'))
                )}
              </div>
            </div>

            {/* 2. MEKANİK GRUBU */}
            <div className={`border-b-2 ${lightBg ? 'border-black/20' : 'border-white/15'}`}>
              <div className="bg-[#00FFFF] text-black px-2.5 py-1 flex items-center justify-between gap-1 border-y border-black/40 sticky top-0 z-10">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Wrench className="w-[1em] h-[1em] text-[length:var(--op-group-fs)] shrink-0" />
                  <span className={`text-[length:var(--op-group-fs)] uppercase tracking-wide truncate leading-tight ${isThin ? 'font-normal' : 'font-black'}`}>
                    MEKANİK ({mekanikList.length})
                  </span>
                </div>
                {mekanikBusy > 0 && (
                  <span className={`bg-black text-[#00FFFF] text-[length:var(--op-badge-fs)] font-mono px-1.5 py-0.5 leading-none shrink-0 ${isThin ? 'font-normal' : 'font-black'}`}>
                    {mekanikBusy} MÜD
                  </span>
                )}
              </div>

              <div className={`divide-y ${lightBg ? 'divide-black/15' : 'divide-white/10'}`}>
                {mekanikList.length === 0 ? (
                  <div className={`px-2.5 py-2 text-[length:var(--op-passive-fs)] font-bold text-center ${lightBg ? 'text-black/60' : 'text-slate-400'}`}>
                    Kayıtlı mekanik operatörü yok
                  </div>
                ) : (
                  mekanikList.map((op) => renderOperatorRow(op, '#00FFFF'))
                )}
              </div>
            </div>

            {/* 3. YÖNETİCİ / ADMİN GRUBU */}
            {adminList.length > 0 && (
              <div className={`border-b-2 ${lightBg ? 'border-black/20' : 'border-white/15'}`}>
                <div className="bg-slate-800 text-slate-100 px-2.5 py-1 flex items-center justify-between gap-1 border-y border-slate-700 sticky top-0 z-10">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Shield className="w-[1em] h-[1em] text-[length:var(--op-group-fs)] text-amber-400 shrink-0" />
                    <span className={`text-[length:var(--op-group-fs)] uppercase tracking-wide truncate leading-tight ${isThin ? 'font-normal' : 'font-black'}`}>
                      YÖNETİCİ ({adminList.length})
                    </span>
                  </div>
                  {adminBusy > 0 && (
                    <span className={`bg-amber-400 text-black text-[length:var(--op-badge-fs)] font-mono px-1.5 py-0.5 leading-none shrink-0 ${isThin ? 'font-normal' : 'font-black'}`}>
                      {adminBusy} MÜD
                    </span>
                  )}
                </div>

                <div className={`divide-y ${lightBg ? 'divide-black/15' : 'divide-white/10'}`}>
                  {adminList.map((op) => renderOperatorRow(op, '#f59e0b'))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Alt Boş Alanda Ekip Sohbeti (Sistem İçi Mesajlar) */}
      <TeamChatPanel
        messages={messages}
        allArizalar={allArizalar}
        onSelectAriza={onSelectAriza}
        fontSize={messageFontSize}
        backgroundColor={backgroundColor}
      />

      {/* Alt Özet Çubuğu */}
      <div
        className={`border-t px-2.5 py-1 flex items-center justify-between text-[9.5px] font-bold uppercase shrink-0 ${
          lightBg ? 'bg-black/10 border-black/25 text-black' : 'bg-black/30 border-white/15'
        }`}
      >
        <span className={lightBg ? 'text-black' : 'text-[#FFFF00]'}>ELK: {elektrikList.length}</span>
        <span className={lightBg ? 'text-black' : 'text-[#00FFFF]'}>MEK: {mekanikList.length}</span>
        <span className={lightBg ? 'text-emerald-900' : 'text-emerald-400'}>MÜD: {busyCount}</span>
      </div>
    </aside>
  );
};
