import React, { useEffect, useMemo, useState } from 'react';
import { Wrench, Zap, Shield } from 'lucide-react';
import { Ariza, BakimOp, ChatMessage, ChatStyle, Operator, OperatorCardStyle } from '../types';
import { getActiveTechnicians, getArizaStatusInfo, formatShortName } from '../utils/technicians';
import { getJobTypeConfig, getJobTypeSortRank, JobTypeConfig } from '../utils/jobColors';
import { parseFirestoreDate } from '../utils/date';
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
  durationFontSize?: number;
  cardStyle?: OperatorCardStyle;
  messageFontSize?: number;
  sidebarWidthPercent?: number;
  chatStyle?: ChatStyle;
  backgroundColor?: string;
  panelBgColor?: string;
  panelTextColor?: string;
  chatBgColor?: string;
  chatCardBgColor?: string;
  chatTextColor?: string;
  hideChat?: boolean;
  fullScreenMode?: boolean;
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
  docUpdatedAt: any;
}

type StatusTone = 'emerald' | 'cyan' | 'amber' | 'orange';

interface OperatorStatusBadgeInfo {
  symbol: string;
  label: string;
  durationLabel: string;
  tone: StatusTone;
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

function getHelperJoinedAt(ariza: Ariza, opName: string, opKey: string): any {
  const map = ariza.helperJoinedAt;
  if (!map || typeof map !== 'object') return null;
  if (map[opName]) return map[opName];
  const trimmed = opName.trim();
  if (map[trimmed]) return map[trimmed];
  for (const [k, v] of Object.entries(map)) {
    if (v && normalizeName(k) === opKey) {
      return v;
    }
  }
  return null;
}

function getOperatorStartTimestamp(op: OperatorStatusItem, primaryAriza: Ariza | null): any {
  if (op.isPaused) {
    return (
      primaryAriza?.breakPausedAt ||
      primaryAriza?.activeStartedAt ||
      primaryAriza?.startedAt ||
      primaryAriza?.createdAt ||
      op.docUpdatedAt ||
      null
    );
  }
  if (op.interventionRole === 'YRD') {
    const joinedAt = primaryAriza ? getHelperJoinedAt(primaryAriza, op.name, op.key) : null;
    return (
      joinedAt ||
      primaryAriza?.activeStartedAt ||
      primaryAriza?.startedAt ||
      primaryAriza?.createdAt ||
      op.docUpdatedAt ||
      null
    );
  }
  return (
    primaryAriza?.activeStartedAt ||
    primaryAriza?.startedAt ||
    primaryAriza?.createdAt ||
    op.docUpdatedAt ||
    null
  );
}

interface DurationPart {
  value: string;
  unit: string;
}

function getOperatorDurationParts(startVal: any, referenceNow: Date): DurationPart[] {
  const d = parseFirestoreDate(startVal);
  if (!d) return [];
  const diffMs = Math.max(0, referenceNow.getTime() - d.getTime());
  const diffMinutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(diffMinutes / 60);
  const minutes = diffMinutes % 60;
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return [
      { value: String(days), unit: 'g' },
      { value: String(hours % 24), unit: 's' },
    ];
  }
  if (hours > 0) {
    return [
      { value: String(hours), unit: 's' },
      { value: String(minutes), unit: 'dk' },
    ];
  }
  return [{ value: String(Math.max(1, minutes)), unit: 'dk' }];
}

function formatOperatorDurationText(parts: DurationPart[]): string {
  if (parts.length === 0) return '—';
  return parts.map((p) => `${p.value}${p.unit === 'dk' && parts.length === 1 ? ' dk' : p.unit}`).join(' ');
}

function getOperatorStatusBadge(
  op: OperatorStatusItem,
  primaryAriza: Ariza | null
): OperatorStatusBadgeInfo {
  if (op.isPaused) {
    const normReason = normalizeName(primaryAriza?.breakReason || '');
    if (normReason.includes('cay')) {
      return {
        symbol: '⏸',
        label: 'ÇAYDA · DURAKLATTI',
        durationLabel: 'MOLA SÜRESİ',
        tone: 'amber',
      };
    }
    if (normReason.includes('yemek')) {
      return {
        symbol: '⏸',
        label: 'YEMEKTE · DURAKLATTI',
        durationLabel: 'MOLA SÜRESİ',
        tone: 'orange',
      };
    }
    return {
      symbol: '⏸',
      label: 'DURAKLATTI',
      durationLabel: 'MOLA SÜRESİ',
      tone: 'amber',
    };
  }

  if (op.interventionRole === 'YRD') {
    return {
      symbol: '●',
      label: 'YARDIMCI ÇALIŞIYOR',
      durationLabel: 'ÇALIŞMA SÜRESİ',
      tone: 'cyan',
    };
  }

  return {
    symbol: '●',
    label: 'BURADA ÇALIŞIYOR',
    durationLabel: 'ÇALIŞMA SÜRESİ',
    tone: 'emerald',
  };
}

function getToneClasses(tone: StatusTone, lightBg: boolean) {
  if (lightBg) {
    switch (tone) {
      case 'emerald':
        return {
          card: 'bg-emerald-50/95 hover:bg-emerald-100/90 border-emerald-600/45',
          badge: 'bg-emerald-700 text-white border-emerald-800/40',
          machine: 'text-slate-900',
          desc: 'text-slate-800',
          durationWrap: 'bg-slate-950 px-2.5 py-1 rounded',
          duration: 'text-[#FFFF00]',
          durationLabel: 'text-emerald-900/75',
          divider: 'border-emerald-700/20',
        };
      case 'cyan':
        return {
          card: 'bg-cyan-50/95 hover:bg-cyan-100/90 border-cyan-600/45',
          badge: 'bg-cyan-700 text-white border-cyan-800/40',
          machine: 'text-slate-900',
          desc: 'text-slate-800',
          durationWrap: 'bg-slate-950 px-2.5 py-1 rounded',
          duration: 'text-[#FFFF00]',
          durationLabel: 'text-cyan-900/75',
          divider: 'border-cyan-700/20',
        };
      case 'orange':
        return {
          card: 'bg-orange-50/95 hover:bg-orange-100/90 border-orange-600/45',
          badge: 'bg-orange-700 text-white border-orange-800/40',
          machine: 'text-slate-900',
          desc: 'text-slate-800',
          durationWrap: 'bg-slate-950 px-2.5 py-1 rounded',
          duration: 'text-[#FFFF00]',
          durationLabel: 'text-orange-900/75',
          divider: 'border-orange-700/20',
        };
      case 'amber':
      default:
        return {
          card: 'bg-amber-50/95 hover:bg-amber-100/90 border-amber-600/45',
          badge: 'bg-amber-600 text-white border-amber-700/40',
          machine: 'text-slate-900',
          desc: 'text-slate-800',
          durationWrap: 'bg-slate-950 px-2.5 py-1 rounded',
          duration: 'text-[#FFFF00]',
          durationLabel: 'text-amber-900/75',
          divider: 'border-amber-700/20',
        };
    }
  }

  switch (tone) {
    case 'emerald':
      return {
        card: 'bg-emerald-950/40 hover:bg-emerald-950/60 border-emerald-400/45',
        badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
        machine: 'text-emerald-100',
        desc: 'text-slate-100',
        durationWrap: '',
        duration: 'text-[#FFFF00]',
        durationLabel: 'text-emerald-200/75',
        divider: 'border-emerald-400/20',
      };
    case 'cyan':
      return {
        card: 'bg-cyan-950/40 hover:bg-cyan-950/60 border-cyan-400/45',
        badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50',
        machine: 'text-cyan-100',
        desc: 'text-slate-100',
        durationWrap: '',
        duration: 'text-[#FFFF00]',
        durationLabel: 'text-cyan-200/75',
        divider: 'border-cyan-400/20',
      };
    case 'orange':
      return {
        card: 'bg-orange-950/35 hover:bg-orange-950/55 border-orange-400/45',
        badge: 'bg-orange-500/20 text-orange-200 border-orange-400/55',
        machine: 'text-orange-100',
        desc: 'text-slate-100',
        durationWrap: '',
        duration: 'text-[#FFFF00]',
        durationLabel: 'text-orange-200/75',
        divider: 'border-orange-400/20',
      };
    case 'amber':
    default:
      return {
        card: 'bg-amber-950/35 hover:bg-amber-950/55 border-amber-400/45',
        badge: 'bg-amber-500/20 text-amber-200 border-amber-400/55',
        machine: 'text-amber-100',
        desc: 'text-slate-100',
        durationWrap: '',
        duration: 'text-[#FFFF00]',
        durationLabel: 'text-amber-200/75',
        divider: 'border-amber-400/20',
      };
  }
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
  durationFontSize,
  cardStyle = 'row',
  messageFontSize = 12,
  sidebarWidthPercent,
  chatStyle = 'classic',
  backgroundColor = '#020617',
  panelBgColor,
  panelTextColor,
  chatBgColor,
  chatCardBgColor,
  chatTextColor,
  hideChat = false,
  fullScreenMode = false,
}) => {
  const isThin = fontWeight === 'thin';
  const effectiveBg = panelBgColor || backgroundColor;
  const lightBg = isLightColor(effectiveBg);
  const effectiveText = panelTextColor || (lightBg ? '#0F172A' : '#F1F5F9');
  const effectiveDurationFontSize = durationFontSize ?? (fullScreenMode ? 40 : 18);

  // Süreleri her 30 saniyede bir canlı yenile
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);
  const nowDate = useMemo(() => new Date(nowTick), [nowTick]);

  const { elektrikList, mekanikList, adminList, totalOperators, busyCount, pausedCount } = useMemo(() => {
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
        docUpdatedAt: any;
      }
    >();

    if (bakimOplari.length > 0) {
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
          if (!existing.docUpdatedAt && op.updatedAt) {
            existing.docUpdatedAt = op.updatedAt;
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
            docUpdatedAt: op.updatedAt || null,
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
          docUpdatedAt: null,
        });
      });
    }

    // 3. Her operatörün canlı müdahale durumunu (bakimOplari + arizalar birleşik) hesapla
    const elektrik: OperatorStatusItem[] = [];
    const mekanik: OperatorStatusItem[] = [];
    const admin: OperatorStatusItem[] = [];
    let activeBusyCount = 0;
    let activePausedCount = 0;

    dedupMap.forEach((op) => {
      const faultEntry = busyFromFaults.get(op.key);
      const matchedArizalar: Ariza[] = faultEntry ? [...faultEntry.arizalar] : [];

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
      if (isPaused) activePausedCount += 1;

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
        docUpdatedAt: op.docUpdatedAt,
      };

      if (op.group === 'elektrik') {
        elektrik.push(item);
      } else if (op.group === 'admin') {
        admin.push(item);
      } else {
        mekanik.push(item);
      }
    });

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
      pausedCount: activePausedCount,
    };
  }, [bakimOplari, fallbackOperators, activeFaults, allArizalar]);

  const renderDurationValue = (parts: DurationPart[], tone: ReturnType<typeof getToneClasses>) => (
    <span
      style={{ fontSize: 'var(--op-duration-fs)' }}
      className={`inline-flex items-baseline gap-1.5 font-mono tabular-nums leading-none tracking-tight whitespace-nowrap shrink-0 ${
        isThin ? 'font-semibold' : 'font-black'
      } ${tone.durationWrap} ${tone.duration}`}
    >
      {parts.length === 0 ? (
        <span>—</span>
      ) : (
        parts.map((part, idx) => (
          <span key={idx} className="inline-flex items-baseline">
            <span>{part.value}</span>
            <span className="text-[0.52em] font-extrabold ml-[0.12em] opacity-90">
              {part.unit}
            </span>
          </span>
        ))
      )}
    </span>
  );

  const renderActiveOperatorCard = (op: OperatorStatusItem) => {
    const primaryAriza = op.activeArizalar[0] || null;
    const extraCount = op.activeArizalar.length > 1 ? op.activeArizalar.length - 1 : 0;
    const badge = getOperatorStatusBadge(op, primaryAriza);
    const tone = getToneClasses(badge.tone, lightBg);
    const startTs = getOperatorStartTimestamp(op, primaryAriza);
    const durationParts = getOperatorDurationParts(startTs, nowDate);
    const durationText = formatOperatorDurationText(durationParts);
    const displayName = fullScreenMode ? op.name : formatShortName(op.name);
    const displayMachine = op.activeMachineName || 'MAKİNE BELİRTİLMEDİ';
    const requestedWork = (primaryAriza?.description || primaryAriza?.jobType || '').trim();
    const isGridLayout = cardStyle === 'grid';

    const handleCardClick = () => {
      if (primaryAriza) {
        onSelectAriza(primaryAriza);
      }
    };

    const tooltip = `${op.name} • ${badge.label} • ${displayMachine}${
      requestedWork ? ` • ${requestedWork}` : ''
    } • ${durationText}${primaryAriza ? ' (Detay için tıklayın)' : ''}`;

    if (isGridLayout) {
      return (
        <button
          key={op.id}
          type="button"
          onClick={handleCardClick}
          title={tooltip}
          className={`w-full text-left rounded-lg border transition-colors duration-150 flex flex-col justify-between ${
            fullScreenMode ? 'p-4 gap-3' : 'p-2.5 gap-2'
          } ${primaryAriza ? 'cursor-pointer' : 'cursor-default'} ${tone.card}`}
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span
                style={{ color: effectiveText }}
                className={`text-[length:var(--op-active-fs)] uppercase tracking-tight leading-tight truncate ${
                  isThin ? 'font-light' : 'font-black'
                }`}
              >
                {displayName}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 border text-[length:var(--op-badge-fs)] uppercase tracking-wide leading-tight whitespace-nowrap shrink-0 ${
                  isThin ? 'font-medium' : 'font-black'
                } ${tone.badge}`}
              >
                <span aria-hidden="true">{badge.symbol}</span>
                <span>{badge.label}</span>
              </span>
            </div>

            <div
              className={`text-[length:var(--op-machine-fs)] uppercase tracking-tight leading-snug break-words ${
                isThin ? 'font-normal' : 'font-extrabold'
              } ${tone.machine}`}
            >
              {displayMachine}
              {extraCount > 0 ? ` (+${extraCount})` : ''}
            </div>

            {requestedWork && (
              <div
                className={`text-[length:var(--op-desc-fs)] leading-snug line-clamp-2 break-words opacity-90 ${
                  isThin ? 'font-light' : 'font-semibold'
                } ${tone.desc}`}
              >
                {requestedWork}
              </div>
            )}
          </div>

          <div
            className={`pt-2.5 border-t flex items-end justify-between gap-2 ${tone.divider}`}
          >
            <span
              className={`text-[length:var(--op-dur-label-fs)] uppercase tracking-wider leading-tight ${
                isThin ? 'font-medium' : 'font-bold'
              } ${tone.durationLabel}`}
            >
              {badge.durationLabel}
            </span>
            {renderDurationValue(durationParts, tone)}
          </div>
        </button>
      );
    }

    // Varsayılan 'row' (Geniş Satır) yerleşimi: Solda Operatör + Makine, Ortada İstenen İş, Sağda #FFFF00 DEV SÜRE
    return (
      <button
        key={op.id}
        type="button"
        onClick={handleCardClick}
        title={tooltip}
        className={`w-full text-left rounded-lg border transition-colors duration-150 flex items-center justify-between ${
          fullScreenMode ? 'px-4 py-3.5 gap-4' : 'px-2.5 py-2 gap-2.5'
        } ${primaryAriza ? 'cursor-pointer' : 'cursor-default'} ${tone.card}`}
      >
        <div
          className={`min-w-0 flex flex-col gap-1.5 ${
            fullScreenMode && requestedWork ? 'shrink-0 w-[34%] max-w-[360px]' : 'flex-1'
          }`}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span
              style={{ color: effectiveText }}
              className={`text-[length:var(--op-active-fs)] uppercase tracking-tight leading-tight truncate ${
                isThin ? 'font-light' : 'font-black'
              }`}
            >
              {displayName}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 border text-[length:var(--op-badge-fs)] uppercase tracking-wide leading-tight whitespace-nowrap shrink-0 ${
                isThin ? 'font-medium' : 'font-black'
              } ${tone.badge}`}
            >
              <span aria-hidden="true">{badge.symbol}</span>
              <span>{badge.label}</span>
            </span>
          </div>

          <div
            className={`text-[length:var(--op-machine-fs)] uppercase tracking-tight leading-tight truncate ${
              isThin ? 'font-normal' : 'font-extrabold'
            } ${tone.machine}`}
          >
            {displayMachine}
            {extraCount > 0 ? ` (+${extraCount})` : ''}
          </div>

          {!fullScreenMode && requestedWork && (
            <div
              className={`text-[length:var(--op-desc-fs)] leading-tight truncate opacity-85 ${
                isThin ? 'font-light' : 'font-medium'
              } ${tone.desc}`}
            >
              {requestedWork}
            </div>
          )}
        </div>

        {/* Orta Bölüm: İstenen İş (2. monitör geniş satırda orta boşluğu doldurur) */}
        {fullScreenMode && requestedWork && (
          <div
            className={`flex-1 min-w-0 px-4 border-l flex flex-col justify-center gap-1 ${tone.divider}`}
          >
            <span
              className={`text-[10px] font-bold uppercase tracking-wider leading-none opacity-65 ${tone.durationLabel}`}
            >
              İSTENEN İŞ
            </span>
            <div
              className={`text-[length:var(--op-desc-fs)] leading-snug line-clamp-2 break-words ${
                isThin ? 'font-light' : 'font-bold'
              } ${tone.desc}`}
            >
              {requestedWork}
            </div>
          </div>
        )}

        <div
          className={`shrink-0 text-right flex flex-col items-end justify-center border-l ${
            fullScreenMode ? 'pl-4' : 'pl-2.5'
          } ${tone.divider}`}
        >
          {renderDurationValue(durationParts, tone)}
          <span
            className={`text-[length:var(--op-dur-label-fs)] uppercase tracking-wider leading-none mt-1 whitespace-nowrap ${
              isThin ? 'font-medium' : 'font-bold'
            } ${tone.durationLabel}`}
          >
            {badge.durationLabel}
          </span>
        </div>
      </button>
    );
  };

  const renderGroupContent = (list: OperatorStatusItem[], emptyLabel: string) => {
    if (list.length === 0) {
      return (
        <div className="px-3 py-2.5 text-[length:var(--op-passive-fs)] font-bold text-center opacity-65">
          {emptyLabel}
        </div>
      );
    }

    const activeOps = list.filter((o) => o.isBusy || o.isPaused);
    const availableOps = list.filter((o) => !o.isBusy && !o.isPaused);

    return (
      <div className={fullScreenMode ? 'p-3 space-y-2.5' : 'p-2 space-y-2'}>
        {/* 1. Aktif Müdahalede / Duraklatılmış Büyük Kartlar */}
        {activeOps.length > 0 && (
          <div
            className={
              cardStyle === 'grid'
                ? fullScreenMode
                  ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                  : 'grid grid-cols-1 gap-2'
                : 'flex flex-col gap-2'
            }
          >
            {activeOps.map((op) => renderActiveOperatorCard(op))}
          </div>
        )}

        {/* 2. Müsait Operatörler — Yer Kaplamayan Kompakt Yatay Şerit */}
        {availableOps.length > 0 && (
          <div
            className={`${
              activeOps.length > 0
                ? `pt-2 border-t ${lightBg ? 'border-black/15' : 'border-white/10'}`
                : ''
            }`}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span
                style={{ color: effectiveText }}
                className="text-[10px] font-black uppercase tracking-wider opacity-60 shrink-0"
              >
                MÜSAİT ({availableOps.length})
              </span>
              {availableOps.map((op) => (
                <span
                  key={op.id}
                  title={`${op.name} • Müsait`}
                  style={{ color: effectiveText }}
                  className={`inline-flex items-center px-2 py-0.5 rounded border text-[length:var(--op-passive-fs)] uppercase tracking-tight leading-tight opacity-80 ${
                    lightBg
                      ? 'bg-black/[0.04] border-black/15'
                      : 'bg-white/[0.04] border-white/15'
                  } ${isThin ? 'font-light' : 'font-bold'}`}
                >
                  {fullScreenMode ? op.name : formatShortName(op.name)}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const elektrikBusy = elektrikList.filter((o) => o.isBusy).length;
  const mekanikBusy = mekanikList.filter((o) => o.isBusy).length;
  const adminBusy = adminList.filter((o) => o.isBusy).length;

  const sidebarStyle: React.CSSProperties & Record<string, string | number | undefined> = {
    '--op-active-fs': `${fontSize}px`,
    '--op-passive-fs': `${Math.max(9, Math.round(fontSize * (fullScreenMode ? 0.8 : 0.82)))}px`,
    '--op-machine-fs': `${Math.max(10, Math.round(fontSize * (fullScreenMode ? 1.15 : 0.98)))}px`,
    '--op-desc-fs': `${Math.max(10, Math.round(fontSize * (fullScreenMode ? 0.96 : 0.82)))}px`,
    '--op-badge-fs': `${Math.max(9, Math.round(fontSize * (fullScreenMode ? 0.68 : 0.72)))}px`,
    '--op-group-fs': `${Math.max(10, Math.round(fontSize * 0.9))}px`,
    '--op-duration-fs': `${effectiveDurationFontSize}px`,
    '--op-dur-label-fs': `${Math.max(9, Math.min(13, Math.round(effectiveDurationFontSize * 0.27)))}px`,
    backgroundColor: effectiveBg,
    color: effectiveText,
    ...(fullScreenMode
      ? {}
      : sidebarWidthPercent !== undefined
      ? {
          width: `${Math.min(62, Math.max(15, sidebarWidthPercent))}vw`,
          minWidth: '200px',
        }
      : { width: `${Math.min(540, Math.max(190, Math.round(fontSize * 19)))}px` }),
  };

  return (
    <aside
      style={sidebarStyle}
      className={`${
        fullScreenMode
          ? 'w-full h-full flex-1 min-h-0 flex flex-col select-none overflow-hidden transition-colors duration-150'
          : 'max-w-[62vw] shrink-0 border-r-2 flex flex-col select-none overflow-hidden transition-[width,background-color] duration-150'
      } ${lightBg ? 'border-black/25' : 'border-white/15'}`}
    >
      {/* Sol Panel Başlığı */}
      <div
        className={`border-b px-3 py-1.5 flex items-center justify-between gap-2 shrink-0 ${
          lightBg ? 'bg-black/10 border-black/25' : 'bg-black/30 border-white/15'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Wrench className={`w-4 h-4 shrink-0 ${lightBg ? 'text-black' : 'text-cyan-400'}`} />
          <span
            style={{ color: effectiveText }}
            className={`${
              fullScreenMode ? 'text-[length:var(--op-group-fs)]' : 'text-[11px]'
            } font-black uppercase tracking-wide truncate`}
          >
            BAKIM OPLARI
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {pausedCount > 0 && (
            <span
              className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-black border ${
                lightBg
                  ? 'bg-amber-100 text-amber-900 border-amber-600/50'
                  : 'bg-amber-950/80 text-amber-300 border-amber-400/60'
              }`}
              title="Molada / Duraklatılmış Operatör Sayısı"
            >
              {pausedCount} MOLA
            </span>
          )}
          <span
            className={`px-2 py-0.5 text-[10px] font-mono tabular-nums font-black border shrink-0 ${
              busyCount > 0
                ? 'bg-emerald-950 text-emerald-300 border-emerald-400/70'
                : lightBg
                ? 'bg-black/10 text-black border-black/25'
                : 'bg-black/40 text-slate-300 border-white/15'
            }`}
            title="Müdahaledeki Operatör / Toplam Operatör"
          >
            {busyCount}/{totalOperators} MÜD
          </span>
        </div>
      </div>

      {/* Veritabanı bakimOplari Disiplinine Göre Gruplanmış Aşağı Doğru Liste */}
      <div
        className={
          hideChat || fullScreenMode
            ? 'flex-1 min-h-0 overflow-y-auto'
            : 'shrink-0 max-h-[58%] overflow-y-auto'
        }
      >
        {totalOperators === 0 ? (
          <div
            style={{ color: effectiveText }}
            className="p-4 text-center text-xs font-bold uppercase opacity-65"
          >
            Operatör verisi yükleniyor...
          </div>
        ) : (
          <>
            {/* 1. ELEKTRİK GRUBU */}
            <div className={`border-b-2 ${lightBg ? 'border-black/20' : 'border-white/15'}`}>
              <div className="bg-[#FFFF00] text-black px-3 py-1 flex items-center justify-between gap-1 border-y border-black/40 sticky top-0 z-10">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Zap className="w-[1em] h-[1em] text-[length:var(--op-group-fs)] shrink-0 fill-black" />
                  <span
                    className={`text-[length:var(--op-group-fs)] uppercase tracking-wide truncate leading-tight ${
                      isThin ? 'font-normal' : 'font-black'
                    }`}
                  >
                    ELEKTRİK ({elektrikList.length})
                  </span>
                </div>
                {elektrikBusy > 0 && (
                  <span
                    className={`bg-black text-[#FFFF00] text-[length:var(--op-badge-fs)] font-mono tabular-nums px-1.5 py-0.5 leading-none shrink-0 ${
                      isThin ? 'font-normal' : 'font-black'
                    }`}
                  >
                    {elektrikBusy} MÜD
                  </span>
                )}
              </div>
              {renderGroupContent(elektrikList, 'Kayıtlı elektrik operatörü yok')}
            </div>

            {/* 2. MEKANİK GRUBU */}
            <div className={`border-b-2 ${lightBg ? 'border-black/20' : 'border-white/15'}`}>
              <div className="bg-[#00FFFF] text-black px-3 py-1 flex items-center justify-between gap-1 border-y border-black/40 sticky top-0 z-10">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Wrench className="w-[1em] h-[1em] text-[length:var(--op-group-fs)] shrink-0" />
                  <span
                    className={`text-[length:var(--op-group-fs)] uppercase tracking-wide truncate leading-tight ${
                      isThin ? 'font-normal' : 'font-black'
                    }`}
                  >
                    MEKANİK ({mekanikList.length})
                  </span>
                </div>
                {mekanikBusy > 0 && (
                  <span
                    className={`bg-black text-[#00FFFF] text-[length:var(--op-badge-fs)] font-mono tabular-nums px-1.5 py-0.5 leading-none shrink-0 ${
                      isThin ? 'font-normal' : 'font-black'
                    }`}
                  >
                    {mekanikBusy} MÜD
                  </span>
                )}
              </div>
              {renderGroupContent(mekanikList, 'Kayıtlı mekanik operatörü yok')}
            </div>

            {/* 3. YÖNETİCİ / ADMİN GRUBU */}
            {adminList.length > 0 && (
              <div className={`border-b-2 ${lightBg ? 'border-black/20' : 'border-white/15'}`}>
                <div className="bg-slate-800 text-slate-100 px-3 py-1 flex items-center justify-between gap-1 border-y border-slate-700 sticky top-0 z-10">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Shield className="w-[1em] h-[1em] text-[length:var(--op-group-fs)] text-amber-400 shrink-0" />
                    <span
                      className={`text-[length:var(--op-group-fs)] uppercase tracking-wide truncate leading-tight ${
                        isThin ? 'font-normal' : 'font-black'
                      }`}
                    >
                      YÖNETİCİ ({adminList.length})
                    </span>
                  </div>
                  {adminBusy > 0 && (
                    <span
                      className={`bg-amber-400 text-black text-[length:var(--op-badge-fs)] font-mono tabular-nums px-1.5 py-0.5 leading-none shrink-0 ${
                        isThin ? 'font-normal' : 'font-black'
                      }`}
                    >
                      {adminBusy} MÜD
                    </span>
                  )}
                </div>
                {renderGroupContent(adminList, 'Kayıtlı yönetici yok')}
              </div>
            )}
          </>
        )}
      </div>

      {/* Alt Boş Alanda Ekip Sohbeti (Yalnızca birleşik görünümde — 2. monitörde ayrı büyük panel olarak gösterilir) */}
      {!hideChat && (
        <TeamChatPanel
          messages={messages}
          allArizalar={allArizalar}
          onSelectAriza={onSelectAriza}
          fontSize={messageFontSize}
          backgroundColor={backgroundColor}
          panelBgColor={chatBgColor}
          cardBgColor={chatCardBgColor}
          textColor={chatTextColor}
          chatStyle={chatStyle}
        />
      )}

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
