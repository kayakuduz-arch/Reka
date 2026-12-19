export type AppLanguageCode = 'tr' | 'az' | 'ru' | 'de' | 'en' | 'zh' | 'ko';

export interface AppLanguageInfo {
  code: AppLanguageCode;
  nativeName: string;
  turkishName: string;
  apiCode: string;
  speechLocale: string;
  shortTag: string;
}

export const APP_LANGUAGES: AppLanguageInfo[] = [
  {
    code: 'tr',
    nativeName: 'Türkçe',
    turkishName: 'Türkçe',
    apiCode: 'tr',
    speechLocale: 'tr-TR',
    shortTag: 'TR',
  },
  {
    code: 'az',
    nativeName: 'Azərbaycan dili',
    turkishName: 'Azerbaycanca',
    apiCode: 'az',
    speechLocale: 'az-AZ',
    shortTag: 'AZ',
  },
  {
    code: 'ru',
    nativeName: 'Русский',
    turkishName: 'Rusça',
    apiCode: 'ru',
    speechLocale: 'ru-RU',
    shortTag: 'RU',
  },
  {
    code: 'de',
    nativeName: 'Deutsch',
    turkishName: 'Almanca',
    apiCode: 'de',
    speechLocale: 'de-DE',
    shortTag: 'DE',
  },
  {
    code: 'en',
    nativeName: 'English',
    turkishName: 'İngilizce',
    apiCode: 'en',
    speechLocale: 'en-US',
    shortTag: 'EN',
  },
  {
    code: 'zh',
    nativeName: '中文 (简体)',
    turkishName: 'Çin dili',
    apiCode: 'zh-CN',
    speechLocale: 'zh-CN',
    shortTag: 'ZH',
  },
  {
    code: 'ko',
    nativeName: '한국어',
    turkishName: 'Güney Kore (Korece)',
    apiCode: 'ko',
    speechLocale: 'ko-KR',
    shortTag: 'KO',
  },
];

export function getLanguageInfo(code: AppLanguageCode): AppLanguageInfo {
  return APP_LANGUAGES.find((l) => l.code === code) || APP_LANGUAGES[0];
}

const TRANSLATION_CACHE_KEY = 'reka_translation_cache_v1';
const memoryCache = new Map<string, string>();
let diskCacheLoaded = false;

function ensureDiskCacheLoaded(): void {
  if (diskCacheLoaded) return;
  diskCacheLoaded = true;
  try {
    const raw = localStorage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') memoryCache.set(k, v);
      }
    }
  } catch {
    // ignore
  }
}

function persistDiskCache(): void {
  try {
    const entries = Array.from(memoryCache.entries()).slice(-450);
    const obj: Record<string, string> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // ignore storage quota
  }
}

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Verilen metni seçili hedef dile (tr, az, ru, de, en, zh, ko) gerçek zamanlı çevirir.
 * Önce Google Translate gtx ucunu dener, başarısız olursa MyMemory yedek ucuna geçer.
 */
export async function translateText(
  text: string,
  targetLang: AppLanguageCode,
  sourceLang: 'auto' | AppLanguageCode = 'auto'
): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';

  ensureDiskCacheLoaded();
  const targetInfo = getLanguageInfo(targetLang);
  const srcApi = sourceLang === 'auto' ? 'auto' : getLanguageInfo(sourceLang).apiCode;
  const cacheKey = `${srcApi}->${targetInfo.apiCode}::${clean}`;

  const cached = memoryCache.get(cacheKey);
  if (cached) return cached;

  // 1) Google Translate client=gtx (ücretsiz, anahtarsız, 7 dilin tamamında yüksek kalite)
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      srcApi
    )}&tl=${encodeURIComponent(targetInfo.apiCode)}&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetchWithTimeout(url, 6500);
    if (res.ok) {
      const data = (await res.json()) as unknown;
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const joined = (data[0] as unknown[])
          .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
          .join('')
          .trim();
        if (joined) {
          memoryCache.set(cacheKey, joined);
          persistDiskCache();
          return joined;
        }
      }
    }
  } catch {
    // Yedek çeviri ucuna geç
  }

  // 2) Yedek: MyMemory çeviri API'si
  try {
    const mmSrc = srcApi === 'auto' ? 'autodetect' : srcApi;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      clean
    )}&langpair=${encodeURIComponent(`${mmSrc}|${targetInfo.apiCode}`)}`;
    const res = await fetchWithTimeout(url, 6500);
    if (res.ok) {
      const data = (await res.json()) as {
        responseData?: { translatedText?: string };
      };
      const out = data?.responseData?.translatedText?.trim();
      if (out && !out.toUpperCase().includes('INVALID LANGUAGE PAIR')) {
        memoryCache.set(cacheKey, out);
        persistDiskCache();
        return out;
      }
    }
  } catch {
    // Çevrimdışıysa hata döndür
  }

  throw new Error('Çeviri servisine şu anda ulaşılamıyor.');
}
