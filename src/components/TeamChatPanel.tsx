import React, { useEffect, useMemo, useRef } from 'react';
import { ShieldCheck, Radio } from 'lucide-react';
import { Ariza, ChatMessage } from '../types';
import { formatTimeOnly, parseFirestoreDate } from '../utils/date';
import { formatShortName } from '../utils/technicians';
import { isLightColor } from '../utils/theme';

interface TeamChatPanelProps {
  messages: ChatMessage[];
  allArizalar?: Ariza[];
  onSelectAriza?: (ariza: Ariza) => void;
  fontSize?: number;
  backgroundColor?: string;
  panelBgColor?: string;
  cardBgColor?: string;
  textColor?: string;
  fullScreenMode?: boolean;
}

function normalizeStr(val?: string | null): string {
  return (val || '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isSystemMessage(msg: ChatMessage): boolean {
  const uidNorm = normalizeStr(msg.senderUid);
  const nameNorm = normalizeStr(msg.senderName);
  return (
    uidNorm.startsWith('system') ||
    uidNorm.startsWith('sistem') ||
    nameNorm === 'sistem' ||
    nameNorm === 'system'
  );
}

function isAdminMessage(msg: ChatMessage): boolean {
  const discNorm = normalizeStr(msg.senderDiscipline);
  return discNorm.includes('admin') || discNorm.includes('yonetici');
}

function isFieldMessage(msg: ChatMessage): boolean {
  if (msg.isFieldReport || msg.source === 'messages') return true;
  const nameNorm = normalizeStr(msg.senderName);
  const discNorm = normalizeStr(msg.senderDiscipline);
  return nameNorm.includes('sahadan') || discNorm === 'saha';
}

function formatChatSenderName(rawName?: string): string {
  const short = formatShortName(rawName);
  if (!short) return 'Ekip';
  const dotIdx = short.indexOf('.');
  if (dotIdx === -1) {
    return (
      short.charAt(0).toLocaleUpperCase('tr-TR') +
      short.slice(1).toLocaleLowerCase('tr-TR')
    );
  }
  const initial = short.slice(0, dotIdx + 1).toLocaleUpperCase('tr-TR');
  const surname = short.slice(dotIdx + 1);
  const formattedSurname =
    surname.charAt(0).toLocaleUpperCase('tr-TR') +
    surname.slice(1).toLocaleLowerCase('tr-TR');
  return `${initial}${formattedSurname}`;
}

function formatChatDateTime(val: any): string {
  const d = parseFirestoreDate(val);
  if (!d) return formatTimeOnly(val);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const time = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return `${day}.${month} ${time}`;
}

function getMessageSortMs(val: any): number {
  if (!val) return Date.now();
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') {
    const ns = typeof val.nanoseconds === 'number' ? Math.floor(val.nanoseconds / 1e6) : 0;
    return val.seconds * 1000 + ns;
  }
  if (typeof val?._seconds === 'number') {
    const ns = typeof val._nanoseconds === 'number' ? Math.floor(val._nanoseconds / 1e6) : 0;
    return val._seconds * 1000 + ns;
  }
  const d = parseFirestoreDate(val);
  return d && !Number.isNaN(d.getTime()) ? d.getTime() : 0;
}

export const TeamChatPanel: React.FC<TeamChatPanelProps> = ({
  messages,
  allArizalar = [],
  onSelectAriza,
  fontSize = 12,
  backgroundColor = '#020617',
  panelBgColor,
  cardBgColor,
  textColor,
  fullScreenMode = false,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const effectivePanelBg = panelBgColor || backgroundColor;
  const lightBg = isLightColor(effectivePanelBg);
  const effectiveCardBg = cardBgColor || '#161B22';
  const lightCard = isLightColor(effectiveCardBg);
  const effectiveTextColor = textColor || (lightCard ? '#0F172A' : '#FFFFFF');

  // En yeni mesaj her zaman en üstte, eski mesajlar aşağıya doğru sıralanır
  const sortedMessages = useMemo(() => {
    return [...messages].sort(
      (a, b) => getMessageSortMs(b.createdAt) - getMessageSortMs(a.createdAt)
    );
  }, [messages]);

  const newestMessageId = sortedMessages.length > 0 ? sortedMessages[0].id : '';
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (typeof el.scrollTo === 'function') {
      try {
        el.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      } catch {
        // Eski Android TV tarayıcıları için düz kaydırma yedeği
      }
    }
    el.scrollTop = 0;
  }, [sortedMessages.length, newestMessageId]);

  const panelStyle = {
    '--msg-text-fs': `${fontSize}px`,
    '--msg-meta-fs': `${Math.max(4, Math.round(fontSize * 0.82))}px`,
    '--msg-badge-fs': `${Math.max(4, Math.round(fontSize * 0.74))}px`,
    '--msg-machine-fs': `${Math.max(4, Math.round(fontSize * 0.84))}px`,
    '--msg-head-fs': `${Math.max(10, Math.min(26, Math.round(fontSize * (fullScreenMode ? 1.05 : 0.96))))}px`,
    backgroundColor: effectivePanelBg,
  } as React.CSSProperties;

  return (
    <section
      style={panelStyle}
      aria-label="Ekip Sohbeti"
      className={`${
        fullScreenMode
          ? 'w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden'
          : `flex-1 min-h-[150px] flex flex-col overflow-hidden border-t-2 ${
              lightBg ? 'border-black/25' : 'border-white/15'
            }`
      }`}
    >
      {/* Ekip Sohbeti Başlık Şeridi */}
      <div
        className={`px-3 py-1.5 flex items-center justify-between gap-2 shrink-0 border-b ${
          lightBg ? 'bg-black/10 border-black/20' : 'bg-black/35 border-white/15'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-cyan-400 shrink-0 shadow-[0_0_6px_rgba(34,211,238,0.7)]" />
          <span className="text-[length:var(--msg-head-fs)] font-black tracking-tight truncate leading-none">
            <span className={lightBg ? 'text-black' : 'text-white'}>Ekip </span>
            <span className={lightBg ? 'text-cyan-800' : 'text-cyan-400'}>Sohbeti</span>
          </span>
        </div>
        <span
          className={`text-[length:var(--msg-meta-fs)] font-mono font-semibold shrink-0 leading-none ${
            lightBg ? 'text-black/75' : 'text-slate-300'
          }`}
        >
          {messages.length} mesaj
        </span>
      </div>

      {/* Mesaj Alanı */}
      <div className={`flex-1 min-h-0 flex flex-col overflow-hidden ${fullScreenMode ? 'p-2.5' : 'p-1.5'}`}>
        <div
          ref={scrollContainerRef}
          style={panelBgColor ? { backgroundColor: panelBgColor } : undefined}
          className={`flex-1 min-h-0 rounded-xl border overflow-y-auto flex flex-col ${
            fullScreenMode ? 'px-3 py-3 gap-2.5' : 'px-2 py-2 gap-2'
          } ${
            lightBg
              ? 'border-black/25'
              : 'border-white/15'
          } ${!panelBgColor ? (lightBg ? 'bg-slate-950/90' : 'bg-[#0d1117]/90') : ''}`}
        >
          {sortedMessages.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center px-2">
              <span
                style={{ color: lightBg ? '#334155' : '#94A3B8' }}
                className="text-[length:var(--msg-meta-fs)] font-medium"
              >
                Henüz ekip mesajı yok
              </span>
            </div>
          ) : (
            sortedMessages.map((msg) => {
              const isSystem = isSystemMessage(msg);
              const isAdmin = !isSystem && isAdminMessage(msg);
              const isField = !isSystem && !isAdmin && isFieldMessage(msg);
              const isHighlighted = isSystem || isAdmin;

              const linkedAriza =
                msg.faultId && onSelectAriza
                  ? allArizalar.find((a) => a.id === msg.faultId) || null
                  : null;
              const dateTimeStr = formatChatDateTime(msg.createdAt);
              const senderLabel = isSystem
                ? 'SİSTEM'
                : isField
                ? msg.senderName || 'SAHADAN BİLDİRİM'
                : fullScreenMode
                ? msg.senderName || formatChatSenderName(msg.senderName)
                : formatChatSenderName(msg.senderName);
              const disciplineLabel = isSystem
                ? 'SİSTEM'
                : isField
                ? 'SAHA BİLDİRİMİ'
                : msg.senderDiscipline || (isAdmin ? 'Admin' : 'Bakım');

              const customCardStyle: React.CSSProperties | undefined =
                !isHighlighted && !isField
                  ? {
                      backgroundColor: effectiveCardBg,
                      color: effectiveTextColor,
                    }
                  : undefined;

              return (
                <div
                  key={msg.id}
                  style={customCardStyle}
                  onClick={() => {
                    if (linkedAriza && onSelectAriza) {
                      onSelectAriza(linkedAriza);
                    }
                  }}
                  title={
                    linkedAriza
                      ? `${msg.senderName} (${disciplineLabel}) • Arıza detayı için tıklayın`
                      : `${msg.senderName} (${disciplineLabel})`
                  }
                  className={`w-full rounded-xl border flex flex-col gap-1 transition-colors ${
                    fullScreenMode ? 'px-3.5 py-2.5' : 'px-2.5 py-2'
                  } ${linkedAriza ? 'cursor-pointer hover:brightness-110' : ''} ${
                    isHighlighted
                      ? 'bg-[#211805]/95 border-amber-500/45 border-l-4 border-l-[#facc15] shadow-[0_0_12px_rgba(250,204,21,0.10)]'
                      : isField
                      ? 'bg-[#261405]/95 border-orange-500/55 border-l-4 border-l-orange-400 shadow-[0_0_12px_rgba(251,146,60,0.12)]'
                      : lightCard
                      ? 'border-black/20 shadow-xs'
                      : 'border-white/15 shadow-xs'
                  }`}
                >
                  {/* Üst Bilgi Satırı: Gönderen + Rozet + Tarih/Saat */}
                  <div className="flex items-center justify-between gap-2 leading-tight">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        style={!isHighlighted && !isField ? { color: effectiveTextColor } : undefined}
                        className={`text-[length:var(--msg-meta-fs)] truncate ${
                          isHighlighted
                            ? 'font-black text-[#fbbf24] uppercase tracking-wide'
                            : isField
                            ? 'font-black text-orange-300 uppercase tracking-wide'
                            : 'font-bold opacity-85'
                        }`}
                      >
                        {isHighlighted || isField
                          ? senderLabel
                          : `${senderLabel} · ${disciplineLabel}`}
                      </span>

                      {isHighlighted && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/50 text-[#fbbf24] text-[length:var(--msg-badge-fs)] font-black uppercase leading-none shrink-0">
                          <ShieldCheck className="w-[1em] h-[1em] shrink-0" />
                          <span>{isSystem ? 'SİSTEM' : 'ADMİN'}</span>
                        </span>
                      )}

                      {isField && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-500/20 border border-orange-400/65 text-orange-300 text-[length:var(--msg-badge-fs)] font-black uppercase leading-none shrink-0">
                          <Radio className="w-[1em] h-[1em] shrink-0" />
                          <span>SAHA</span>
                        </span>
                      )}
                    </div>

                    <span
                      style={!isHighlighted && !isField ? { color: effectiveTextColor } : undefined}
                      className={`text-[length:var(--msg-meta-fs)] font-mono shrink-0 ${
                        isHighlighted
                          ? 'text-amber-300/75'
                          : isField
                          ? 'text-orange-300/80'
                          : 'opacity-70'
                      }`}
                    >
                      {dateTimeStr}
                    </span>
                  </div>

                  {/* İlgili Makine (Varsa sarı renkte) */}
                  {msg.machine && (
                    <div className="text-[length:var(--msg-machine-fs)] font-bold text-[#facc15] leading-snug break-words">
                      Makine: <span className="uppercase">{msg.machine}</span>
                    </div>
                  )}

                  {/* Mesaj İçeriği */}
                  <div
                    style={
                      !isHighlighted && !isField
                        ? { color: effectiveTextColor }
                        : textColor && textColor.toUpperCase() !== '#FFFFFF'
                        ? { color: textColor }
                        : undefined
                    }
                    className={`text-[length:var(--msg-text-fs)] leading-snug break-words whitespace-pre-wrap ${
                      isHighlighted || isField ? 'font-bold text-white' : 'font-medium'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
