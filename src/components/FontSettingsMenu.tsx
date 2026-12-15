import React, { useEffect, useState } from 'react';
import { X, RotateCcw, Minus, Plus, Type, Users, TableProperties, Tv } from 'lucide-react';

export type OperatorFontWeight = 'bold' | 'thin';

export interface FontSettings {
  screenScale: number; // 35 - 150 (%) — Android TV genel ekran ölçeği
  operatorFontSize: number; // 4 - 60 (px)
  operatorFontWeight: OperatorFontWeight; // 'bold' (Kalın) | 'thin' (İnce)
  arizaRowFontSize: number; // 4 - 60 (px)
}

export const MIN_FONT_SIZE = 4;
export const MAX_FONT_SIZE = 60;
export const MIN_SCREEN_SCALE = 35;
export const MAX_SCREEN_SCALE = 150;

export function isAndroidTvDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const tvUaMatch =
    /Android.*(TV|AFT|BRAVIA|MiTV|SHIELD|GoogleTV|SmartTV|Leanback|Tizen|Web0S|WebOS|CrKey)/i.test(ua);
  // Android TV tarayıcıları 1080p/4K ekranları genelde 960x540 CSS piksel (dpr >= 1.5) olarak açar
  const isAndroidLandscapeLowCssWidth =
    /Android/i.test(ua) &&
    window.innerWidth >= window.innerHeight &&
    window.innerWidth <= 1100 &&
    (window.devicePixelRatio || 1) >= 1.5;

  return tvUaMatch || isAndroidLandscapeLowCssWidth;
}

export function getDefaultFontSettings(): FontSettings {
  const isTv = isAndroidTvDevice();
  return {
    screenScale: isTv ? 55 : 100,
    operatorFontSize: 12,
    operatorFontWeight: 'bold',
    arizaRowFontSize: 13,
  };
}

export const DEFAULT_FONT_SETTINGS: FontSettings = {
  screenScale: 100,
  operatorFontSize: 12,
  operatorFontWeight: 'bold',
  arizaRowFontSize: 13,
};

const STORAGE_KEY = 'andon_tv_font_settings_v2';
const LEGACY_STORAGE_KEY = 'andon_tv_font_settings_v1';

export function clampFontSize(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(value)));
}

export function clampScreenScale(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_SCREEN_SCALE, Math.max(MIN_SCREEN_SCALE, Math.round(value)));
}

export function loadFontSettings(): FontSettings {
  const defaults = getDefaultFontSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      screenScale:
        parsed?.screenScale !== undefined
          ? clampScreenScale(Number(parsed.screenScale), defaults.screenScale)
          : defaults.screenScale,
      operatorFontSize: clampFontSize(
        Number(parsed?.operatorFontSize),
        defaults.operatorFontSize
      ),
      operatorFontWeight:
        parsed?.operatorFontWeight === 'thin' ? 'thin' : defaults.operatorFontWeight,
      arizaRowFontSize: clampFontSize(
        Number(parsed?.arizaRowFontSize),
        defaults.arizaRowFontSize
      ),
    };
  } catch {
    return defaults;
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

const PRESETS: {
  label: string;
  sub: string;
  screenScale: number;
  operatorFontSize: number;
  arizaRowFontSize: number;
}[] = [
  { label: 'TV Mini', sub: '%45', screenScale: 45, operatorFontSize: 11, arizaRowFontSize: 12 },
  { label: 'Android TV', sub: '%55', screenScale: 55, operatorFontSize: 12, arizaRowFontSize: 13 },
  { label: 'TV Orta', sub: '%70', screenScale: 70, operatorFontSize: 12, arizaRowFontSize: 13 },
  { label: 'PC Normal', sub: '%100', screenScale: 100, operatorFontSize: 12, arizaRowFontSize: 13 },
];

export const FontSettingsMenu: React.FC<FontSettingsMenuProps> = ({
  settings,
  onChange,
  onReset,
  onClose,
}) => {
  const [scaleDraft, setScaleDraft] = useState<string>(String(settings.screenScale));
  const [opDraft, setOpDraft] = useState<string>(String(settings.operatorFontSize));
  const [arizaDraft, setArizaDraft] = useState<string>(String(settings.arizaRowFontSize));

  useEffect(() => {
    setScaleDraft(String(settings.screenScale));
  }, [settings.screenScale]);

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

  const updateScreenScale = (val: number) => {
    onChange({
      ...settings,
      screenScale: clampScreenScale(val, settings.screenScale),
    });
  };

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

  const commitScaleDraft = () => {
    const parsed = parseInt(scaleDraft, 10);
    const next = clampScreenScale(parsed, settings.screenScale);
    updateScreenScale(next);
    setScaleDraft(String(next));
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
      aria-label="Android TV ve Yazı Boyutu Ayarları"
      className="fixed top-3 right-3 z-50 w-[310px] sm:w-[375px] max-h-[92vh] overflow-y-auto bg-slate-950/98 border-2 border-cyan-500/85 shadow-2xl text-slate-100 select-none"
    >
      {/* Başlık */}
      <div className="bg-slate-900 border-b border-slate-700 px-3 py-2 flex items-center justify-between gap-2 sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <Type className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-xs font-black uppercase tracking-wider text-white">
            TV ÖLÇEK & YAZI AYARLARI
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
      <div className="p-3 space-y-3">
        {/* Hızlı Android TV / PC Ön Ayarları */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Hızlı Ekran Modu (Android TV / PC)
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {PRESETS.map((preset) => {
              const isSelected = settings.screenScale === preset.screenScale;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...settings,
                      screenScale: preset.screenScale,
                      operatorFontSize: preset.operatorFontSize,
                      arizaRowFontSize: preset.arizaRowFontSize,
                    })
                  }
                  className={`px-1 py-1.5 text-center border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="text-[10px] font-black uppercase leading-tight">{preset.label}</div>
                  <div className="text-[9px] font-mono opacity-80">{preset.sub}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 1. Genel Ekran Ölçeği (Android TV Zoom) */}
        <div className="bg-slate-900/90 border border-emerald-500/40 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="screen-scale-range"
              className="flex items-center gap-1.5 text-xs font-black uppercase text-emerald-300 tracking-wide"
            >
              <Tv className="w-3.5 h-3.5 shrink-0" />
              <span>TV Ekran Ölçeği</span>
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateScreenScale(settings.screenScale - 5)}
                disabled={settings.screenScale <= MIN_SCREEN_SCALE}
                className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                title="Ekranı Küçült (-%5)"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={MIN_SCREEN_SCALE}
                max={MAX_SCREEN_SCALE}
                value={scaleDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setScaleDraft(raw);
                  const n = parseInt(raw, 10);
                  if (!Number.isNaN(n) && n >= MIN_SCREEN_SCALE && n <= MAX_SCREEN_SCALE) {
                    updateScreenScale(n);
                  }
                }}
                onBlur={commitScaleDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitScaleDraft();
                }}
                className="w-14 h-7 bg-slate-950 border border-emerald-500/60 text-center font-mono text-xs font-black text-emerald-300 focus:outline-none focus:border-emerald-400"
                aria-label="Genel Ekran Ölçeği (%)"
              />
              <button
                type="button"
                onClick={() => updateScreenScale(settings.screenScale + 5)}
                disabled={settings.screenScale >= MAX_SCREEN_SCALE}
                className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                title="Ekranı Büyüt (+%5)"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono text-slate-400 ml-0.5">%</span>
            </div>
          </div>

          <input
            id="screen-scale-range"
            type="range"
            min={MIN_SCREEN_SCALE}
            max={MAX_SCREEN_SCALE}
            step={5}
            value={settings.screenScale}
            onChange={(e) => updateScreenScale(Number(e.target.value))}
            className="w-full accent-emerald-400 cursor-pointer h-2 bg-slate-800"
          />

          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
            <span>%{MIN_SCREEN_SCALE} (Çok Küçük)</span>
            <span>%55 (TV)</span>
            <span>%{MAX_SCREEN_SCALE}</span>
          </div>
        </div>

        {/* 2. Bakım Opları Yazı Boyutu */}
        <div className="bg-slate-900/80 border border-slate-800 p-2.5 space-y-2">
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

          <div className="pt-2 border-t border-slate-800/90 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
              Yazı Stili
            </span>
            <div className="grid grid-cols-2 gap-1.5 w-44">
              <button
                type="button"
                onClick={() => onChange({ ...settings, operatorFontWeight: 'bold' })}
                className={`h-7 px-2 border text-xs font-black uppercase tracking-wide cursor-pointer transition-colors ${
                  settings.operatorFontWeight === 'bold'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-white hover:border-slate-500'
                }`}
              >
                Kalın
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...settings, operatorFontWeight: 'thin' })}
                className={`h-7 px-2 border text-xs font-light uppercase tracking-wide cursor-pointer transition-colors ${
                  settings.operatorFontWeight === 'thin'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-white hover:border-slate-500'
                }`}
              >
                İnce
              </button>
            </div>
          </div>
        </div>

        {/* 3. Arıza Satırları Yazı Boyutu */}
        <div className="bg-slate-900/80 border border-slate-800 p-2.5 space-y-2">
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
      </div>

      {/* Alt İşlem Çubuğu */}
      <div className="bg-slate-900/90 border-t border-slate-800 px-3 py-2 flex items-center justify-between gap-2 sticky bottom-0">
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
