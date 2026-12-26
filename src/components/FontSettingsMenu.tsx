import React, { useEffect, useState } from 'react';
import {
  X,
  RotateCcw,
  Minus,
  Plus,
  Type,
  Users,
  TableProperties,
  MessageSquare,
  Tv,
  Palette,
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Rows2,
  Monitor,
  Clock,
  LayoutList,
  LayoutGrid,
  MoveHorizontal,
  MessageCircle,
} from 'lucide-react';
import { ChatStyle, OperatorCardStyle, ScreenMode, SecondScreenLayout } from '../types';
import {
  BACKGROUND_COLOR_OPTIONS,
  DEFAULT_BG_COLOR,
  getBackgroundColorName,
  isLightColor,
} from '../utils/theme';

export type OperatorFontWeight = 'bold' | 'thin';

export interface FontSettings {
  screenScale: number; // 35 - 150 (%) — Android TV genel ekran ölçeği
  operatorFontSize: number; // 4 - 60 (px)
  operatorFontWeight: OperatorFontWeight; // 'bold' (Kalın) | 'thin' (İnce)
  operatorDurationFontSize: number; // 14 - 72 (px) — Süre yazı boyutu (20 dk)
  operatorCardStyle: OperatorCardStyle; // 'row' (Geniş Satır) | 'grid' (2 Sütun Kart)
  arizaRowFontSize: number; // 4 - 60 (px)
  messageFontSize: number; // 4 - 60 (px) — Ekip Sohbeti mesaj yazı boyutu
  chatWidthPercent: number; // 15 - 75 (%) — Ekip Sohbeti panel genişliği
  chatStyle: ChatStyle; // 'classic' | 'whatsapp' — Ekip Sohbeti görünüm stili
  backgroundColor: string; // Genel ekran arka plan rengi (#HEX)
  headerBgColor: string; // Üst menü arka plan rengi
  headerTextColor: string; // Üst menü yazı rengi
  operatorsBgColor: string; // Bakım Opları panel arka plan rengi
  operatorsTextColor: string; // Bakım Opları panel yazı rengi
  chatBgColor: string; // Ekip Sohbeti panel arka plan rengi
  chatCardBgColor: string; // Sohbet mesaj kutusu arka plan rengi
  chatTextColor: string; // Sohbet mesaj yazı rengi
  secondScreenLayout: SecondScreenLayout; // 2. monitör yerleşimi: Otomatik / Yan Yana / Üst-Alt
}

export const MIN_FONT_SIZE = 4;
export const MAX_FONT_SIZE = 60;
export const MIN_DURATION_FONT_SIZE = 14;
export const MAX_DURATION_FONT_SIZE = 72;
export const MIN_CHAT_WIDTH_PCT = 15;
export const MAX_CHAT_WIDTH_PCT = 75;
export const MIN_SCREEN_SCALE = 35;
export const MAX_SCREEN_SCALE = 150;

export const DEFAULT_HEADER_BG = '#020617';
export const DEFAULT_HEADER_TEXT = '#F8FAFC';
export const DEFAULT_OPERATORS_BG = '#020617';
export const DEFAULT_OPERATORS_TEXT = '#F1F5F9';
export const DEFAULT_CHAT_BG = '#0B0F14';
export const DEFAULT_CHAT_CARD_BG = '#161B22';
export const DEFAULT_CHAT_TEXT = '#FFFFFF';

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

export function getDefaultFontSettings(mode: ScreenMode = 'tumu'): FontSettings {
  const isTv = isAndroidTvDevice();
  const isSecondScreen = mode === 'ekip';
  return {
    screenScale: isTv ? (isSecondScreen ? 65 : 55) : 100,
    operatorFontSize: isSecondScreen ? 18 : 12,
    operatorFontWeight: 'bold',
    operatorDurationFontSize: isSecondScreen ? 40 : 18,
    operatorCardStyle: 'row',
    arizaRowFontSize: 13,
    messageFontSize: isSecondScreen ? 15 : 12,
    chatWidthPercent: isSecondScreen ? 45 : 22,
    chatStyle: 'classic',
    backgroundColor: DEFAULT_BG_COLOR,
    headerBgColor: DEFAULT_HEADER_BG,
    headerTextColor: DEFAULT_HEADER_TEXT,
    operatorsBgColor: DEFAULT_OPERATORS_BG,
    operatorsTextColor: DEFAULT_OPERATORS_TEXT,
    chatBgColor: DEFAULT_CHAT_BG,
    chatCardBgColor: DEFAULT_CHAT_CARD_BG,
    chatTextColor: DEFAULT_CHAT_TEXT,
    secondScreenLayout: 'auto',
  };
}

export const DEFAULT_FONT_SETTINGS: FontSettings = {
  screenScale: 100,
  operatorFontSize: 12,
  operatorFontWeight: 'bold',
  operatorDurationFontSize: 18,
  operatorCardStyle: 'row',
  arizaRowFontSize: 13,
  messageFontSize: 12,
  chatWidthPercent: 22,
  chatStyle: 'classic',
  backgroundColor: DEFAULT_BG_COLOR,
  headerBgColor: DEFAULT_HEADER_BG,
  headerTextColor: DEFAULT_HEADER_TEXT,
  operatorsBgColor: DEFAULT_OPERATORS_BG,
  operatorsTextColor: DEFAULT_OPERATORS_TEXT,
  chatBgColor: DEFAULT_CHAT_BG,
  chatCardBgColor: DEFAULT_CHAT_CARD_BG,
  chatTextColor: DEFAULT_CHAT_TEXT,
  secondScreenLayout: 'auto',
};

const STORAGE_KEY_PRIMARY = 'andon_tv_font_settings_v2';
const STORAGE_KEY_EKIP = 'andon_tv_font_settings_v2_ekip';
const LEGACY_STORAGE_KEY = 'andon_tv_font_settings_v1';

export function getStorageKeyForMode(mode: ScreenMode = 'tumu'): string {
  return mode === 'ekip' ? STORAGE_KEY_EKIP : STORAGE_KEY_PRIMARY;
}

export function clampFontSize(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(value)));
}

export function clampDurationFontSize(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_DURATION_FONT_SIZE, Math.max(MIN_DURATION_FONT_SIZE, Math.round(value)));
}

export function clampChatWidthPercent(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_CHAT_WIDTH_PCT, Math.max(MIN_CHAT_WIDTH_PCT, Math.round(value)));
}

export function clampScreenScale(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_SCREEN_SCALE, Math.max(MIN_SCREEN_SCALE, Math.round(value)));
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeLayout(value: unknown): SecondScreenLayout {
  if (value === 'horizontal' || value === 'vertical' || value === 'auto') {
    return value;
  }
  return 'auto';
}

export function loadFontSettings(mode: ScreenMode = 'tumu'): FontSettings {
  const defaults = getDefaultFontSettings(mode);
  const storageKey = getStorageKeyForMode(mode);
  try {
    const raw =
      localStorage.getItem(storageKey) ||
      (mode !== 'ekip' ? localStorage.getItem(LEGACY_STORAGE_KEY) : null);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);

    const backgroundColor = sanitizeHexColor(parsed?.backgroundColor, defaults.backgroundColor);
    const hasCustomLegacyBg = backgroundColor !== DEFAULT_BG_COLOR;
    const autoTextForBg = isLightColor(backgroundColor) ? '#0F172A' : '#F8FAFC';

    const headerBgColor = sanitizeHexColor(
      parsed?.headerBgColor,
      hasCustomLegacyBg ? backgroundColor : defaults.headerBgColor
    );
    const headerTextColor = sanitizeHexColor(
      parsed?.headerTextColor,
      hasCustomLegacyBg ? autoTextForBg : defaults.headerTextColor
    );
    const operatorsBgColor = sanitizeHexColor(
      parsed?.operatorsBgColor,
      hasCustomLegacyBg ? backgroundColor : defaults.operatorsBgColor
    );
    const operatorsTextColor = sanitizeHexColor(
      parsed?.operatorsTextColor,
      hasCustomLegacyBg ? autoTextForBg : defaults.operatorsTextColor
    );
    const chatBgColor = sanitizeHexColor(
      parsed?.chatBgColor,
      hasCustomLegacyBg ? backgroundColor : defaults.chatBgColor
    );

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
      operatorDurationFontSize:
        parsed?.operatorDurationFontSize !== undefined
          ? clampDurationFontSize(
              Number(parsed.operatorDurationFontSize),
              defaults.operatorDurationFontSize
            )
          : defaults.operatorDurationFontSize,
      operatorCardStyle: parsed?.operatorCardStyle === 'grid' ? 'grid' : 'row',
      arizaRowFontSize: clampFontSize(
        Number(parsed?.arizaRowFontSize),
        defaults.arizaRowFontSize
      ),
      messageFontSize: clampFontSize(
        Number(parsed?.messageFontSize),
        defaults.messageFontSize
      ),
      chatWidthPercent:
        parsed?.chatWidthPercent !== undefined
          ? clampChatWidthPercent(Number(parsed.chatWidthPercent), defaults.chatWidthPercent)
          : defaults.chatWidthPercent,
      chatStyle: parsed?.chatStyle === 'whatsapp' ? 'whatsapp' : 'classic',
      backgroundColor,
      headerBgColor,
      headerTextColor,
      operatorsBgColor,
      operatorsTextColor,
      chatBgColor,
      chatCardBgColor: sanitizeHexColor(parsed?.chatCardBgColor, defaults.chatCardBgColor),
      chatTextColor: sanitizeHexColor(parsed?.chatTextColor, defaults.chatTextColor),
      secondScreenLayout: sanitizeLayout(parsed?.secondScreenLayout),
    };
  } catch {
    return defaults;
  }
}

export function saveFontSettings(settings: FontSettings, mode: ScreenMode = 'tumu'): void {
  try {
    localStorage.setItem(getStorageKeyForMode(mode), JSON.stringify(settings));
  } catch {
    // localStorage erişilemiyorsa sessizce geç
  }
}

interface FontSettingsMenuProps {
  settings: FontSettings;
  screenMode?: ScreenMode;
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
  messageFontSize: number;
}[] = [
  { label: 'TV Mini', sub: '%45', screenScale: 45, operatorFontSize: 11, arizaRowFontSize: 12, messageFontSize: 11 },
  { label: 'Android TV', sub: '%55', screenScale: 55, operatorFontSize: 12, arizaRowFontSize: 13, messageFontSize: 12 },
  { label: 'TV Orta', sub: '%70', screenScale: 70, operatorFontSize: 14, arizaRowFontSize: 13, messageFontSize: 14 },
  { label: 'PC Normal', sub: '%100', screenScale: 100, operatorFontSize: 14, arizaRowFontSize: 13, messageFontSize: 14 },
];

const QUICK_BG_SWATCHES = [
  '#020617',
  '#000000',
  '#0F172A',
  '#111827',
  '#0B0F14',
  '#161B22',
  '#0C1A2B',
  '#1E293B',
  '#FFFFFF',
  '#F1F5F9',
];

const QUICK_TEXT_SWATCHES = [
  '#FFFFFF',
  '#F8FAFC',
  '#E2E8F0',
  '#22D3EE',
  '#FACC15',
  '#4ADE80',
  '#FB923C',
  '#0F172A',
  '#000000',
];

interface ColorPickerRowProps {
  label: string;
  value: string;
  swatches: string[];
  onChange: (hex: string) => void;
}

const ColorPickerRow: React.FC<ColorPickerRowProps> = ({
  label,
  value,
  swatches,
  onChange,
}) => {
  const normalized = value.toUpperCase();
  return (
    <div className="bg-slate-950/90 border border-slate-800 px-2 py-1.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-bold text-slate-200 truncate">{label}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[9.5px] font-mono text-slate-400">{normalized}</span>
          <label
            className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 cursor-pointer"
            title={`${label} için özel renk seç`}
          >
            <input
              type="color"
              value={normalized}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
              className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
              aria-label={label}
            />
            <span className="text-[9px] font-bold uppercase text-slate-300">Seç</span>
          </label>
        </div>
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        {swatches.map((hex) => {
          const active = normalized === hex.toUpperCase();
          return (
            <button
              key={hex}
              type="button"
              onClick={() => onChange(hex.toUpperCase())}
              style={{ backgroundColor: hex }}
              title={hex}
              className={`w-5 h-5 border cursor-pointer transition-transform ${
                active
                  ? 'border-cyan-400 ring-1 ring-cyan-300 scale-110'
                  : 'border-white/30 hover:scale-105'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};

export const FontSettingsMenu: React.FC<FontSettingsMenuProps> = ({
  settings,
  screenMode = 'tumu',
  onChange,
  onReset,
  onClose,
}) => {
  const [scaleDraft, setScaleDraft] = useState<string>(String(settings.screenScale));
  const [opDraft, setOpDraft] = useState<string>(String(settings.operatorFontSize));
  const [durDraft, setDurDraft] = useState<string>(String(settings.operatorDurationFontSize));
  const [arizaDraft, setArizaDraft] = useState<string>(String(settings.arizaRowFontSize));
  const [msgDraft, setMsgDraft] = useState<string>(String(settings.messageFontSize));
  const [chatWidthDraft, setChatWidthDraft] = useState<string>(String(settings.chatWidthPercent));
  const [isColorDropdownOpen, setIsColorDropdownOpen] = useState<boolean>(false);
  const [isColorsSectionOpen, setIsColorsSectionOpen] = useState<boolean>(screenMode === 'ekip');

  const lightBg = isLightColor(settings.backgroundColor);
  const selectedColorName = getBackgroundColorName(settings.backgroundColor);
  const isSecondScreen = screenMode === 'ekip';

  useEffect(() => {
    setScaleDraft(String(settings.screenScale));
  }, [settings.screenScale]);

  useEffect(() => {
    setOpDraft(String(settings.operatorFontSize));
  }, [settings.operatorFontSize]);

  useEffect(() => {
    setDurDraft(String(settings.operatorDurationFontSize));
  }, [settings.operatorDurationFontSize]);

  useEffect(() => {
    setArizaDraft(String(settings.arizaRowFontSize));
  }, [settings.arizaRowFontSize]);

  useEffect(() => {
    setMsgDraft(String(settings.messageFontSize));
  }, [settings.messageFontSize]);

  useEffect(() => {
    setChatWidthDraft(String(settings.chatWidthPercent));
  }, [settings.chatWidthPercent]);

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

  const updateDurationSize = (val: number) => {
    onChange({
      ...settings,
      operatorDurationFontSize: clampDurationFontSize(val, settings.operatorDurationFontSize),
    });
  };

  const updateArizaSize = (val: number) => {
    onChange({
      ...settings,
      arizaRowFontSize: clampFontSize(val, settings.arizaRowFontSize),
    });
  };

  const updateMessageSize = (val: number) => {
    onChange({
      ...settings,
      messageFontSize: clampFontSize(val, settings.messageFontSize),
    });
  };

  const updateChatWidth = (val: number) => {
    onChange({
      ...settings,
      chatWidthPercent: clampChatWidthPercent(val, settings.chatWidthPercent),
    });
  };

  const applyGlobalBackground = (nextBg: string) => {
    const upper = nextBg.toUpperCase();
    const prevBg = settings.backgroundColor.toUpperCase();
    const nextIsLight = isLightColor(upper);
    const autoText = nextIsLight ? '#0F172A' : '#F8FAFC';

    onChange({
      ...settings,
      backgroundColor: upper,
      headerBgColor:
        settings.headerBgColor.toUpperCase() === prevBg ? upper : settings.headerBgColor,
      headerTextColor:
        settings.headerBgColor.toUpperCase() === prevBg ? autoText : settings.headerTextColor,
      operatorsBgColor:
        settings.operatorsBgColor.toUpperCase() === prevBg ? upper : settings.operatorsBgColor,
      operatorsTextColor:
        settings.operatorsBgColor.toUpperCase() === prevBg ? autoText : settings.operatorsTextColor,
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

  const commitDurDraft = () => {
    const parsed = parseInt(durDraft, 10);
    const next = clampDurationFontSize(parsed, settings.operatorDurationFontSize);
    updateDurationSize(next);
    setDurDraft(String(next));
  };

  const commitArizaDraft = () => {
    const parsed = parseInt(arizaDraft, 10);
    const next = clampFontSize(parsed, settings.arizaRowFontSize);
    updateArizaSize(next);
    setArizaDraft(String(next));
  };

  const commitMsgDraft = () => {
    const parsed = parseInt(msgDraft, 10);
    const next = clampFontSize(parsed, settings.messageFontSize);
    updateMessageSize(next);
    setMsgDraft(String(next));
  };

  const commitChatWidthDraft = () => {
    const parsed = parseInt(chatWidthDraft, 10);
    const next = clampChatWidthPercent(parsed, settings.chatWidthPercent);
    updateChatWidth(next);
    setChatWidthDraft(String(next));
  };

  return (
    <div
      role="dialog"
      aria-label="Android TV, Renk ve Yazı Boyutu Ayarları"
      style={{ backgroundColor: settings.backgroundColor }}
      className={`fixed top-3 right-3 z-50 w-[320px] sm:w-[395px] max-h-[92vh] overflow-y-auto border-2 shadow-2xl select-none transition-colors duration-200 ${
        lightBg
          ? 'border-black/60 text-black'
          : 'border-cyan-500/85 text-slate-100'
      }`}
    >
      {/* Başlık */}
      <div
        style={{ backgroundColor: settings.backgroundColor }}
        className={`border-b px-3 py-2 flex items-center justify-between gap-2 sticky top-0 z-10 ${
          lightBg ? 'border-black/20' : 'border-white/15'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Type className={`w-4 h-4 shrink-0 ${lightBg ? 'text-black' : 'text-cyan-400'}`} />
          <div className="min-w-0">
            <div
              className={`text-xs font-black uppercase tracking-wider truncate ${
                lightBg ? 'text-black' : 'text-white'
              }`}
            >
              {isSecondScreen ? '2. MONİTÖR RENK & YAZI AYARLARI' : 'TV ÖLÇEK, RENK & YAZI AYARLARI'}
            </div>
            <div className={`text-[9.5px] font-bold ${lightBg ? 'text-black/65' : 'text-cyan-300/80'}`}>
              {isSecondScreen
                ? 'Bu ayarlar yalnızca 2. monitöre (Ekip & Sohbet) kaydedilir'
                : '1. Monitör / Birleşik Ekran ayarları'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`p-1 border transition-colors cursor-pointer shrink-0 ${
            lightBg
              ? 'bg-black/10 hover:bg-black/20 text-black border-black/25'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border-slate-700'
          }`}
          title="Kapat (ESC)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* İçerik */}
      <div className="p-3 space-y-3">
        {/* 2. Monitör Yerleşim Modu (Otomatik / Yan Yana / Üst-Alt) */}
        <div className="bg-slate-900/90 border border-cyan-500/40 p-2.5 space-y-2 text-slate-100">
          <div className="flex items-center gap-1.5 text-xs font-black uppercase text-cyan-300 tracking-wide">
            <Monitor className="w-3.5 h-3.5 shrink-0" />
            <span>2. Monitör Yerleşimi</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'auto', label: 'Otomatik', icon: Monitor },
                { id: 'horizontal', label: 'Yan Yana', icon: Columns2 },
                { id: 'vertical', label: 'Üst-Alt', icon: Rows2 },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = settings.secondScreenLayout === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChange({ ...settings, secondScreenLayout: id })}
                  className={`px-2 py-1.5 border flex items-center justify-center gap-1 text-[10.5px] font-black uppercase cursor-pointer transition-colors ${
                    active
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                      : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hızlı Android TV / PC Ön Ayarları */}
        <div className="space-y-1.5">
          <div
            className={`text-[10px] font-bold uppercase tracking-wider ${
              lightBg ? 'text-black/75' : 'text-slate-300'
            }`}
          >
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
                      messageFontSize: preset.messageFontSize,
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
        <div className="bg-slate-900/90 border border-emerald-500/40 p-2.5 space-y-2 text-slate-100">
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
        {screenMode !== 'arizalar' && (
          <div className="bg-slate-900/80 border border-slate-800 p-2.5 space-y-2 text-slate-100">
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

            {/* Bakım Opları Kart Düzeni (Geniş Satır / 2 Sütun Kart) */}
            <div className="pt-2 border-t border-slate-800/90 space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Bakım Opları Kart Düzeni
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, operatorCardStyle: 'row' })}
                  className={`h-8 px-2 border flex items-center justify-center gap-1.5 text-[10.5px] font-black uppercase tracking-wide cursor-pointer transition-colors whitespace-nowrap ${
                    settings.operatorCardStyle === 'row'
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
                  }`}
                >
                  <LayoutList className="w-3.5 h-3.5 shrink-0" />
                  <span>Geniş Satır</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, operatorCardStyle: 'grid' })}
                  className={`h-8 px-2 border flex items-center justify-center gap-1.5 text-[10.5px] font-black uppercase tracking-wide cursor-pointer transition-colors whitespace-nowrap ${
                    settings.operatorCardStyle === 'grid'
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span>2 Sütun Kart</span>
                </button>
              </div>
            </div>

            {/* Süre Yazı Boyutu (20 dk) — 14px - 72px */}
            <div className="pt-2 border-t border-slate-800/90 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="operator-duration-font-range"
                  className="flex items-center gap-1.5 text-[11px] font-black uppercase text-emerald-300 tracking-wide"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Süre Yazı Boyutu (20 dk)</span>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateDurationSize(settings.operatorDurationFontSize - 2)}
                    disabled={settings.operatorDurationFontSize <= MIN_DURATION_FONT_SIZE}
                    className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                    title="Süreyi Küçült (-2px)"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={MIN_DURATION_FONT_SIZE}
                    max={MAX_DURATION_FONT_SIZE}
                    value={durDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setDurDraft(raw);
                      const n = parseInt(raw, 10);
                      if (
                        !Number.isNaN(n) &&
                        n >= MIN_DURATION_FONT_SIZE &&
                        n <= MAX_DURATION_FONT_SIZE
                      ) {
                        updateDurationSize(n);
                      }
                    }}
                    onBlur={commitDurDraft}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitDurDraft();
                    }}
                    className="w-14 h-7 bg-slate-950 border border-emerald-500/60 text-center font-mono text-xs font-black text-emerald-300 focus:outline-none focus:border-emerald-400"
                    aria-label="Süre Yazı Boyutu (px)"
                  />
                  <button
                    type="button"
                    onClick={() => updateDurationSize(settings.operatorDurationFontSize + 2)}
                    disabled={settings.operatorDurationFontSize >= MAX_DURATION_FONT_SIZE}
                    className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                    title="Süreyi Büyüt (+2px)"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[10px] font-mono text-slate-400 ml-0.5">px</span>
                </div>
              </div>

              <input
                id="operator-duration-font-range"
                type="range"
                min={MIN_DURATION_FONT_SIZE}
                max={MAX_DURATION_FONT_SIZE}
                step={1}
                value={settings.operatorDurationFontSize}
                onChange={(e) => updateDurationSize(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer h-2 bg-slate-800"
              />

              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span>{MIN_DURATION_FONT_SIZE} px</span>
                <span>40 px (2. Ekran)</span>
                <span>{MAX_DURATION_FONT_SIZE} px</span>
              </div>
            </div>
          </div>
        )}

        {/* 3. Arıza Satırları Yazı Boyutu */}
        {screenMode !== 'ekip' && (
          <div className="bg-slate-900/80 border border-slate-800 p-2.5 space-y-2 text-slate-100">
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
        )}

        {/* 4. Ekip Sohbeti Mesaj Yazı Boyutu */}
        {screenMode !== 'arizalar' && (
          <div className="bg-slate-900/80 border border-slate-800 p-2.5 space-y-2 text-slate-100">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="message-font-range"
                className="flex items-center gap-1.5 text-xs font-black uppercase text-sky-300 tracking-wide"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Ekip Mesajları</span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => updateMessageSize(settings.messageFontSize - 1)}
                  disabled={settings.messageFontSize <= MIN_FONT_SIZE}
                  className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                  title="Küçült"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={MIN_FONT_SIZE}
                  max={MAX_FONT_SIZE}
                  value={msgDraft}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setMsgDraft(raw);
                    const n = parseInt(raw, 10);
                    if (!Number.isNaN(n) && n >= MIN_FONT_SIZE && n <= MAX_FONT_SIZE) {
                      updateMessageSize(n);
                    }
                  }}
                  onBlur={commitMsgDraft}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitMsgDraft();
                  }}
                  className="w-14 h-7 bg-slate-950 border border-sky-500/60 text-center font-mono text-xs font-black text-sky-300 focus:outline-none focus:border-sky-400"
                  aria-label="Ekip Mesajları Yazı Boyutu (px)"
                />
                <button
                  type="button"
                  onClick={() => updateMessageSize(settings.messageFontSize + 1)}
                  disabled={settings.messageFontSize >= MAX_FONT_SIZE}
                  className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                  title="Büyüt"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <span className="text-[10px] font-mono text-slate-400 ml-0.5">px</span>
              </div>
            </div>

            <input
              id="message-font-range"
              type="range"
              min={MIN_FONT_SIZE}
              max={MAX_FONT_SIZE}
              step={1}
              value={settings.messageFontSize}
              onChange={(e) => updateMessageSize(Number(e.target.value))}
              className="w-full accent-sky-400 cursor-pointer h-2 bg-slate-800"
            />

            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>{MIN_FONT_SIZE} px</span>
              <span>32 px</span>
              <span>{MAX_FONT_SIZE} px</span>
            </div>

            {/* Ekip Sohbeti Stili (Klasik / WhatsApp Stili) */}
            <div className="pt-2 border-t border-slate-800/90 space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Ekip Sohbeti Stili
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, chatStyle: 'classic' })}
                  className={`h-8 px-2 border flex items-center justify-center gap-1.5 text-[10.5px] font-black uppercase tracking-wide cursor-pointer transition-colors whitespace-nowrap ${
                    settings.chatStyle === 'classic'
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>Klasik</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, chatStyle: 'whatsapp' })}
                  className={`h-8 px-2 border flex items-center justify-center gap-1.5 text-[10.5px] font-black uppercase tracking-wide cursor-pointer transition-colors whitespace-nowrap ${
                    settings.chatStyle === 'whatsapp'
                      ? 'bg-[#00A884]/25 border-[#00A884] text-[#5EEAD4]'
                      : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
                  }`}
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>WhatsApp Stili</span>
                </button>
              </div>
            </div>

            {/* Ekip Sohbeti Genişliği (%) — 15% - 75% */}
            <div className="pt-2 border-t border-slate-800/90 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="chat-width-range"
                  className="flex items-center gap-1.5 text-[11px] font-black uppercase text-sky-300 tracking-wide"
                >
                  <MoveHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Sohbet Ekranı Genişliği</span>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateChatWidth(settings.chatWidthPercent - 5)}
                    disabled={settings.chatWidthPercent <= MIN_CHAT_WIDTH_PCT}
                    className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                    title="Daralt (-%5)"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={MIN_CHAT_WIDTH_PCT}
                    max={MAX_CHAT_WIDTH_PCT}
                    value={chatWidthDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setChatWidthDraft(raw);
                      const n = parseInt(raw, 10);
                      if (
                        !Number.isNaN(n) &&
                        n >= MIN_CHAT_WIDTH_PCT &&
                        n <= MAX_CHAT_WIDTH_PCT
                      ) {
                        updateChatWidth(n);
                      }
                    }}
                    onBlur={commitChatWidthDraft}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitChatWidthDraft();
                    }}
                    className="w-14 h-7 bg-slate-950 border border-sky-500/60 text-center font-mono text-xs font-black text-sky-300 focus:outline-none focus:border-sky-400"
                    aria-label="Ekip Sohbeti Genişliği (%)"
                  />
                  <button
                    type="button"
                    onClick={() => updateChatWidth(settings.chatWidthPercent + 5)}
                    disabled={settings.chatWidthPercent >= MAX_CHAT_WIDTH_PCT}
                    className="w-7 h-7 flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-35 border border-slate-700 text-white cursor-pointer"
                    title="Genişlet (+%5)"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[10px] font-mono text-slate-400 ml-0.5">%</span>
                </div>
              </div>

              <input
                id="chat-width-range"
                type="range"
                min={MIN_CHAT_WIDTH_PCT}
                max={MAX_CHAT_WIDTH_PCT}
                step={1}
                value={settings.chatWidthPercent}
                onChange={(e) => updateChatWidth(Number(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer h-2 bg-slate-800"
              />

              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span>%{MIN_CHAT_WIDTH_PCT} (Dar)</span>
                <span>%{isSecondScreen ? 45 : 22} (Varsayılan)</span>
                <span>%{MAX_CHAT_WIDTH_PCT} (Geniş)</span>
              </div>
            </div>
          </div>
        )}

        {/* 5. Renkler & Görünüm (Genel + Panel Bazlı Bağımsız Renk Özelleştirme) */}
        <div className="bg-slate-900/90 border border-purple-500/40 p-2.5 space-y-2 text-slate-100">
          <button
            type="button"
            onClick={() => setIsColorsSectionOpen((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            aria-expanded={isColorsSectionOpen}
          >
            <div className="flex items-center gap-1.5 text-xs font-black uppercase text-purple-300 tracking-wide">
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span>Renkler & Görünüm</span>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-slate-300">
              <span>{isColorsSectionOpen ? 'Gizle' : 'Özelleştir'}</span>
              {isColorsSectionOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {/* Genel Arka Plan Hızlı Açılır Seçici */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsColorDropdownOpen((prev) => !prev)}
              aria-expanded={isColorDropdownOpen}
              className="flex-1 h-8 px-2 bg-slate-950 hover:bg-slate-900 border border-slate-700 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  style={{ backgroundColor: settings.backgroundColor }}
                  className="w-4 h-4 shrink-0 border border-white/40 shadow-xs"
                />
                <span className="text-[11px] font-bold text-white truncate">
                  Genel: {selectedColorName}
                </span>
              </div>
              {isColorDropdownOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </button>

            <label
              className="h-8 px-2 bg-slate-950 hover:bg-slate-900 border border-slate-700 flex items-center gap-1 cursor-pointer shrink-0"
              title="Genel arka plan için özel renk seçin"
            >
              <input
                type="color"
                value={settings.backgroundColor}
                onChange={(e) => applyGlobalBackground(e.target.value)}
                className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                aria-label="Özel Genel Arka Plan Rengi"
              />
              <span className="text-[10px] font-bold uppercase text-slate-300">Özel</span>
            </label>
          </div>

          {isColorDropdownOpen && (
            <div className="max-h-44 overflow-y-auto bg-slate-950 border border-slate-700 divide-y divide-slate-800/80">
              {BACKGROUND_COLOR_OPTIONS.map((color) => {
                const isSelected =
                  settings.backgroundColor.toUpperCase() === color.hex.toUpperCase();
                return (
                  <button
                    key={color.hex}
                    type="button"
                    onClick={() => {
                      applyGlobalBackground(color.hex);
                      setIsColorDropdownOpen(false);
                    }}
                    className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-500/20 text-white'
                        : 'hover:bg-slate-900 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{ backgroundColor: color.hex }}
                        className="w-4 h-4 shrink-0 border border-white/40 shadow-xs"
                      />
                      <span className="text-xs font-bold truncate">{color.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-mono text-slate-400">{color.hex}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Panel Bazlı Ayrıntılı Renk Seçiciler */}
          {isColorsSectionOpen && (
            <div className="space-y-1.5 pt-1 border-t border-slate-800">
              <ColorPickerRow
                label="Üst Menü Arka Plan"
                value={settings.headerBgColor}
                swatches={QUICK_BG_SWATCHES}
                onChange={(hex) => onChange({ ...settings, headerBgColor: hex })}
              />
              <ColorPickerRow
                label="Üst Menü Yazı Rengi"
                value={settings.headerTextColor}
                swatches={QUICK_TEXT_SWATCHES}
                onChange={(hex) => onChange({ ...settings, headerTextColor: hex })}
              />
              {screenMode !== 'arizalar' && (
                <>
                  <ColorPickerRow
                    label="Bakım Opları Arka Plan"
                    value={settings.operatorsBgColor}
                    swatches={QUICK_BG_SWATCHES}
                    onChange={(hex) => onChange({ ...settings, operatorsBgColor: hex })}
                  />
                  <ColorPickerRow
                    label="Bakım Opları Yazı Rengi"
                    value={settings.operatorsTextColor}
                    swatches={QUICK_TEXT_SWATCHES}
                    onChange={(hex) => onChange({ ...settings, operatorsTextColor: hex })}
                  />
                  <ColorPickerRow
                    label="Ekip Sohbeti Arka Plan"
                    value={settings.chatBgColor}
                    swatches={QUICK_BG_SWATCHES}
                    onChange={(hex) => onChange({ ...settings, chatBgColor: hex })}
                  />
                  <ColorPickerRow
                    label="Sohbet Mesaj Kutusu"
                    value={settings.chatCardBgColor}
                    swatches={QUICK_BG_SWATCHES}
                    onChange={(hex) => onChange({ ...settings, chatCardBgColor: hex })}
                  />
                  <ColorPickerRow
                    label="Sohbet Mesaj Yazı Rengi"
                    value={settings.chatTextColor}
                    swatches={QUICK_TEXT_SWATCHES}
                    onChange={(hex) => onChange({ ...settings, chatTextColor: hex })}
                  />
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Alt İşlem Çubuğu */}
      <div
        style={{ backgroundColor: settings.backgroundColor }}
        className={`border-t px-3 py-2 flex items-center justify-between gap-2 sticky bottom-0 ${
          lightBg ? 'border-black/20' : 'border-white/15'
        }`}
      >
        <button
          type="button"
          onClick={onReset}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[11px] font-bold uppercase transition-colors cursor-pointer ${
            lightBg
              ? 'bg-black/10 hover:bg-black/20 border-black/30 text-black'
              : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-300'
          }`}
        >
          <RotateCcw className="w-3 h-3" />
          <span>Varsayılanlara Sıfırla</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 bg-cyan-500 hover:bg-cyan-400 text-black text-[11px] font-black uppercase transition-colors cursor-pointer"
        >
          Tamam
        </button>
      </div>
    </div>
  );
};
