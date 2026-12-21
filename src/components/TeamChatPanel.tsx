import React, { useEffect, useRef } from 'react';
import { ShieldCheck } from 'lucide-react';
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

export const TeamChatPanel: React.FC<TeamChatPanelProps> = ({
  messages,
  allArizalar = [],
  onSelectAriza,
  fontSize = 12,
  backgroundColor = '#020617',
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lightBg = isLightColor(backgroundColor);

  const newestMessageId = messages.length > 0 ? messages[0].id : '';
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
  }, [messages.length, newestMessageId]);

  const panelStyle = {
    '--msg-text-fs': `${fontSize}px`,
    '--msg-meta-fs': `${Math.max(4, Math.round(fontSize * 0.82))}px`,
    '--msg-badge-fs': `${Math.max(4, Math.round(fontSize * 0.74))}px`,
    '--msg-machine-fs': `${Math.max(4, Math.round(fontSize * 0.84))}px`,
    '--msg-head-fs': `${Math.max(9, Math.min(22, Math.round(fontSize * 0.96)))}px`,
  } as React.CSSProperties;

  return (
    <section
      style={panelStyle}
      aria-label="Ekip Sohbeti"
      className={`flex-1 min-h-[150px] flex flex-col overflow-hidden border-t-2 ${
        lightBg ? 'border-black/25' : 'border-white/15'
      }`}
    >
      {/* Ekip Sohbeti Başlık Şeridi */}
      <div
        className={`px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0 border-b ${
          lightBg ? 'bg-black/10 border-black/20' : 'bg-[#0b0f14]/90 border-white/10'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-[2px] bg-cyan-400 shrink-0 shadow-[0_0_6px_rgba(34,211,238,0.7)]" />
          <span className="text-[length:var(--msg-head-fs)] font-black tracking-tight truncate leading-none">
            <span className={lightBg ? 'text-black' : 'text-white'}>Ekip </span>
            <span className={lightBg ? 'text-cyan-800' : 'text-cyan-400'}>Sohbeti</span>
          </span>
        </div>
        <span
          className={`text-[length:var(--msg-meta-fs)] font-mono font-semibold shrink-0 leading-none ${
            lightBg ? 'text-black/70' : 'text-slate-400'
          }`}
        >
          {messages.length} mesaj
        </span>
      </div>

      {/* Mesaj Alanı (Admin & Sistem mesajları altın/amber sol çizgili vurgulu kart, diğer ekip mesajları koyu kart) */}
      <div className="flex-1 min-h-0 p-1.5 flex flex-col overflow-hidden">
        <div
          ref={scrollContainerRef}
          className={`flex-1 min-h-0 rounded-xl border overflow-y-auto px-2 py-2 flex flex-col gap-2 ${
            lightBg
              ? 'bg-slate-950/90 border-black/30'
              : 'bg-[#0d1117]/90 border-white/10'
          }`}
        >
          {messages.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center px-2">
              <span className="text-[length:var(--msg-meta-fs)] font-medium text-slate-500">
                Henüz ekip mesajı yok
              </span>
            </div>
          ) : (
            messages.map((msg) => {
              const isSystem = isSystemMessage(msg);
              const isAdmin = !isSystem && isAdminMessage(msg);
              const isHighlighted = isSystem || isAdmin;

              const linkedAriza =
                msg.faultId && onSelectAriza
                  ? allArizalar.find((a) => a.id === msg.faultId) || null
                  : null;
              const dateTimeStr = formatChatDateTime(msg.createdAt);
              const senderLabel = isSystem ? 'SİSTEM' : formatChatSenderName(msg.senderName);
              const disciplineLabel = isSystem
                ? 'SİSTEM'
                : msg.senderDiscipline || (isAdmin ? 'Admin' : 'Bakım');

              return (
                <div
                  key={msg.id}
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
                  className={`w-full rounded-xl border px-2.5 py-2 flex flex-col gap-1 transition-colors ${
                    linkedAriza ? 'cursor-pointer hover:brightness-110' : ''
                  } ${
                    isHighlighted
                      ? 'bg-[#211805]/95 border-amber-500/45 border-l-4 border-l-[#facc15] shadow-[0_0_12px_rgba(250,204,21,0.10)]'
                      : 'bg-[#161b22]/95 border-white/15 shadow-xs'
                  }`}
                >
                  {/* Üst Bilgi Satırı: Gönderen + Rozet + Tarih/Saat */}
                  <div className="flex items-center justify-between gap-2 leading-tight">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-[length:var(--msg-meta-fs)] truncate ${
                          isHighlighted
                            ? 'font-black text-[#fbbf24] uppercase tracking-wide'
                            : 'font-bold text-slate-200'
                        }`}
                      >
                        {isHighlighted ? senderLabel : `${senderLabel} · ${disciplineLabel}`}
                      </span>

                      {isHighlighted && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/50 text-[#fbbf24] text-[length:var(--msg-badge-fs)] font-black uppercase leading-none shrink-0">
                          <ShieldCheck className="w-[1em] h-[1em] shrink-0" />
                          <span>{isSystem ? 'SİSTEM' : 'ADMİN'}</span>
                        </span>
                      )}
                    </div>

                    <span
                      className={`text-[length:var(--msg-meta-fs)] font-mono shrink-0 ${
                        isHighlighted ? 'text-amber-300/75' : 'text-slate-400'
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
                    className={`text-[length:var(--msg-text-fs)] text-white leading-snug break-words whitespace-pre-wrap ${
                      isHighlighted ? 'font-bold' : 'font-medium'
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
