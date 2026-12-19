import React, { useEffect, useRef } from 'react';
import { Ariza, ChatMessage } from '../types';
import { formatTimeOnly } from '../utils/date';
import { formatShortName } from '../utils/technicians';
import { isLightColor } from '../utils/theme';

interface TeamChatPanelProps {
  messages: ChatMessage[];
  allArizalar?: Ariza[];
  onSelectAriza?: (ariza: Ariza) => void;
  fontSize?: number;
  backgroundColor?: string;
}

function isAdminMessage(discipline?: string): boolean {
  const norm = (discipline || '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return norm.includes('admin') || norm.includes('yonetici');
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

export const TeamChatPanel: React.FC<TeamChatPanelProps> = ({
  messages,
  allArizalar = [],
  onSelectAriza,
  fontSize = 12,
  backgroundColor = '#020617',
}) => {
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const lightBg = isLightColor(backgroundColor);

  const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : '';
  useEffect(() => {
    if (scrollEndRef.current) {
      scrollEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, lastMessageId]);

  const panelStyle = {
    '--msg-text-fs': `${fontSize}px`,
    '--msg-meta-fs': `${Math.max(4, Math.round(fontSize * 0.82))}px`,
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
      {/* Ekip Sohbeti Başlık Şeridi (Referans tasarım stili) */}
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

      {/* Mesaj Alanı (Yuvarlatılmış koyu sohbet kutusu + Admin sağda cyan, Ekip solda koyu baloncuk) */}
      <div className="flex-1 min-h-0 p-1.5 flex flex-col overflow-hidden">
        <div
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
              const isAdmin = isAdminMessage(msg.senderDiscipline);
              const linkedAriza =
                msg.faultId && onSelectAriza
                  ? allArizalar.find((a) => a.id === msg.faultId) || null
                  : null;
              const timeStr = formatTimeOnly(msg.createdAt);
              const senderLabel = formatChatSenderName(msg.senderName);
              const disciplineLabel = msg.senderDiscipline || (isAdmin ? 'Admin' : 'Bakım');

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
                  className={`max-w-[94%] rounded-xl border px-2.5 py-2 flex flex-col gap-1 transition-colors ${
                    linkedAriza ? 'cursor-pointer hover:brightness-110' : ''
                  } ${
                    isAdmin
                      ? 'self-end bg-[#0b252c]/95 border-cyan-500/45 shadow-[0_2px_10px_rgba(6,182,212,0.12)]'
                      : 'self-start bg-[#161b22]/95 border-white/15 shadow-xs'
                  }`}
                >
                  {/* Gönderen · Disiplin + Saat */}
                  <div className="flex items-center justify-between gap-2.5 leading-tight">
                    <span
                      className={`text-[length:var(--msg-meta-fs)] font-bold truncate ${
                        isAdmin ? 'text-cyan-400' : 'text-slate-200'
                      }`}
                    >
                      {senderLabel} · {disciplineLabel}
                    </span>
                    <span className="text-[length:var(--msg-meta-fs)] font-mono text-slate-400 shrink-0">
                      {timeStr}
                    </span>
                  </div>

                  {/* İlgili Makine (Varsa sarı renkte) */}
                  {msg.machine && (
                    <div className="text-[length:var(--msg-machine-fs)] font-bold text-[#facc15] leading-snug break-words">
                      Makine: <span className="uppercase">{msg.machine}</span>
                    </div>
                  )}

                  {/* Mesaj İçeriği */}
                  <div className="text-[length:var(--msg-text-fs)] font-medium text-white leading-snug break-words whitespace-pre-wrap">
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={scrollEndRef} />
        </div>
      </div>
    </section>
  );
};
