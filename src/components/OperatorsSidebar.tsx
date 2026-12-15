import React, { useMemo } from 'react';
import { Wrench, User } from 'lucide-react';
import { Ariza, Operator } from '../types';
import { getActiveTechnicians, getArizaStatusInfo } from '../utils/technicians';
import { formatElapsedTime } from '../utils/date';

interface OperatorsSidebarProps {
  operators: Operator[];
  fallbackOperatorNames?: string[];
  activeFaults: Ariza[];
  onSelectAriza: (ariza: Ariza) => void;
}

interface OperatorStatusItem {
  id: string;
  name: string;
  roleLabel: string;
  isBusy: boolean;
  interventionRole: 'ANA' | 'YRD' | null;
  activeArizalar: Ariza[];
}

function normalizeName(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export const OperatorsSidebar: React.FC<OperatorsSidebarProps> = ({
  operators,
  fallbackOperatorNames = [],
  activeFaults,
  onSelectAriza,
}) => {
  const operatorItems = useMemo<OperatorStatusItem[]>(() => {
    // 1. Sadece aktif müdahalede (MÜDAHALE / MÜDAHALE EDİLİYOR) olan arızalardaki operatörleri haritala
    const busyMap = new Map<
      string,
      { displayName: string; role: 'ANA' | 'YRD'; arizalar: Ariza[] }
    >();

    activeFaults.forEach((ariza) => {
      const statusInfo = getArizaStatusInfo(ariza);
      if (!statusInfo.isUnderIntervention) return;

      const { anaBakimci, yardimciBakimcilar } = getActiveTechnicians(ariza);

      if (anaBakimci && anaBakimci.trim()) {
        const key = normalizeName(anaBakimci);
        const existing = busyMap.get(key);
        if (existing) {
          existing.role = 'ANA';
          if (!existing.arizalar.some((a) => a.id === ariza.id)) {
            existing.arizalar.push(ariza);
          }
        } else {
          busyMap.set(key, {
            displayName: anaBakimci.trim(),
            role: 'ANA',
            arizalar: [ariza],
          });
        }
      }

      yardimciBakimcilar.forEach((helper) => {
        if (!helper || !helper.trim()) return;
        const key = normalizeName(helper);
        const existing = busyMap.get(key);
        if (existing) {
          if (!existing.arizalar.some((a) => a.id === ariza.id)) {
            existing.arizalar.push(ariza);
          }
        } else {
          busyMap.set(key, {
            displayName: helper.trim(),
            role: 'YRD',
            arizalar: [ariza],
          });
        }
      });
    });

    // 2. Temel operatör listesini oluştur (önce settings/config.operators, yoksa fallback listesi)
    const baseList: { id: string; name: string; roleLabel: string }[] = [];
    const seenKeys = new Set<string>();

    if (operators.length > 0) {
      operators.forEach((op, idx) => {
        const cleanName = (op.name || '').trim();
        if (!cleanName) return;
        const key = normalizeName(cleanName);
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        baseList.push({
          id: op.id || `op-${idx}`,
          name: cleanName,
          roleLabel: op.role === 'admin' ? 'YÖNETİCİ' : 'TEKNİSYEN',
        });
      });
    } else {
      fallbackOperatorNames.forEach((name, idx) => {
        const cleanName = (name || '').trim();
        if (!cleanName) return;
        const key = normalizeName(cleanName);
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        baseList.push({
          id: `fallback-op-${idx}`,
          name: cleanName,
          roleLabel: 'TEKNİSYEN',
        });
      });
    }

    // 3. Aktif müdahalede olup ayarlar listesinde bulunmayan operatör varsa yine de göster
    busyMap.forEach((entry, key) => {
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        baseList.push({
          id: `live-op-${key}`,
          name: entry.displayName,
          roleLabel: 'TEKNİSYEN',
        });
      }
    });

    // 4. Durumlarıyla birleştir ve müdahaledekileri en üste sırala
    const combined: OperatorStatusItem[] = baseList.map((op) => {
      const key = normalizeName(op.name);
      const busyInfo = busyMap.get(key);
      return {
        id: op.id,
        name: op.name,
        roleLabel: op.roleLabel,
        isBusy: Boolean(busyInfo && busyInfo.arizalar.length > 0),
        interventionRole: busyInfo ? busyInfo.role : null,
        activeArizalar: busyInfo ? busyInfo.arizalar : [],
      };
    });

    combined.sort((a, b) => {
      if (a.isBusy !== b.isBusy) return a.isBusy ? -1 : 1;
      return 0;
    });

    return combined;
  }, [operators, fallbackOperatorNames, activeFaults]);

  const busyCount = operatorItems.filter((op) => op.isBusy).length;

  return (
    <aside className="w-48 sm:w-56 shrink-0 bg-slate-950 border-r-2 border-slate-800 flex flex-col select-none overflow-hidden">
      {/* Sol Panel Başlığı */}
      <div className="bg-slate-900 border-b border-slate-700/90 px-2.5 py-1.5 flex items-center justify-between gap-1 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Wrench className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-[11px] font-black uppercase tracking-wide text-white truncate">
            OPERATÖRLER
          </span>
        </div>
        <span
          className={`px-1.5 py-0.5 text-[10px] font-mono font-black border shrink-0 ${
            busyCount > 0
              ? 'bg-cyan-950 text-cyan-300 border-cyan-400/70'
              : 'bg-slate-950 text-slate-400 border-slate-700'
          }`}
          title="Müdahaledeki Operatör / Toplam Operatör"
        >
          {busyCount}/{operatorItems.length}
        </span>
      </div>

      {/* Aşağı Doğru Operatör Listesi */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
        {operatorItems.length === 0 ? (
          <div className="p-3 text-center text-[10px] font-bold text-slate-500 uppercase">
            Operatör kaydı bulunamadı
          </div>
        ) : (
          operatorItems.map((op) => {
            const primaryAriza = op.activeArizalar[0] || null;
            const extraCount = op.activeArizalar.length > 1 ? op.activeArizalar.length - 1 : 0;
            const elapsed = primaryAriza ? formatElapsedTime(primaryAriza.startedAt || primaryAriza.createdAt) : null;

            return (
              <div
                key={op.id}
                onClick={() => {
                  if (primaryAriza) {
                    onSelectAriza(primaryAriza);
                  }
                }}
                title={
                  primaryAriza
                    ? `${op.name} • Müdahale: ${primaryAriza.machine} (Detay için tıklayın)`
                    : `${op.name} • Müsait`
                }
                className={`px-2.5 py-2 transition-colors border-l-4 ${
                  op.isBusy
                    ? 'bg-cyan-950/90 border-l-cyan-400 hover:bg-cyan-900/90 cursor-pointer ring-1 ring-inset ring-cyan-400/35'
                    : 'bg-slate-950 border-l-slate-700/80 hover:bg-slate-900/60'
                }`}
              >
                {/* 1. Satır: Durum Noktası + Operatör Adı + Durum Rozeti */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {op.isBusy ? (
                      <span className="relative flex h-2.5 w-2.5 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-85" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400" />
                      </span>
                    ) : (
                      <User className="w-3 h-3 text-slate-500 shrink-0" />
                    )}
                    <span
                      className={`text-[11.5px] uppercase tracking-tight truncate ${
                        op.isBusy ? 'font-black text-white' : 'font-bold text-slate-300'
                      }`}
                    >
                      {op.name}
                    </span>
                  </div>

                  {op.isBusy ? (
                    <span className="shrink-0 bg-cyan-400 text-slate-950 text-[9px] font-black uppercase px-1.5 py-0.5 tracking-wide leading-none shadow-xs">
                      {op.interventionRole === 'YRD' ? 'YRD • MÜDAHALE' : 'MÜDAHALE'}
                    </span>
                  ) : (
                    <span className="shrink-0 bg-slate-900 text-emerald-400/80 border border-slate-800 text-[8.5px] font-bold uppercase px-1 py-0.5 leading-none">
                      MÜSAİT
                    </span>
                  )}
                </div>

                {/* 2. Satır: Müdahalede ise hangi makinede olduğu net şekilde görünür */}
                {op.isBusy && primaryAriza && (
                  <div className="mt-1.5 pl-4 flex flex-col gap-0.5">
                    <div className="text-[10.5px] font-extrabold text-cyan-200 uppercase leading-tight truncate">
                      {primaryAriza.machine}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono text-cyan-300/85">
                      <span className="truncate font-sans text-slate-300">
                        {primaryAriza.description || primaryAriza.jobType}
                      </span>
                      <span className="shrink-0 font-bold text-cyan-300">
                        {elapsed?.text}
                        {extraCount > 0 ? ` (+${extraCount})` : ''}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Alt Özet Çubuğu */}
      <div className="bg-slate-900/90 border-t border-slate-800 px-2.5 py-1 flex items-center justify-between text-[9.5px] font-bold uppercase shrink-0">
        <span className="text-cyan-300">MÜDAHALE: {busyCount}</span>
        <span className="text-slate-400">MÜSAİT: {operatorItems.length - busyCount}</span>
      </div>
    </aside>
  );
};
