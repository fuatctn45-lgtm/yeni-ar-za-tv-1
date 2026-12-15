import React, { useEffect } from 'react';
import { X, RotateCcw, Minus, Plus, Type, Users, TableProperties } from 'lucide-react';

export interface FontSettings {
  operatorFontSize: number;
  arizaRowFontSize: number;
}

export const MIN_FONT_SIZE = 4;
export const MAX_FONT_SIZE = 60;

export const DEFAULT_FONT_SETTINGS: FontSettings = {
  operatorFontSize: 12,
  arizaRowFontSize: 13,
};

const STORAGE_KEY = 'andon_tv_font_settings_v1';

export function clampFontSize(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(value)));
}

export function loadFontSettings(): FontSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FONT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      operatorFontSize: clampFontSize(
        Number(parsed?.operatorFontSize),
        DEFAULT_FONT_SETTINGS.operatorFontSize
      ),
      arizaRowFontSize: clampFontSize(
        Number(parsed?.arizaRowFontSize),
        DEFAULT_FONT_SETTINGS.arizaRowFontSize
      ),
    };
  } catch {
    return DEFAULT_FONT_SETTINGS;
  }
}

export function saveFontSettings(settings: FontSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage erişilemiyorsa sessizce geç
  }
}

interface FontSettingsMenuProps {
  settings: FontSettings;
  onChange: (next: FontSettings) => void;
  onReset: () => void;
  onClose: () => void;
}

const PRESETS: { label: string; operatorFontSize: number; arizaRowFontSize: number }[] = [
  { label: 'Küçük', operatorFontSize: 10, arizaRowFontSize: 11 },
  { label: 'Varsayılan', operatorFontSize: 12, arizaRowFontSize: 13 },
  { label: 'Büyük TV', operatorFontSize: 18, arizaRowFontSize: 20 },
  { label: 'Dev Ekran', operatorFontSize: 28, arizaRowFontSize: 32 },
];

export const FontSettingsMenu: React.FC<FontSettingsMenuProps> = ({
  settings,
  onChange,
  onReset,
  onClose,
}) => {
  const [opDraft, setOpDraft] = React.useState<string>(String(settings.operatorFontSize));
  const [arizaDraft, setArizaDraft] = React.useState<string>(String(settings.arizaRowFontSize));

  useEffect(() => {
    setOpDraft(String(settings.operatorFontSize));
  }, [settings.operatorFontSize]);

  useEffect(() => {
    setArizaDraft(String(settings.arizaRowFontSize));
  }, [settings.arizaRowFontSize]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const updateOperatorSize = (val: number) => {
    onChange({
      ...settings,
      operatorFontSize: clampFontSize(val, settings.operatorFontSize),
    });
  };

  const updateArizaSize = (val: number) => {
    onChange({
      ...settings,
      arizaRowFontSize: clampFontSize(val, settings.arizaRowFontSize),
    });
  };

  const commitOpDraft = () => {
    const parsed = parseInt(opDraft, 10);
    const next = clampFontSize(parsed, settings.operatorFontSize);
    updateOperatorSize(next);
    setOpDraft(String(next));
  };

  const commitArizaDraft = () => {
    const parsed = parseInt(arizaDraft, 10);
    const next = clampFontSize(parsed, settings.arizaRowFontSize);
    updateArizaSize(next);
    setArizaDraft(String(next));
  };

  return (
    <div
      role="dialog"
      aria-label="Yazı Boyutu Ayarları"
      className="fixed top-12 right-3 z-50 w-[320px] sm:w-[370px] bg-slate-950/98 border-2 border-cyan-500/80 shadow-2xl text-slate-100 select-none"
    >
      {/* Başlık */}
      <div className="bg-slate-900 border-b border-slate-700 px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Type className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-xs font-black uppercase tracking-wider text-white">
            YAZI BOYUTU AYARLARI
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
          title="Kapat (ESC)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* İçerik */}
      <div className="p-3.5 space-y-4">
        {/* 1. Bakım Opları Yazı Boyutu */}
        <div className="bg-slate-900/80 border border-slate-800 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="operator-font-range"
              className="flex items-center gap-1.5 text-xs font-black uppercase text-amber-300 tracking-wide"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Bakım Opları</span>
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateOperatorSize(settings.operatorFontSize - 1)}
                disabled={settings.operatorFontSize <= MIN_FONT_SIZE}
                className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                title="Küçült"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={MIN_FONT_SIZE}
                max={MAX_FONT_SIZE}
                value={opDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setOpDraft(raw);
                  const n = parseInt(raw, 10);
                  if (!Number.isNaN(n) && n >= MIN_FONT_SIZE && n <= MAX_FONT_SIZE) {
                    updateOperatorSize(n);
                  }
                }}
                onBlur={commitOpDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitOpDraft();
                }}
                className="w-14 h-7 bg-slate-950 border border-cyan-500/60 text-center font-mono text-xs font-black text-cyan-300 focus:outline-none focus:border-cyan-400"
                aria-label="Bakım Opları Yazı Boyutu (px)"
              />
              <button
                type="button"
                onClick={() => updateOperatorSize(settings.operatorFontSize + 1)}
                disabled={settings.operatorFontSize >= MAX_FONT_SIZE}
                className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                title="Büyüt"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono text-slate-400 ml-0.5">px</span>
            </div>
          </div>

          <input
            id="operator-font-range"
            type="range"
            min={MIN_FONT_SIZE}
            max={MAX_FONT_SIZE}
            step={1}
            value={settings.operatorFontSize}
            onChange={(e) => updateOperatorSize(Number(e.target.value))}
            className="w-full accent-amber-400 cursor-pointer h-2 bg-slate-800"
          />

          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
            <span>{MIN_FONT_SIZE} px</span>
            <span>32 px</span>
            <span>{MAX_FONT_SIZE} px</span>
          </div>
        </div>

        {/* 2. Arıza Satırları Yazı Boyutu */}
        <div className="bg-slate-900/80 border border-slate-800 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="ariza-font-range"
              className="flex items-center gap-1.5 text-xs font-black uppercase text-cyan-300 tracking-wide"
            >
              <TableProperties className="w-3.5 h-3.5 shrink-0" />
              <span>Arıza Satırları</span>
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateArizaSize(settings.arizaRowFontSize - 1)}
                disabled={settings.arizaRowFontSize <= MIN_FONT_SIZE}
                className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                title="Küçült"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={MIN_FONT_SIZE}
                max={MAX_FONT_SIZE}
                value={arizaDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setArizaDraft(raw);
                  const n = parseInt(raw, 10);
                  if (!Number.isNaN(n) && n >= MIN_FONT_SIZE && n <= MAX_FONT_SIZE) {
                    updateArizaSize(n);
                  }
                }}
                onBlur={commitArizaDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitArizaDraft();
                }}
                className="w-14 h-7 bg-slate-950 border border-cyan-500/60 text-center font-mono text-xs font-black text-cyan-300 focus:outline-none focus:border-cyan-400"
                aria-label="Arıza Satırları Yazı Boyutu (px)"
              />
              <button
                type="button"
                onClick={() => updateArizaSize(settings.arizaRowFontSize + 1)}
                disabled={settings.arizaRowFontSize >= MAX_FONT_SIZE}
                className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                title="Büyüt"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono text-slate-400 ml-0.5">px</span>
            </div>
          </div>

          <input
            id="ariza-font-range"
            type="range"
            min={MIN_FONT_SIZE}
            max={MAX_FONT_SIZE}
            step={1}
            value={settings.arizaRowFontSize}
            onChange={(e) => updateArizaSize(Number(e.target.value))}
            className="w-full accent-cyan-400 cursor-pointer h-2 bg-slate-800"
          />

          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
            <span>{MIN_FONT_SIZE} px</span>
            <span>32 px</span>
            <span>{MAX_FONT_SIZE} px</span>
          </div>
        </div>

        {/* Hızlı Ön Ayarlar */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Hızlı Boyutlar
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {PRESETS.map((preset) => {
              const isSelected =
                settings.operatorFontSize === preset.operatorFontSize &&
                settings.arizaRowFontSize === preset.arizaRowFontSize;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChange({
                      operatorFontSize: preset.operatorFontSize,
                      arizaRowFontSize: preset.arizaRowFontSize,
                    })
                  }
                  className={`px-1.5 py-1.5 text-[10px] font-bold uppercase border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Alt İşlem Çubuğu */}
      <div className="bg-slate-900/90 border-t border-slate-800 px-3 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300 uppercase transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Sıfırla</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-black text-[11px] font-black uppercase transition-colors cursor-pointer"
        >
          Tamam
        </button>
      </div>
    </div>
  );
};
