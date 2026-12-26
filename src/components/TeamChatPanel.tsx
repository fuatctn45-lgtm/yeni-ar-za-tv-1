import React, { useEffect, useMemo, useRef } from 'react';
import { ShieldCheck, Radio, CheckCheck, MessageCircle } from 'lucide-react';
import { Ariza, ChatMessage, ChatStyle } from '../types';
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
  chatStyle?: ChatStyle;
  fullScreenMode?: boolean;
}

const DEFAULT_CHAT_BG_HEX = '#0B0F14';
const DEFAULT_CHAT_CARD_BG_HEX = '#161B22';
const DEFAULT_CHAT_TEXT_HEX = '#FFFFFF';

const WA_SENDER_COLORS_DARK = [
  '#53BDEB',
  '#00A884',
  '#FFB74D',
  '#F48FB1',
  '#CE93D8',
  '#4DD0E1',
  '#AED581',
  '#FFD54F',
];

const WA_SENDER_COLORS_LIGHT = [
  '#027EB5',
  '#008069',
  '#C45D00',
  '#AD1457',
  '#6A1B9A',
  '#00838F',
  '#2E7D32',
  '#B26A00',
];

function getDeterministicSenderColor(name: string, lightMode: boolean): string {
  const palette = lightMode ? WA_SENDER_COLORS_LIGHT : WA_SENDER_COLORS_DARK;
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return palette[Math.abs(hash) % palette.length];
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
  chatStyle = 'classic',
  fullScreenMode = false,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isWhatsApp = chatStyle === 'whatsapp';

  const hasCustomPanelBg = Boolean(
    panelBgColor && panelBgColor.toUpperCase() !== DEFAULT_CHAT_BG_HEX
  );
  const hasCustomCardBg = Boolean(
    cardBgColor && cardBgColor.toUpperCase() !== DEFAULT_CHAT_CARD_BG_HEX
  );
  const hasCustomText = Boolean(
    textColor && textColor.toUpperCase() !== DEFAULT_CHAT_TEXT_HEX
  );

  const effectivePanelBg = isWhatsApp
    ? hasCustomPanelBg
      ? panelBgColor!
      : isLightColor(backgroundColor)
      ? '#EFEAE2'
      : '#0B141A'
    : panelBgColor || backgroundColor;

  const lightBg = isLightColor(effectivePanelBg);
  const effectiveCardBg = isWhatsApp
    ? hasCustomCardBg
      ? cardBgColor!
      : lightBg
      ? '#FFFFFF'
      : '#202C33'
    : cardBgColor || DEFAULT_CHAT_CARD_BG_HEX;

  const lightCard = isLightColor(effectiveCardBg);
  const effectiveTextColor = hasCustomText
    ? textColor!
    : lightCard
    ? '#111B21'
    : '#E9EDEF';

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
    '--msg-badge-fs': `${Math.max(4, Math.round(fontSize * 0.72))}px`,
    '--msg-machine-fs': `${Math.max(4, Math.round(fontSize * 0.84))}px`,
    '--msg-head-fs': `${Math.max(10, Math.min(26, Math.round(fontSize * (fullScreenMode ? 1.05 : 0.96))))}px`,
    backgroundColor: effectivePanelBg,
  } as React.CSSProperties;

  // WhatsApp hafif geometrik sohbet duvar kağıdı dokusu
  const whatsappWallpaperStyle: React.CSSProperties = {
    backgroundColor: effectivePanelBg,
    backgroundImage: lightBg
      ? 'radial-gradient(rgba(17, 27, 33, 0.055) 1px, transparent 1px), radial-gradient(rgba(0, 128, 105, 0.045) 1px, transparent 1px)'
      : 'radial-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 1px), radial-gradient(rgba(0, 168, 132, 0.045) 1px, transparent 1px)',
    backgroundSize: '26px 26px',
    backgroundPosition: '0 0, 13px 13px',
  };

  if (isWhatsApp) {
    return (
      <section
        style={panelStyle}
        aria-label="Ekip Sohbeti (WhatsApp Stili)"
        className={`${
          fullScreenMode
            ? 'w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden'
            : `flex-1 min-h-[150px] flex flex-col overflow-hidden border-t-2 ${
                lightBg ? 'border-black/20' : 'border-white/15'
              }`
        }`}
      >
        {/* WhatsApp Üst Başlık Çubuğu */}
        <div
          className={`px-3 py-2 flex items-center justify-between gap-2 shrink-0 border-b ${
            lightBg
              ? 'bg-[#008069] border-[#006A57] text-white'
              : 'bg-[#202C33] border-[#2A3942] text-[#E9EDEF]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#00A884] text-white flex items-center justify-center shrink-0 shadow-xs">
              <MessageCircle className="w-4 h-4 fill-white/20" />
            </span>
            <div className="min-w-0 leading-tight">
              <div className="text-[length:var(--msg-head-fs)] font-black tracking-tight truncate text-white">
                Ekip Sohbeti
              </div>
              <div className="text-[10px] font-medium opacity-80 truncate">
                Bakım & Saha Mesajları
              </div>
            </div>
          </div>
          <span className="text-[length:var(--msg-meta-fs)] font-mono tabular-nums font-semibold shrink-0 leading-none opacity-85">
            {messages.length} mesaj
          </span>
        </div>

        {/* WhatsApp Duvar Kağıtlı Mesaj Alanı */}
        <div
          ref={scrollContainerRef}
          style={whatsappWallpaperStyle}
          className={`flex-1 min-h-0 overflow-y-auto flex flex-col ${
            fullScreenMode ? 'px-3.5 py-3 gap-2.5' : 'px-2 py-2 gap-2'
          }`}
        >
          {sortedMessages.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center px-2">
              <span
                className={`px-3 py-1.5 rounded-lg text-[length:var(--msg-meta-fs)] font-medium shadow-xs ${
                  lightBg
                    ? 'bg-white/90 text-[#54656F]'
                    : 'bg-[#182229] text-[#8696A0]'
                }`}
              >
                Henüz ekip mesajı yok
              </span>
            </div>
          ) : (
            sortedMessages.map((msg) => {
              const isSystem = isSystemMessage(msg);
              const isAdmin = !isSystem && isAdminMessage(msg);
              const isField = !isSystem && !isAdmin && isFieldMessage(msg);
              const isOutgoingStyle = isAdmin || isSystem;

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

              const senderAccentColor = getDeterministicSenderColor(senderLabel, lightCard);

              let bubbleClass = '';
              let bubbleStyle: React.CSSProperties | undefined;

              if (isSystem) {
                bubbleClass = lightBg
                  ? 'self-end bg-[#FFF3CD] border border-[#E6B800] text-[#111B21] rounded-2xl rounded-tr-xs'
                  : 'self-end bg-[#2B2006] border border-amber-400/55 text-white rounded-2xl rounded-tr-xs';
              } else if (isAdmin) {
                bubbleClass = lightBg
                  ? 'self-end bg-[#D9FDD3] border border-[#00A884]/35 text-[#111B21] rounded-2xl rounded-tr-xs'
                  : 'self-end bg-[#005C4B] border border-[#00A884]/45 text-[#E9EDEF] rounded-2xl rounded-tr-xs';
              } else if (isField) {
                bubbleClass = lightBg
                  ? 'self-start bg-[#FFF0E0] border border-orange-400/60 text-[#111B21] rounded-2xl rounded-tl-xs'
                  : 'self-start bg-[#2E1907] border border-orange-400/55 text-[#FFF7ED] rounded-2xl rounded-tl-xs';
              } else {
                bubbleClass = lightCard
                  ? 'self-start border border-black/10 rounded-2xl rounded-tl-xs'
                  : 'self-start border border-white/10 rounded-2xl rounded-tl-xs';
                bubbleStyle = {
                  backgroundColor: effectiveCardBg,
                  color: effectiveTextColor,
                };
              }

              const metaTimeColor = isSystem
                ? lightBg
                  ? 'text-amber-900/75'
                  : 'text-amber-200/80'
                : isAdmin
                ? lightBg
                  ? 'text-[#006A57]/80'
                  : 'text-[#99BEB7]'
                : isField
                ? lightBg
                  ? 'text-orange-900/75'
                  : 'text-orange-200/80'
                : lightCard
                ? 'text-[#667781]'
                : 'text-[#8696A0]';

              return (
                <div
                  key={msg.id}
                  style={bubbleStyle}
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
                  className={`max-w-[94%] min-w-[58%] shadow-sm flex flex-col gap-1 transition-all ${
                    fullScreenMode ? 'px-3.5 py-2.5' : 'px-2.5 py-2'
                  } ${linkedAriza ? 'cursor-pointer hover:brightness-105' : ''} ${bubbleClass}`}
                >
                  {/* Gönderen Satırı */}
                  <div className="flex items-center justify-between gap-2 leading-tight">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        style={
                          !isSystem && !isAdmin && !isField
                            ? { color: senderAccentColor }
                            : undefined
                        }
                        className={`text-[length:var(--msg-meta-fs)] truncate ${
                          isSystem
                            ? lightBg
                              ? 'font-black text-amber-900 uppercase tracking-wide'
                              : 'font-black text-[#FACC15] uppercase tracking-wide'
                            : isAdmin
                            ? lightBg
                              ? 'font-black text-[#006A57] uppercase tracking-wide'
                              : 'font-black text-[#5EEAD4] uppercase tracking-wide'
                            : isField
                            ? lightBg
                              ? 'font-black text-orange-800 uppercase tracking-wide'
                              : 'font-black text-orange-300 uppercase tracking-wide'
                            : 'font-extrabold'
                        }`}
                      >
                        {isSystem || isAdmin || isField
                          ? senderLabel
                          : `${senderLabel} · ${disciplineLabel}`}
                      </span>

                      {(isSystem || isAdmin) && (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[length:var(--msg-badge-fs)] font-black uppercase leading-none shrink-0 ${
                            isSystem
                              ? lightBg
                                ? 'bg-amber-600 text-white'
                                : 'bg-amber-500/20 border border-amber-400/55 text-[#FACC15]'
                              : lightBg
                              ? 'bg-[#008069] text-white'
                              : 'bg-emerald-400/20 border border-emerald-300/45 text-emerald-200'
                          }`}
                        >
                          <ShieldCheck className="w-[1em] h-[1em] shrink-0" />
                          <span>{isSystem ? 'SİSTEM' : 'ADMİN'}</span>
                        </span>
                      )}

                      {isField && (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[length:var(--msg-badge-fs)] font-black uppercase leading-none shrink-0 ${
                            lightBg
                              ? 'bg-orange-600 text-white'
                              : 'bg-orange-500/25 border border-orange-400/65 text-orange-200'
                          }`}
                        >
                          <Radio className="w-[1em] h-[1em] shrink-0" />
                          <span>SAHA</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Alıntı Kutusu Gibi Makine Bilgisi */}
                  {msg.machine && (
                    <div
                      className={`rounded-lg px-2.5 py-1 text-[length:var(--msg-machine-fs)] font-bold leading-snug break-words border ${
                        lightBg && !isSystem
                          ? 'bg-black/[0.05] border-black/10 text-amber-800'
                          : 'bg-black/25 border-white/10 text-[#FACC15]'
                      }`}
                    >
                      Makine: <span className="uppercase">{msg.machine}</span>
                    </div>
                  )}

                  {/* Mesaj Metni */}
                  <div
                    style={
                      !isSystem && !isAdmin && !isField
                        ? { color: effectiveTextColor }
                        : hasCustomText
                        ? { color: textColor }
                        : undefined
                    }
                    className={`text-[length:var(--msg-text-fs)] leading-snug break-words whitespace-pre-wrap ${
                      isSystem || isField ? 'font-bold' : 'font-normal'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {/* WhatsApp Alt Sağ Zaman + Çift Tik */}
                  <div className={`flex items-center justify-end gap-1 leading-none pt-0.5 ${metaTimeColor}`}>
                    <span className="text-[length:var(--msg-badge-fs)] font-mono tabular-nums">
                      {dateTimeStr}
                    </span>
                    <CheckCheck
                      className={`w-[1.15em] h-[1.15em] shrink-0 ${
                        isOutgoingStyle
                          ? lightBg
                            ? 'text-[#027EB5]'
                            : 'text-[#53BDEB]'
                          : 'opacity-70'
                      }`}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    );
  }

  // KLASİK ANDON STİLİ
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
          } ${lightBg ? 'border-black/25' : 'border-white/15'} ${
            !panelBgColor ? (lightBg ? 'bg-slate-950/90' : 'bg-[#0d1117]/90') : ''
          }`}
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
                        : hasCustomText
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
