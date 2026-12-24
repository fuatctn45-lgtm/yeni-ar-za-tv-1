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
  Settings,
  ExternalLink,
} from 'lucide-react';
import { ScreenMode } from '../types';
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
  headerBgColor?: string;
  headerTextColor?: string;
  screenMode?: ScreenMode;
  onChangeScreenMode?: (mode: ScreenMode) => void;
  onOpenSecondaryScreen?: (targetMode: 'ekip' | 'arizalar') => void;
}

const MODE_OPTIONS: { id: ScreenMode; label: string; shortLabel: string }[] = [
  { id: 'tumu', label: 'Tümü', shortLabel: 'Tümü' },
  { id: 'arizalar', label: 'Arızalar', shortLabel: 'Arızalar' },
  { id: 'ekip', label: 'Ekip & Sohbet', shortLabel: 'Ekip' },
];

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
  headerBgColor,
  headerTextColor,
  screenMode = 'tumu',
  onChangeScreenMode,
  onOpenSecondaryScreen,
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
  const effectiveBg = headerBgColor || backgroundColor;
  const lightBg = isLightColor(effectiveBg);
  const hasCustomText = Boolean(headerTextColor);
  const effectiveText = headerTextColor || (lightBg ? '#0F172A' : '#F8FAFC');

  const chipSurface = lightBg
    ? 'bg-black/10 border-black/25'
    : 'bg-black/35 border-white/15';

  const iconBtnSurface = lightBg
    ? 'bg-black/10 border-black/25 hover:bg-black/20'
    : 'bg-black/35 border-white/15 hover:bg-white/15';

  const isSecondScreen = screenMode === 'ekip';

  return (
    <header
      style={{ backgroundColor: effectiveBg, color: effectiveText }}
      className={`border-b px-3 sm:px-4 py-1.5 sticky top-0 z-40 select-none shadow-md transition-colors duration-200 ${
        lightBg ? 'border-black/25' : 'border-white/15'
      }`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {/* Sol: Saat + Vardiya + Canlı Durum */}
        <div className="flex items-center gap-2">
          {/* Dijital Saat (Köşeli) */}
          <div
            style={hasCustomText ? { color: effectiveText } : undefined}
            className={`flex items-center gap-1.5 border px-2.5 py-1 rounded-none font-mono ${chipSurface}`}
          >
            <Clock className={`w-3.5 h-3.5 ${!hasCustomText ? (lightBg ? 'text-black' : 'text-cyan-400') : ''}`} />
            <span className={`text-sm font-black tracking-wider ${!hasCustomText ? (lightBg ? 'text-black' : 'text-cyan-300') : ''}`}>
              {timeStr || '00:00:00'}
            </span>
            <span
              className={`text-[11px] font-sans capitalize pl-1 border-l hidden sm:inline opacity-80 ${
                lightBg ? 'border-black/25' : 'border-white/15'
              }`}
            >
              {dateStr}
            </span>
          </div>

          {/* Vardiya (Köşeli) */}
          <div
            style={hasCustomText ? { color: effectiveText } : undefined}
            className={`hidden md:flex items-center gap-1 border px-2 py-1 rounded-none text-xs font-bold ${
              lightBg ? 'bg-black/10 border-black/25' : 'bg-black/35 border-white/15'
            } ${!hasCustomText ? (lightBg ? 'text-black' : 'text-amber-300') : ''}`}
          >
            <Layers className="w-3 h-3" />
            <span>{currentShift}</span>
          </div>

          {/* Canlı Bağlantı Rozeti */}
          <button
            type="button"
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

        {/* Orta: Kompakt Sayaçlar */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {/* Açık */}
          <div
            style={hasCustomText ? { color: effectiveText } : undefined}
            className={`border rounded-none px-2 py-0.5 flex items-center gap-1.5 text-xs ${chipSurface}`}
          >
            <Flame className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-red-700' : 'text-rose-500'}`} />
            <span className="font-bold text-[10px] opacity-80">AÇIK:</span>
            <span className="font-black font-mono">{totalOpen}</span>
          </div>

          {/* Müdahalede */}
          <div
            style={hasCustomText ? { color: effectiveText } : undefined}
            className={`border rounded-none px-2 py-0.5 flex items-center gap-1.5 text-xs ${
              lightBg ? 'bg-black/10 border-black/30' : 'bg-black/35 border-cyan-500/60'
            } ${!hasCustomText ? (lightBg ? 'text-black' : 'text-cyan-300') : ''}`}
          >
            <Wrench className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-black' : 'text-cyan-400'}`} />
            <span className="font-bold text-[10px]">MÜDAHALE:</span>
            <span className="font-black font-mono">{activeInterventionsCount}</span>
          </div>

          {/* Bugün */}
          <div
            style={hasCustomText ? { color: effectiveText } : undefined}
            className={`border rounded-none px-2 py-0.5 flex items-center gap-1.5 text-xs ${
              lightBg ? 'bg-black/10 border-black/30' : 'bg-black/35 border-emerald-500/60'
            } ${!hasCustomText ? (lightBg ? 'text-black' : 'text-emerald-300') : ''}`}
          >
            <Radio className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-emerald-800' : 'text-emerald-400'}`} />
            <span className="font-bold text-[10px]">BUGÜN:</span>
            <span className="font-black font-mono">{todayCount}</span>
          </div>

          {/* Sarkan / Devreden */}
          {pendingPreviousDaysCount > 0 &&
            (onToggleDevreden && !isSecondScreen ? (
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
            ) : (
              <div
                style={hasCustomText ? { color: effectiveText } : undefined}
                className={`hidden sm:flex border rounded-none px-2 py-0.5 items-center gap-1.5 text-xs ${
                  lightBg ? 'bg-black/10 border-black/30' : 'bg-black/35 border-amber-500/60'
                } ${!hasCustomText ? (lightBg ? 'text-black' : 'text-amber-300') : ''}`}
              >
                <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-amber-800' : 'text-amber-400'}`} />
                <span className="font-bold text-[10px]">SARKAN:</span>
                <span className="font-black font-mono">{pendingPreviousDaysCount}</span>
              </div>
            ))}

          {/* Parça */}
          {waitingPartsCount > 0 && (
            <div
              style={hasCustomText ? { color: effectiveText } : undefined}
              className={`hidden xl:flex border rounded-none px-2 py-0.5 items-center gap-1.5 text-xs ${
                lightBg ? 'bg-black/10 border-black/30' : 'bg-black/35 border-purple-500/60'
              } ${!hasCustomText ? (lightBg ? 'text-black' : 'text-purple-300') : ''}`}
            >
              <Package className={`w-3.5 h-3.5 shrink-0 ${lightBg ? 'text-purple-900' : 'text-purple-400'}`} />
              <span className="font-bold text-[10px]">PARÇA:</span>
              <span className="font-black font-mono">{waitingPartsCount}</span>
            </div>
          )}
        </div>

        {/* Sağ: Ekran Modu Seçici + 2. Ekranı Aç + Kontrol Butonları */}
        <div className="flex items-center gap-1 shrink-0">
          {/* 1) Kompakt Ekran Modu Değiştirici: Tümü | Arızalar | Ekip & Sohbet */}
          {onChangeScreenMode && (
            <div
              role="group"
              aria-label="Ekran Görünüm Modu"
              className={`flex items-center border rounded-none overflow-hidden ${
                lightBg ? 'border-black/30 bg-black/10' : 'border-white/20 bg-black/40'
              }`}
            >
              {MODE_OPTIONS.map((opt) => {
                const active = screenMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeScreenMode(opt.id)}
                    style={!active && hasCustomText ? { color: effectiveText } : undefined}
                    className={`px-2 py-1 text-[10px] font-black uppercase tracking-tight transition-colors cursor-pointer border-r last:border-r-0 ${
                      lightBg ? 'border-black/20' : 'border-white/15'
                    } ${
                      active
                        ? 'bg-cyan-400 text-black'
                        : lightBg
                        ? 'hover:bg-black/15'
                        : 'hover:bg-white/10 opacity-85 hover:opacity-100'
                    }`}
                    title={`Görünüm modu: ${opt.label}`}
                  >
                    <span className="hidden xl:inline">{opt.label}</span>
                    <span className="xl:hidden">{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 2) 2. Ekranı Aç / 1. Ekranı Aç Kısayolu */}
          {onOpenSecondaryScreen && (
            <button
              type="button"
              onClick={() => onOpenSecondaryScreen(isSecondScreen ? 'arizalar' : 'ekip')}
              className={`flex items-center gap-1 px-2 py-1 rounded-none border text-[10px] font-black uppercase transition-all cursor-pointer ${
                isSecondScreen
                  ? 'bg-amber-400 hover:bg-amber-300 text-black border-amber-500'
                  : 'bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200 border-cyan-400/70'
              }`}
              title={
                isSecondScreen
                  ? '1. Monitörü (Sadece Arızalar) yeni pencerede aç'
                  : '2. Monitörü (Bakım Opları & Ekip Sohbeti) yeni pencerede aç'
              }
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              <span className="hidden md:inline">
                {isSecondScreen ? '1. Ekranı Aç' : '2. Ekranı Aç'}
              </span>
            </button>
          )}

          {onToggleAutoScroll && !isSecondScreen && (
            <button
              type="button"
              onClick={onToggleAutoScroll}
              style={!autoScroll && hasCustomText ? { color: effectiveText } : undefined}
              className={`flex items-center gap-1 px-2 py-1 rounded-none border text-xs font-bold transition-all cursor-pointer ${
                autoScroll
                  ? 'bg-amber-500 text-black border-black'
                  : iconBtnSurface
              }`}
              title="TV Otomatik Kaydırma"
            >
              {autoScroll ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span className="hidden 2xl:inline text-[10px]">KAYDIRMA</span>
            </button>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              style={hasCustomText ? { color: effectiveText } : undefined}
              className={`p-1.5 border rounded-none transition-colors cursor-pointer ${iconBtnSurface}`}
              title="Yenile"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleSound}
            style={!soundEnabled && hasCustomText ? { color: effectiveText } : undefined}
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
              style={!isSettingsOpen && hasCustomText ? { color: effectiveText } : undefined}
              className={`flex items-center gap-1 px-2 py-1 rounded-none border text-xs font-bold transition-all cursor-pointer ${
                isSettingsOpen
                  ? 'bg-cyan-500 border-black text-black'
                  : iconBtnSurface
              }`}
              title="Renk ve Yazı Ayarları"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden lg:inline text-[10px]">AYARLAR</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            style={hasCustomText ? { color: effectiveText } : undefined}
            className={`p-1.5 border rounded-none transition-colors cursor-pointer ${iconBtnSurface}`}
            title="Tam Ekran (F11)"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </header>
  );
};
