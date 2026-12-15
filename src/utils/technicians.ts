import { Ariza, Intervention } from '../types';

export interface ActiveTechnicians {
  anaBakimci: string;
  yardimciBakimcilar: string[];
}

/**
 * Kişi adını kısa formata çevirir: "FUAT ÇETİN" -> "F.ÇETİN", "HÜSEYİN YAVUZ" -> "H.YAVUZ".
 * Türkçe büyük harf dönüşümünü (i -> İ, ı -> I) doğru uygular.
 */
export function formatShortName(rawName?: string | null): string {
  if (!rawName || typeof rawName !== 'string') return '';
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  // Zaten "F.Çetin" veya "F. Çetin" formatındaysa tekilleştir
  const compactDotMatch = cleaned.match(/^([^\s.]+)\.\s*(.+)$/);
  if (compactDotMatch) {
    const initial = compactDotMatch[1].charAt(0).toLocaleUpperCase('tr-TR');
    const restParts = compactDotMatch[2].trim().split(' ');
    const surname = restParts[restParts.length - 1].toLocaleUpperCase('tr-TR');
    return `${initial}.${surname}`;
  }

  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length === 1) {
    return parts[0].toLocaleUpperCase('tr-TR');
  }

  const firstInitial = parts[0].charAt(0).toLocaleUpperCase('tr-TR');
  const lastName = parts[parts.length - 1].toLocaleUpperCase('tr-TR');
  return `${firstInitial}.${lastName}`;
}

/**
 * Bir arızadaki ANLIK AKTİF Ana Bakımcı ve Yardımcı Bakımcıları veritabanına birebir uygun tespit eder.
 * - Veritabanındaki `assignedTo` ve `helpers` alanları anlık yetkili durumdur (`helpers: []` ise aktif yardımcı YOKTUR).
 * - `interventions[]` geçmişte tamamlanmış (`endedAt` dolu) kayıtları içerir; tamamlanmış kayıtlar asla aktif yardımcı olarak gösterilmez.
 */
export function getActiveTechnicians(ariza: Ariza): ActiveTechnicians {
  // 1. Anlık Ana Bakımcı Tespiti
  // Veritabanında assignedTo açıkça null ise (örn. Arıza Devri / Bekliyor) aktif ana bakımcı yoktur.
  let anaBakimci = '';
  if (ariza.assignedTo === null) {
    anaBakimci = '';
  } else {
    anaBakimci = (
      ariza.assignedTo ||
      ariza.anaBakimci ||
      ariza.startedBy ||
      (ariza as any).mainOperator ||
      ''
    ).trim();
  }

  // 2. Anlık Yardımcı Bakımcı Tespiti
  let helpers: string[] = [];

  if (ariza.hasExplicitHelpersField) {
    // Dokümanda anlık `helpers` dizisi açıkça mevcut: birebir veritabanına güven ([] ise yardımcı yok!)
    helpers = (ariza.helpers || [])
      .filter((h) => typeof h === 'string' && h.trim().length > 0)
      .map((h) => h.trim());
  } else if (Array.isArray(ariza.helpers) && ariza.helpers.length > 0) {
    helpers = ariza.helpers
      .filter((h) => typeof h === 'string' && h.trim().length > 0)
      .map((h) => h.trim());
  } else if (Array.isArray((ariza as any).yardimciBakimci) && (ariza as any).yardimciBakimci.length > 0) {
    helpers = (ariza as any).yardimciBakimci
      .filter((h: any) => typeof h === 'string' && h.trim().length > 0)
      .map((h: any) => h.trim());
  } else if (typeof (ariza as any).yardimciBakimci === 'string' && (ariza as any).yardimciBakimci.trim()) {
    helpers = [(ariza as any).yardimciBakimci.trim()];
  } else if (Array.isArray(ariza.interventions) && ariza.interventions.length > 0) {
    // Yalnızca `helpers` alanı hiç olmayan eski format kayıtlarda, HENÜZ BİTMEMİŞ (`endedAt` olmayan) aktif yardımcıları oku
    const activeHelpersMap = new Map<string, string>();
    ariza.interventions.forEach((inv: Intervention) => {
      if (inv.endedAt) return; // Tamamlanmış geçmiş kayıt — aktif değil!
      const op = (inv.operator || '').trim();
      if (!op) return;

      const combined = `${inv.action || ''} ${inv.logAction || ''} ${inv.actionTaken || ''} ${inv.status || ''} ${inv.role || ''}`.toLocaleLowerCase('tr-TR');
      const isLeaving =
        combined.includes('ayrıl') ||
        combined.includes('ayrildi') ||
        combined.includes('bırak') ||
        combined.includes('birakti') ||
        combined.includes('çık') ||
        combined.includes('cikti') ||
        combined.includes('duraklat') ||
        combined.includes('paused') ||
        combined.includes('devret');

      const isHelper = (inv.role || '').toLocaleLowerCase('tr-TR').includes('yardım') || combined.includes('yardım');
      const key = op.toLocaleLowerCase('tr-TR');

      if (isLeaving) {
        activeHelpersMap.delete(key);
      } else if (isHelper) {
        activeHelpersMap.set(key, op);
      }
    });
    helpers = Array.from(activeHelpersMap.values());
  }

  // 3. Duraklatılan operatörler (pausedOperators) filtresi
  if (Array.isArray(ariza.pausedOperators) && ariza.pausedOperators.length > 0) {
    const paused = new Set(ariza.pausedOperators.map((p) => p.trim().toLocaleLowerCase('tr-TR')));
    helpers = helpers.filter((h) => !paused.has(h.toLocaleLowerCase('tr-TR')));
  }

  // 4. Tekilleştir ve Ana Bakımcı ile aynı kişiyi çıkar
  const seen = new Set<string>();
  const anaLower = anaBakimci.toLocaleLowerCase('tr-TR');
  helpers = helpers.filter((h) => {
    const key = h.toLocaleLowerCase('tr-TR');
    if (!key || key === anaLower || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    anaBakimci,
    yardimciBakimcilar: helpers,
  };
}

/**
 * Metnin arızanın kapatıldığını, çözüldüğünü veya tamamlandığını belirten
 * bir durum olup olmadığını (Kapalı, Kapatıldı, Kapandı, Tamamlandı, Çözüldü vb.)
 * Türkçe karakter duyarlılığı ve tüm varyasyonlarla kontrol eder.
 */
export function isClosedStatusText(val: any): boolean {
  if (!val || typeof val !== 'string') return false;
  const clean = val
    .trim()
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const lower = val.trim().toLowerCase();

  const match = (s: string) =>
    s.includes('kapal') ||
    s.includes('kapat') ||
    s.includes('kapan') ||
    s.includes('tamam') ||
    s.includes('coz') ||
    s.includes('çöz') ||
    s.includes('bitti') ||
    s.includes('sonlan') ||
    s.includes('closed') ||
    s.includes('resolved') ||
    s.includes('completed');

  return match(lower) || match(clean);
}

/**
 * Bir arızanın kapatılıp kapatılmadığını (Kapalı, Kapandı, Kapatıldı, Tamamlandı, Çözüldü vb.)
 * tüm olası durum, kapanış zaman damgası ve müdahale log adımlarına göre kesin olarak tespit eder.
 */
export function isFaultClosed(ariza: Ariza | null | undefined): boolean {
  if (!ariza) return false;

  // 1. Durum metni kontrolü (Kapalı, Kapatıldı, Kapandı, Tamamlandı, Çözüldü vb.)
  const statusStr = (ariza.status || (ariza as any).durum || '').trim();
  if (isClosedStatusText(statusStr)) {
    return true;
  }

  // 2. Çözüm verisi (resolvedData) kontrolü
  if (ariza.resolvedData && typeof ariza.resolvedData === 'object' && Object.keys(ariza.resolvedData).length > 0) {
    return true;
  }

  // 3. Kapatılma zaman damgası veya kapatan operatör kontrolü
  if (
    ariza.closedAt ||
    (ariza as any).resolvedAt ||
    ariza.completedAt ||
    ariza.completedBy ||
    ariza.closedBy ||
    (ariza as any).tamamlanmaTarihi
  ) {
    return true;
  }

  // 4. Müdahale geçmişindeki en son adımın kapatma/çözüm işlemi olup olmadığı kontrolü
  if (Array.isArray(ariza.interventions) && ariza.interventions.length > 0) {
    const last = ariza.interventions[ariza.interventions.length - 1];
    const invStatus = (last.status || (last as any).durum || '').trim();
    if (isClosedStatusText(invStatus)) {
      return true;
    }

    const logAction = (last.logAction || '').trim();
    const actionTaken = (last.actionTaken || '').trim();
    if (isClosedStatusText(logAction) || isClosedStatusText(actionTaken)) {
      return true;
    }

    // Müdahale içindeki yardımcılar objesinde durum "Kapalı" ise
    const invAny = last as any;
    const helperObj = invAny.yardimcilar || invAny['yardımcılar'] || invAny.yardimci;
    if (helperObj && typeof helperObj === 'object' && !Array.isArray(helperObj)) {
      if (isClosedStatusText(helperObj.durum || helperObj.status)) {
        return true;
      }
    }
  }

  return false;
}

export interface ArizaStatusInfo {
  statusText: string;
  isResolved: boolean;
  isWaitingParts: boolean;
  isWaitingService: boolean;
  isHandedOver: boolean;
  isUnderIntervention: boolean;
  isPaused: boolean;
  isOpenWaiting: boolean;
  rawStatus: string;
}

/**
 * Arızanın durumunu DOĞRUDAN VERİTABANINA GÖRE tespit eder.
 * Kullanıcı İsteği: "veri tabaındaki durum ile sendeki farklı veri tabnına göre davran"
 *
 * Veritabanında kayıtlı durum ("Dış Servis Bekliyor", "Parça Bekliyor", "Devredildi",
 * "Duraklatıldı", "Müdahale Ediliyor", "Bekliyor", "Tamamlandı" vb.) ne ise doğrudan o durum kullanılır
 * ve operatör/startedBy var diye durum yapay olarak MÜDAHALE'ye çevrilmez.
 */
export function getArizaStatusInfo(ariza: Ariza | null | undefined): ArizaStatusInfo {
  if (!ariza) {
    return {
      statusText: 'BEKLİYOR',
      isResolved: false,
      isWaitingParts: false,
      isWaitingService: false,
      isHandedOver: false,
      isUnderIntervention: false,
      isPaused: false,
      isOpenWaiting: true,
      rawStatus: '',
    };
  }

  // 1. Kapalı / Çözüldü / Tamamlandı kontrolü (Önce kapatılanlar)
  if (isFaultClosed(ariza)) {
    return {
      statusText: 'KAPANDI',
      isResolved: true,
      isWaitingParts: false,
      isWaitingService: false,
      isHandedOver: false,
      isUnderIntervention: false,
      isPaused: false,
      isOpenWaiting: false,
      rawStatus: 'Kapandı',
    };
  }

  // Veritabanındaki en güncel durum metinlerini al
  // ÖNCELİK 1: Dökümanın kendi güncel durum / status alanı (KOLONLU MATKAP gibi dökümanlarda en yetkili anlık durum)
  // ÖNCELİK 2: Yalnızca dökümanda hiçbir durum yazmıyorsa son müdahale logundaki durum
  const lastInv =
    Array.isArray(ariza.interventions) && ariza.interventions.length > 0
      ? ariza.interventions[ariza.interventions.length - 1]
      : null;

  const docDurum = (ariza.durum || '').trim();
  const docStatus = (ariza.status || '').trim();
  const lastInvStatus = (lastInv ? (lastInv.status || (lastInv as any).durum || '') : '').trim();

  // Veritabanındaki en güncel ham durum metni
  const rawStatus = (docDurum || docStatus || lastInvStatus || '').trim();

  const normalizeStr = (s: string) =>
    s
      .toLocaleLowerCase('tr-TR')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const norm = normalizeStr(rawStatus);

  // 2. KAPALI / ÇÖZÜLDÜ
  if (
    norm.includes('kapan') ||
    norm.includes('tamamlan') ||
    norm.includes('cozul') ||
    norm === 'bitti'
  ) {
    return {
      statusText: 'KAPANDI',
      isResolved: true,
      isWaitingParts: false,
      isWaitingService: false,
      isHandedOver: false,
      isUnderIntervention: false,
      isPaused: false,
      isOpenWaiting: false,
      rawStatus,
    };
  }

  // 3. DIŞ SERVİS BEKLİYOR KONTROLÜ (Veritabanında: "Dış Servis Bekliyor")
  if (
    norm.includes('dis servis') ||
    norm.includes('servis bekliyor') ||
    norm.includes('dis-servis') ||
    norm.includes('serviste')
  ) {
    return {
      statusText: 'DIŞ SERVİS BEKLİYOR',
      isResolved: false,
      isWaitingParts: false,
      isWaitingService: true,
      isHandedOver: false,
      isUnderIntervention: false,
      isPaused: false,
      isOpenWaiting: false,
      rawStatus,
    };
  }

  // 4. PARÇA BEKLİYOR KONTROLÜ (Veritabanında: "Parça Bekliyor", "Yedek Parça")
  if (norm.includes('parca') || norm.includes('yedek')) {
    return {
      statusText: 'PARÇA BEKLİYOR',
      isResolved: false,
      isWaitingParts: true,
      isWaitingService: false,
      isHandedOver: false,
      isUnderIntervention: false,
      isPaused: false,
      isOpenWaiting: false,
      rawStatus,
    };
  }

  // 5. DURAKLATILDI / MOLA KONTROLÜ (Veritabanında: "Duraklatıldı")
  if (
    norm.includes('duraklat') ||
    norm.includes('mola') ||
    norm.includes('pause') ||
    norm === 'durdu'
  ) {
    return {
      statusText: 'DURAKLATILDI',
      isResolved: false,
      isWaitingParts: false,
      isWaitingService: false,
      isHandedOver: false,
      isUnderIntervention: false,
      isPaused: true,
      isOpenWaiting: false,
      rawStatus,
    };
  }

  // 6. DEVREDİLDİ KONTROLÜ
  if (norm.includes('devred') || norm.includes('devir')) {
    return {
      statusText: 'DEVREDİLDİ',
      isResolved: false,
      isWaitingParts: false,
      isWaitingService: false,
      isHandedOver: true,
      isUnderIntervention: false,
      isPaused: false,
      isOpenWaiting: false,
      rawStatus,
    };
  }

  // 7. MÜDAHALE / İŞLEMDE KONTROLÜ
  // Yalnızca veritabanındaki durum açıkça müdahale/işlemde ise MÜDAHALE sayılır
  const hasInterventionKeyword =
    norm.includes('mudahale') ||
    norm.includes('islem') ||
    norm.includes('bakimda') ||
    norm.includes('onarim') ||
    norm.includes('calisiliyor') ||
    norm.includes('calisma');

  if (hasInterventionKeyword) {
    return {
      statusText: norm.includes('ediliyor') ? 'MÜDAHALE EDİLİYOR' : 'MÜDAHALE',
      isResolved: false,
      isWaitingParts: false,
      isWaitingService: false,
      isHandedOver: false,
      isUnderIntervention: true,
      isPaused: false,
      isOpenWaiting: false,
      rawStatus,
    };
  }

  // 8. BEKLİYOR / AÇIK
  if (
    norm === '' ||
    norm === 'acik' ||
    norm === 'bekliyor' ||
    norm === 'beklemede' ||
    norm === 'yeni'
  ) {
    return {
      statusText: 'BEKLİYOR',
      isResolved: false,
      isWaitingParts: false,
      isWaitingService: false,
      isHandedOver: false,
      isUnderIntervention: false,
      isPaused: false,
      isOpenWaiting: true,
      rawStatus,
    };
  }

  // 9. DİĞER VERİTABANI DURUMLARI (Veritabanındaki metin birebir büyük harfle yansıtılır)
  return {
    statusText: rawStatus.toLocaleUpperCase('tr-TR'),
    isResolved: false,
    isWaitingParts: false,
    isWaitingService: false,
    isHandedOver: false,
    isUnderIntervention: false,
    isPaused: false,
    isOpenWaiting: false,
    rawStatus,
  };
}

/**
 * Arızada aktif bir müdahale olup olmadığını kontrol eder.
 * Kullanıcı İsteği: "devreden arızalada eğer müdahale varsa onu yukarı taşı"
 */
export function hasArizaIntervention(ariza: Ariza | null | undefined): boolean {
  if (!ariza) return false;
  return getArizaStatusInfo(ariza).isUnderIntervention;
}

