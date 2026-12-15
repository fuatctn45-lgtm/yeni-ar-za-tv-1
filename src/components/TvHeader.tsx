import React, { useState, useEffect } from 'react';
import {
  Clock,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Radio,
  Flame,
  Wrench,
  AlertTriangle,
  Package,
  Layers,
  RefreshCw,
  Play,
  Pause,
  ChevronDown,
  ChevronUp,
  Settings
} from 'lucide-react';
import { getCurrentShift } from '../utils/date';
import { soundFx } from '../utils/audio';
import { faultAnnouncer } from '../utils/announcer';
import { isLightColor } from '../utils/theme';

interface TvHeaderProps {
  totalOpen: number;
  activeInterventionsCount: number;
  todayCount: number;
  pendingPreviousDaysCount: number;
  waitingPartsCount: number;
  isOnline: boolean;
  referenceDateLabel?: string;
  lastSyncTime?: string;
  onRefresh?: () => void;
  autoScroll?: boolean;
  onToggleAutoScroll?: () => void;
  isDevredenOpen?: boolean;
  onToggleDevreden?: () => void;
  isSettingsOpen?: boolean;
  onToggleSettings?: () => void;
  backgroundColor?: string;
}

export const TvHeader: React.FC<TvHeaderProps> = ({
  totalOpen,
  activeInterventionsCount,
  todayCount,
  pendingPreviousDaysCount,
  waitingPartsCount,
  isOnline,
  lastSyncTime,
  onRefresh,
  autoScroll,
  onToggleAutoScroll,
  isDevredenOpen,
  onToggleDevreden,
  isSettingsOpen,
  onToggleSettings,
  backgroundColor = '#020617',
}) => {
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setDateStr(
        now.toLocaleDateString('tr-TR', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        })
      );
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundFx.enabled = next;
    if (next) {
      soundFx.playChime();
    } else {
      faultAnnouncer.cancel();
    }
  };

  const currentShift = getCurrentShift();
  const lightBg = isLightColor(backgroundColor);

  const chipSurface = lightBg
    ? 'bg-black/10 border-black/25 text-black'
    : 'bg-black/35 border-white/15 text-white';

  const iconBtnSurface = lightBg
    ? 'bg-black/10 border-black/25 hover:bg-black/20 text-black'
    : 'bg-black/35 border-white/15 hover:bg-white/15 text-slate-200';

  return (
    <header
      style={{ backgroundColor }}
      className={`border-b px-3 sm:px-4 py-1.5 sticky top-0 z-40 select-none shadow-md transition-colors duration-200 ${
        lightBg ? 'border-black/25 text-black' : 'border-white/15 text-white'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        {/* Sol: Saat + Vardiya + Canlı Durum (Sadece temel göstergeler, gereksiz metin yok) */}
        <div className="flex items-center gap-2">
          {/* Dijital Saat (Köşeli) */}
          <div className={`flex items-center gap-1.5 border px-2.5 py-1 rounded-none font-mono ${chipSurface}`}>
            <Clock className={`w-3.5 h-3.5 ${lightBg ? 'text-black' : 'text-cyan-400'}`} />
            <span className={`text-sm font-black tracking-wider ${lightBg ? 'text-black' : 'text-cyan-300'}`}>
              {timeStr || '00:00:00'}
            </span>
            <span
              className={`text-[11px] font-sans capitalize pl-1 border-l hidden sm:inline ${
                lightBg ? 'text-black/75 border-black/25' : 'text-slate-300 border-white/15'
              }`}
            >
              {dateStr}
            </span>
          </div>

          {/* Vardiya (Köşeli) */}
          <div
            className={`hidden md:flex items-center gap-1 border px-2 py-1 rounded-none text-xs font-bold ${
              lightBg ? 'bg-black/10 border-black/25 text-black' : 'bg-black/35 border-white/15 text-amber-300'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>{currentShift}</span>
          </div>

          {/* Canlı Bağlantı Rozeti (Köşeli, Tıklanabilir Manuel Yenilemeli) */}
          <button
            onClick={onRefresh}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none text-[10px] font-black border transition-all cursor-pointer ${
              isOnline
                ? lightBg
                  ? 'bg-emerald-900 text-emerald-200 border-emerald-950 hover:bg-emerald-800'
                  : 'bg-emerald-950/80 text-emerald-400 border-emerald-500/50 hover:bg-emerald-900/60'
                : 'bg-red-950/90 text-red-300 border-red-500/70 hover:bg-red-900/80'
            }`}
            title="Sistem Canlı / Online Bağlantı Durumu (Yenilemek için tıklayın)"
          >
            <span className={`w-1.5 h-1.5 rounded-none ${isOnline ? 'bg-emerald-400 animate-ping' : 'bg-red-500'}`} />
            <span>{isOnline ? 'CANLI • ONLINE' : 'KOPUK'}</span>
            {lastSyncTime && (
              <span className="font-mono text-[9px] opacity-85 hidden xl:inline">
                ({lastSyncTime})
              </span>
            )}
          </button>
        </div>

        {/* Orta: Kompakt Sayaçlar (Köşeli ve direkt rakamlar) */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {/* Açık */}
          <div className={`border rounded-none px-2 py-0.5 flex items-center gap-1.5 text-xs ${chipSurface}`}>
            <Flame className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-red-700' : 'text-rose-500'}`} />
            <span className={`font-bold text-[10px] ${lightBg ? 'text-black/75' : 'text-slate-300'}`}>AÇIK:</span>
            <span className="font-black font-mono">{totalOpen}</span>
          </div>

          {/* Müdahalede */}
          <div
            className={`border rounded-none px-2 py-0.5 flex items-center gap-1.5 text-xs ${
              lightBg ? 'bg-black/10 border-black/30 text-black' : 'bg-black/35 border-cyan-500/60 text-cyan-300'
            }`}
          >
            <Wrench className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-black' : 'text-cyan-400'}`} />
            <span className="font-bold text-[10px]">MÜDAHALE:</span>
            <span className="font-black font-mono">{activeInterventionsCount}</span>
          </div>

          {/* Bugün */}
          <div
            className={`border rounded-none px-2 py-0.5 flex items-center gap-1.5 text-xs ${
              lightBg ? 'bg-black/10 border-black/30 text-black' : 'bg-black/35 border-emerald-500/60 text-emerald-300'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-emerald-800' : 'text-emerald-400'}`} />
            <span className="font-bold text-[10px]">BUGÜN:</span>
            <span className="font-black font-mono">{todayCount}</span>
          </div>

          {/* Sarkan / Devreden (Tıklanabilir Açılır Kapanır) */}
          {pendingPreviousDaysCount > 0 && (
            <button
              type="button"
              onClick={onToggleDevreden}
              className={`hidden sm:flex rounded-none px-2 py-0.5 items-center gap-1.5 text-xs border transition-colors cursor-pointer ${
                isDevredenOpen
                  ? lightBg
                    ? 'bg-black text-amber-300 border-black'
                    : 'bg-amber-950/90 border-amber-400 text-amber-200'
                  : lightBg
                  ? 'bg-black/10 border-black/30 hover:bg-black/20 text-black'
                  : 'bg-black/35 border-amber-500/60 hover:bg-amber-950/50 text-amber-300'
              }`}
              title={isDevredenOpen ? 'Sarkan arızaları gizle' : 'Sarkan arızaları aç'}
            >
              <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${lightBg && !isDevredenOpen ? 'text-amber-800' : 'text-amber-400'}`} />
              <span className="font-bold text-[10px]">SARKAN:</span>
              <span className="font-black font-mono">{pendingPreviousDaysCount}</span>
              {isDevredenOpen ? (
                <ChevronDown className="w-3 h-3 shrink-0" />
              ) : (
                <ChevronUp className="w-3 h-3 shrink-0" />
              )}
            </button>
          )}

          {/* Parça */}
          {waitingPartsCount > 0 && (
            <div
              className={`hidden md:flex border rounded-none px-2 py-0.5 items-center gap-1.5 text-xs ${
                lightBg ? 'bg-black/10 border-black/30 text-black' : 'bg-black/35 border-purple-500/60 text-purple-300'
              }`}
            >
              <Package className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-purple-900' : 'text-purple-400'}`} />
              <span className="font-bold text-[10px]">PARÇA:</span>
              <span className="font-black font-mono">{waitingPartsCount}</span>
            </div>
          )}
        </div>

        {/* Sağ: Kontrol Butonları (Köşeli) */}
        <div className="flex items-center gap-1 shrink-0">
          {onToggleAutoScroll && (
            <button
              onClick={onToggleAutoScroll}
              className={`flex items-center gap-1 px-2 py-1 rounded-none border text-xs font-bold transition-all cursor-pointer ${
                autoScroll
                  ? 'bg-amber-500 text-black border-black'
                  : iconBtnSurface
              }`}
              title="TV Otomatik Kaydırma"
            >
              {autoScroll ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span className="hidden lg:inline text-[10px]">KAYDIRMA</span>
            </button>
          )}

          {onRefresh && (
            <button
              onClick={onRefresh}
              className={`p-1.5 border rounded-none transition-colors cursor-pointer ${iconBtnSurface}`}
              title="Yenile"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={toggleSound}
            className={`p-1.5 rounded-none border transition-colors cursor-pointer ${
              soundEnabled
                ? lightBg
                  ? 'bg-black/10 border-black/25 text-emerald-800 hover:bg-black/20'
                  : 'bg-black/35 border-white/15 text-emerald-400 hover:bg-white/15'
                : iconBtnSurface
            }`}
            title={soundEnabled ? 'Ses Açık' : 'Ses Kapalı'}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          {onToggleSettings && (
            <button
              type="button"
              onClick={onToggleSettings}
              className={`flex items-center gap-1 px-2 py-1 rounded-none border text-xs font-bold transition-all cursor-pointer ${
                isSettingsOpen
                  ? 'bg-cyan-500 border-black text-black'
                  : iconBtnSurface
              }`}
              title="Ayarlar"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden lg:inline text-[10px]">AYARLAR</span>
            </button>
          )}

          <button
            onClick={toggleFullscreen}
            className={`p-1.5 border rounded-none transition-colors cursor-pointer ${iconBtnSurface}`}
            title="Tam Ekran"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </header>
  );
};
