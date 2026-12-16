import React from 'react';
import { ChevronRight, Pause } from 'lucide-react';
import { Ariza } from '../types';
import { formatTimeOnly, formatDateFull, parseFirestoreDate } from '../utils/date';
import { getJobTypeConfig } from '../utils/jobColors';
import { getActiveTechnicians, getArizaStatusInfo, formatShortName } from '../utils/technicians';

interface ArizaRowProps {
  ariza: Ariza;
  isOld?: boolean;
  isNewArrival?: boolean;
  isLightBg?: boolean;
  onSelect: (ariza: Ariza) => void;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(100, 116, 139, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const ArizaRow: React.FC<ArizaRowProps> = ({
  ariza,
  isOld = false,
  isNewArrival = false,
  isLightBg = false,
  onSelect,
}) => {
  const jobConfig = getJobTypeConfig(ariza.jobType);
  const isDark = Boolean(jobConfig.isDarkBg);

  const statusInfo = getArizaStatusInfo(ariza);
  const { statusText, isResolved, isUnderIntervention, isWaitingParts, isWaitingService, isHandedOver, isPaused, isOpenWaiting } = statusInfo;

  // Aktif Ana Bakımcı ve Yardımcı Bakımcılar (Ayrılanlar kesinlikle yer almaz)
  const { anaBakimci, yardimciBakimcilar: helpersList } = getActiveTechnicians(ariza);

  // 3. Arıza Logu / Son Yapılan İşlem
  const lastIntervention =
    Array.isArray(ariza.interventions) && ariza.interventions.length > 0
      ? ariza.interventions[ariza.interventions.length - 1]
      : null;

  const arizaLogText =
    lastIntervention?.actionTaken ||
    lastIntervention?.logAction ||
    ariza.arizaLog ||
    ariza.actionTaken ||
    '';

  // YAZILARDA SİYAH KUTUCUK VEYA ARKA PLAN YOK
  // Metin rengi doğrudan satır arka planına oturur:
  // Koyu zeminde (Kırmızı) BEYAZ, Açık zeminlerde (Sarı, Camgöbeği, Turuncu, Pembe) NET SİYAH.
  const textColor = isPaused
    ? isLightBg
      ? 'text-slate-900'
      : 'text-slate-300'
    : isDark
    ? 'text-white'
    : 'text-black';
  const mutedTextColor = isPaused
    ? isLightBg
      ? 'text-slate-900'
      : 'text-slate-300'
    : isDark
    ? 'text-white/90'
    : 'text-slate-950';

  // Durum Alanı Özel Dikkat Çekici Rozet Stili (Veritabanındaki gerçek duruma göre)
  let statusBadgeStyle = {
    container: 'bg-black text-rose-300 border-2 border-rose-500 shadow-sm',
    dot: 'bg-rose-500',
    ping: true,
    blink: false,
  };

  if (isWaitingParts) {
    statusBadgeStyle = {
      container: 'bg-black text-amber-300 border-2 border-amber-400 shadow-sm ring-1 ring-amber-400/50',
      dot: 'bg-amber-400',
      ping: false,
      blink: false,
    };
  } else if (isWaitingService) {
    statusBadgeStyle = {
      container: 'bg-black text-violet-300 border-2 border-violet-400 shadow-sm ring-1 ring-violet-400/50',
      dot: 'bg-violet-400',
      ping: false,
      blink: false,
    };
  } else if (isPaused) {
    statusBadgeStyle = {
      container: 'bg-black text-[#FFD700] border-2 border-[#FFD700] shadow-[0_0_8px_rgba(255,215,0,0.35)]',
      dot: 'bg-[#FFD700]',
      ping: false,
      blink: false,
    };
  } else if (isUnderIntervention) {
    statusBadgeStyle = {
      container: 'bg-black text-cyan-300 border-2 border-cyan-400 shadow-sm ring-1 ring-cyan-400/50',
      dot: 'bg-yellow-400 shadow-[0_0_8px_#facc15]',
      ping: true,
      blink: true,
    };
  } else if (isHandedOver) {
    statusBadgeStyle = {
      container: 'bg-black text-purple-200 border-2 border-purple-400 shadow-sm ring-1 ring-purple-400/50',
      dot: 'bg-purple-400',
      ping: false,
      blink: false,
    };
  } else if (isResolved) {
    statusBadgeStyle = {
      container: 'bg-black text-emerald-300 border-2 border-emerald-400 shadow-sm ring-1 ring-emerald-400/50',
      dot: 'bg-emerald-400',
      ping: false,
      blink: false,
    };
  } else if (!isOpenWaiting) {
    statusBadgeStyle = {
      container: 'bg-black text-sky-300 border-2 border-sky-400 shadow-sm ring-1 ring-sky-400/50',
      dot: 'bg-sky-400',
      ping: false,
      blink: false,
    };
  }

  // Excel benzeri ızgara / hücre kenarlık çizgisi (Çizgili tablo yapısı)
  const cellBorder = isPaused
    ? isLightBg
      ? 'border-black/25'
      : 'border-slate-700/70'
    : isDark
    ? 'border-white/25'
    : 'border-black/25';
  const rowBorderClass = isNewArrival
    ? `border-y-2 border-y-black border-r ${cellBorder} first:border-l-2 first:border-l-black last:border-r-2 last:border-r-black`
    : `border-y border-r first:border-l ${cellBorder}`;
  const passiveCellClass = isPaused ? 'opacity-45' : '';
  const rowBgColor = isPaused
    ? hexToRgba(jobConfig.hex, 0.14)
    : isUnderIntervention
    ? 'transparent'
    : jobConfig.hex;
  const solidCellStyle = isUnderIntervention ? { backgroundColor: jobConfig.hex } : undefined;
  const frostedCellBgColor = hexToRgba(jobConfig.hex, isLightBg ? 0.30 : 0.22);

  const openingTimeDisplay = (() => {
    const timeStr = formatTimeOnly(ariza.createdAt);
    if (!isOld) return timeStr;
    const d = parseFirestoreDate(ariza.createdAt);
    if (!d) return timeStr;
    const dayMonth = d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
    return `${dayMonth} ${timeStr}`;
  })();

  const hasFrostedOverlay = isUnderIntervention || isPaused;

  const overlayTitle = [
    isPaused
      ? ariza.breakReason
        ? `DURAKLATILDI (${ariza.breakReason})`
        : 'DURAKLATILDI'
      : 'MÜDAHALE EDİLİYOR',
    anaBakimci ? `${isPaused ? 'Bakımcı' : 'Müdahale Eden'}: ${anaBakimci}` : '',
    helpersList.length > 0 ? `Yardımcı: ${helpersList.join(', ')}` : '',
    `İş Açıklaması: ${ariza.description || 'Açıklama girilmedi'}`,
    `Arıza Türü: ${ariza.jobType || jobConfig.name}`,
    ariza.userName ? `Arızayı Açan: ${ariza.userName}` : '',
    `Açılma Zamanı: ${formatDateFull(ariza.createdAt)}`,
  ]
    .filter(Boolean)
    .join(' | ');

  return (
    <tr
      onClick={() => onSelect(ariza)}
      style={{ backgroundColor: rowBgColor }}
      className={`group cursor-pointer transition-all select-none ${textColor} ${
        isPaused
          ? isLightBg
            ? 'hover:bg-black/10'
            : 'hover:bg-slate-900/80'
          : 'hover:brightness-95 active:brightness-90'
      }`}
    >
      {/* 1. SÜTUN: DURUM (Oto genişlik, Excel hücre çizgili — Duraklatıldı rozeti her zaman tam canlı #FFD700) */}
      <td
        style={solidCellStyle}
        className={`w-px ${rowBorderClass} px-1.5 py-0.5 whitespace-nowrap align-middle`}
      >
        <div className="flex items-center gap-1">
          {isNewArrival && (
            <span className="text-[length:var(--ariza-new-fs,9px)] font-black uppercase mr-0.5 bg-red-600 text-white px-1 py-0.5 animate-pulse rounded-xs shadow-xs shrink-0 leading-none">
              YENİ
            </span>
          )}
          <div
            title={isPaused && ariza.breakReason ? `Duraklatıldı (${ariza.breakReason})` : statusText}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs font-black text-[length:var(--ariza-badge-fs,11px)] tracking-wide uppercase leading-none ${statusBadgeStyle.container}`}
          >
            {isPaused ? (
              <Pause className="w-[0.85em] h-[0.85em] shrink-0 fill-[#FFD700] text-[#FFD700]" />
            ) : (
              <span className="relative flex h-[0.78em] w-[0.78em] shrink-0">
                {statusBadgeStyle.ping && (
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-80 ${statusBadgeStyle.dot}`} />
                )}
                <span
                  className={`relative inline-flex rounded-full h-full w-full ${statusBadgeStyle.dot} ${
                    statusBadgeStyle.blink ? 'animate-andon-blink' : ''
                  }`}
                />
              </span>
            )}
            <span className="whitespace-nowrap">{statusText}</span>
          </div>
        </div>
      </td>

      {/* 2. SÜTUN: MAKİNE (Oto genişlik, kalın ve ayarlanabilir boyut) */}
      <td
        style={solidCellStyle}
        className={`w-px ${rowBorderClass} px-2 py-0.5 whitespace-nowrap align-middle`}
      >
        <span
          className={`text-[length:var(--ariza-main-fs,13px)] leading-tight font-black uppercase tracking-tight block whitespace-nowrap ${passiveCellClass}`}
          title={ariza.machine}
        >
          {ariza.machine}
        </span>
      </td>

      {hasFrostedOverlay ? (
        /* 3-7. SÜTUNLAR BİRLEŞİK BUZLU CAM KATMANI: Müdahale veya Duraklatıldı/Mola durumunda altta şeffaf & bulanık satır verisi, üstte net kalın durum + bakımcılar */
        <td
          colSpan={5}
          style={isUnderIntervention ? { backgroundColor: frostedCellBgColor } : undefined}
          className={`relative ${rowBorderClass} p-0 align-middle overflow-hidden ${
            isLightBg ? 'text-slate-950' : 'text-white'
          }`}
          title={overlayTitle}
        >
          <div className="grid grid-cols-1 grid-rows-1 items-stretch w-full min-h-full">
            {/* Altta buzlu cam arkasında şeffaf & hafif bulanık kalan orijinal 5 sütun verisi */}
            <div
              aria-hidden="true"
              className={`col-start-1 row-start-1 blur-[1.6px] pointer-events-none select-none flex items-center justify-between gap-4 w-full min-w-0 px-2 py-1 ${
                isPaused ? 'opacity-25' : 'opacity-30'
              }`}
            >
              <span
                className={`text-[length:var(--ariza-main-fs,13px)] leading-tight font-black tracking-tight flex-1 min-w-0 whitespace-normal break-words ${
                  isLightBg ? 'text-slate-900' : 'text-white/90'
                }`}
              >
                {ariza.description || 'Açıklama girilmedi'}
              </span>
              <div className="flex items-center gap-4 shrink-0 text-[length:var(--ariza-sec-fs,11px)] leading-tight font-bold uppercase whitespace-nowrap">
                <span>{ariza.jobType || jobConfig.name}</span>
                <span>{ariza.userName ? formatShortName(ariza.userName) : '-'}</span>
                <span>
                  {anaBakimci ? `Ana: ${formatShortName(anaBakimci)}` : '-'}
                  {helpersList.length > 0
                    ? ` (Yrd: ${helpersList.map((h) => formatShortName(h)).join(', ')})`
                    : ''}
                </span>
                <span className="font-mono">{openingTimeDisplay}</span>
              </div>
            </div>

            {/* Buzlu cam (frosted glass) yüzeyi + üstte net ve kalın DURAKLATILDI/MOLA veya MÜDAHALE EDİLİYOR yazısı */}
            <div
              className={`col-start-1 row-start-1 z-10 flex items-center justify-center flex-wrap gap-x-3 gap-y-0.5 px-3 py-1 pointer-events-none backdrop-blur-md ${
                isLightBg
                  ? 'bg-gradient-to-r from-white/55 via-white/38 to-white/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),inset_0_-1px_0_rgba(0,0,0,0.08)]'
                  : 'bg-gradient-to-r from-white/[0.14] via-white/[0.08] to-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-1px_0_rgba(255,255,255,0.10)]'
              }`}
            >
              {isPaused ? (
                <>
                  <div className="inline-flex items-center gap-1.5 bg-black/90 text-[#FFD700] border-2 border-[#FFD700] px-2.5 py-0.5 rounded-xs shadow-[0_0_10px_rgba(255,215,0,0.3)]">
                    <Pause className="w-[0.95em] h-[0.95em] shrink-0 fill-[#FFD700] text-[#FFD700]" />
                    <span className="font-black uppercase tracking-wider leading-tight text-[length:calc(var(--ariza-main-fs,13px)*1.04)]">
                      DURAKLATILDI
                    </span>
                    {ariza.breakReason && (
                      <>
                        <span className="text-[#FFD700]/60 font-black">•</span>
                        <span className="font-black uppercase tracking-wider leading-tight text-[length:calc(var(--ariza-main-fs,13px)*1.04)]">
                          {ariza.breakReason}
                        </span>
                      </>
                    )}
                  </div>

                  {anaBakimci && (
                    <span className="inline-flex items-center gap-1 bg-black/85 text-white border border-[#FFD700]/45 px-2 py-0.5 rounded-xs font-black uppercase tracking-wide leading-none text-[length:var(--ariza-main-fs,13px)] shadow-xs">
                      <span className="text-[#FFD700]/80 text-[0.78em] font-extrabold">BAKIMCI:</span>
                      <span>{formatShortName(anaBakimci)}</span>
                    </span>
                  )}

                  {helpersList.length > 0 && (
                    <span className="inline-flex items-center gap-1 bg-black/85 text-white border border-[#FFD700]/35 px-2 py-0.5 rounded-xs font-black uppercase tracking-wide leading-none text-[length:var(--ariza-main-fs,13px)] shadow-xs">
                      <span className="text-cyan-300 text-[0.78em] font-extrabold">YARDIMCI:</span>
                      <span>{helpersList.map((h) => formatShortName(h)).join(', ')}</span>
                    </span>
                  )}
                </>
              ) : (
                <>
                  <div className="inline-flex items-center gap-1.5">
                    <span className="inline-flex items-center justify-center rounded-full bg-black/85 p-[3px] shrink-0">
                      <span className="relative flex h-[0.62em] w-[0.62em]">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-300 opacity-85" />
                        <span className="relative inline-flex rounded-full h-full w-full bg-yellow-400 shadow-[0_0_8px_#facc15] animate-andon-blink" />
                      </span>
                    </span>
                    <span
                      className={`font-black uppercase tracking-wider leading-tight text-[length:calc(var(--ariza-main-fs,13px)*1.08)] ${
                        isLightBg
                          ? 'text-black drop-shadow-[0_1px_1px_rgba(255,255,255,0.75)]'
                          : 'text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]'
                      }`}
                    >
                      MÜDAHALE EDİLİYOR
                    </span>
                  </div>

                  {anaBakimci && (
                    <span
                      className="inline-flex items-center gap-1 bg-black/90 text-[#FFD700] border border-[#FFD700]/40 px-2 py-0.5 rounded-xs font-black uppercase tracking-wide leading-none text-[length:var(--ariza-main-fs,13px)] shadow-xs"
                    >
                      <span className="text-white/75 text-[0.78em] font-extrabold">MÜDAHALE EDEN:</span>
                      <span>{formatShortName(anaBakimci)}</span>
                    </span>
                  )}

                  {helpersList.length > 0 && (
                    <span
                      className="inline-flex items-center gap-1 bg-black/90 text-white border border-cyan-300/45 px-2 py-0.5 rounded-xs font-black uppercase tracking-wide leading-none text-[length:var(--ariza-main-fs,13px)] shadow-xs"
                    >
                      <span className="text-cyan-300 text-[0.78em] font-extrabold">YARDIMCI:</span>
                      <span>{helpersList.map((h) => formatShortName(h)).join(', ')}</span>
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </td>
      ) : (
        <>
          {/* 3. SÜTUN: İŞ AÇIKLAMASI (Maksimum genişlik, kalın ve ayarlanabilir boyut) */}
          <td className={`w-full min-w-[140px] ${rowBorderClass} px-2 py-0.5 whitespace-normal break-words align-middle`}>
            <span
              className={`text-[length:var(--ariza-main-fs,13px)] leading-tight font-black tracking-tight block whitespace-normal break-words ${mutedTextColor} ${passiveCellClass}`}
              title={ariza.description}
            >
              {ariza.description || 'Açıklama girilmedi'}
            </span>
          </td>

          {/* 4. SÜTUN: ARIZA TÜRÜ (Oto genişlik, tam görünür) */}
          <td className={`w-px ${rowBorderClass} px-2 py-0.5 whitespace-nowrap align-middle`}>
            <span
              className={`text-[length:var(--ariza-sec-fs,11px)] leading-tight font-bold uppercase tracking-wider block whitespace-nowrap ${passiveCellClass}`}
              title={ariza.jobType || jobConfig.name}
            >
              {ariza.jobType || jobConfig.name}
            </span>
          </td>

          {/* 5. SÜTUN: ARIZAYI AÇAN (Oto genişlik) */}
          <td className={`w-px ${rowBorderClass} px-2 py-0.5 whitespace-nowrap align-middle text-[length:var(--ariza-sec-fs,11px)] leading-tight font-bold`}>
            <span className={passiveCellClass}>
              {ariza.userName ? (
                <span className="uppercase whitespace-nowrap" title={`Arızayı Açan: ${ariza.userName}`}>
                  {formatShortName(ariza.userName)}
                </span>
              ) : (
                <span className="opacity-60 font-normal">-</span>
              )}
            </span>
          </td>

          {/* 6. SÜTUN: BAKIMCILAR (ANA / YRD) (Oto genişlik) */}
          <td className={`w-px ${rowBorderClass} px-2 py-0.5 whitespace-nowrap align-middle text-[length:var(--ariza-sec-fs,11px)] leading-tight font-bold`}>
            <div className={`flex items-center gap-1.5 whitespace-nowrap ${passiveCellClass}`}>
              {anaBakimci ? (
                <span className="uppercase whitespace-nowrap" title={`Ana Bakımcı: ${anaBakimci}`}>
                  Ana: {formatShortName(anaBakimci)}
                </span>
              ) : helpersList.length === 0 ? (
                <span className="opacity-60 font-normal">-</span>
              ) : null}

              {helpersList.length > 0 && (
                <span
                  className="uppercase opacity-90 whitespace-nowrap"
                  title={`Yardımcı Bakımcı: ${helpersList.join(', ')}`}
                >
                  (Yrd: {helpersList.map((h) => formatShortName(h)).join(', ')})
                </span>
              )}
            </div>
          </td>

          {/* 7. SÜTUN: AÇILMA SAATİ (Oto genişlik) */}
          <td
            className={`w-px ${rowBorderClass} px-2 py-0.5 whitespace-nowrap align-middle text-[length:var(--ariza-sec-fs,11px)] leading-tight font-mono font-bold`}
            title={`Açılma Zamanı: ${formatDateFull(ariza.createdAt)}`}
          >
            <span className={passiveCellClass}>{openingTimeDisplay}</span>
          </td>
        </>
      )}

      {/* 8. SÜTUN: İŞLEM / DETAY OKU (Oto genişlik) */}
      <td
        style={solidCellStyle}
        className={`w-px ${rowBorderClass} px-1 py-0.5 text-center align-middle whitespace-nowrap text-[length:var(--ariza-sec-fs,11px)]`}
      >
        {!isOld && (
          <ChevronRight
            className={`w-[1.1em] h-[1.1em] mx-auto transition-transform group-hover:translate-x-0.5 ${
              isPaused ? 'opacity-35 text-slate-400' : `opacity-70 group-hover:opacity-100 ${isDark ? 'text-white' : 'text-black'}`
            }`}
          />
        )}
      </td>
    </tr>
  );
};
