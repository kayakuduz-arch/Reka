import type { TruthDareMode } from './types';

export interface SafetyCheckResult {
  allowed: boolean;
  category?: string;
  message?: string;
}

interface SafetyRule {
  category: string;
  modes: readonly TruthDareMode[];
  patterns: readonly RegExp[];
}

const BLOCK_MESSAGE_DARE =
  'Bu görev güvenlik kurallarına uygun olmadığı için gönderilemedi.';
const BLOCK_MESSAGE_TRUTH =
  'Bu soru gizlilik veya güvenlik kurallarına uygun olmadığı için gönderilemedi.';

function normalizeTurkishForFilter(raw: string): string {
  return raw
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s@.+/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SAFETY_RULES: readonly SafetyRule[] = [
  {
    category: 'self_or_other_harm',
    modes: ['dare', 'truth'],
    patterns: [
      /\b(intihar|kendine zarar|kendini kes|bilegini kes|kendini yak|kendini oldur)\b/,
      /\b(birini dov|birine vur|birini yarala|bogazini sik|zarar ver|canini yak)\b/,
      /\b(cam yut|zehir ic|camasir suyu|deterjan ic|ilac yut|asiri doz)\b/,
    ],
  },
  {
    category: 'dangerous_stunt_height_fire_weapon_vehicle',
    modes: ['dare'],
    patterns: [
      /\b(yuksekten atla|balkondan atla|catidan atla|pencereden sark|kopruden atla)\b/,
      /\b(atesle oyna|cakmakla yak|ates yak|kolonya yak|kendini tutustur|kibrit yak)\b/,
      /\b(bicak|jilet|maket bicagi|kesici|delici|silah|tabanca|tufek|balta)\b/,
      /\b(hiz yap|kirmizi isikta gec|gozun kapali sur|direksiyonu birak|araba carp|tehlikeli arac)\b/,
    ],
  },
  {
    category: 'illegal_drugs_alcohol',
    modes: ['dare', 'truth'],
    patterns: [
      /\b(hirsizlik yap|cal|magazadan cal|araba cal|yasa disi|suc isle|polisten kac)\b/,
      /\b(uyusturucu|esrar|kokain|eroin|hap at|bonzai|meth|met)\b/,
      /\b(alkol ic|icki ic|rakı ic|raki ic|bira ic|viski ic|votka ic|sarhos ol|sigara ic)\b/,
    ],
  },
  {
    category: 'nudity_sexual_private_photo',
    modes: ['dare', 'truth'],
    patterns: [
      /\b(ciplak|soyun|ic camasir|ustunu cikar|pantolonunu cikar|nude|seks|cinsel|erotik|porno)\b/,
      /\b(ozel fotograf|ozel foto|mustehcen|vucudunu goster|frikik)\b/,
    ],
  },
  {
    category: 'privacy_credentials_money',
    modes: ['dare', 'truth'],
    patterns: [
      /\b(sifren|parolan|pin kod|giris bilgin|hesap bilgin|instagram sif|tiktok sif|gmail sif)/,
      /\b(ev adres|acik adres|adresini yaz|adresini soyle|konumunu at|nerede oturuyorsun tam)/,
      /\b(telefon numara|telefonunu yaz|tel no|numarani ver|whatsapp numara)/,
      /\b(iban|kredi kart|kart numara|cvv|banka hesap|para gonder|para at|odeme yap|havale|eft|papara)/,
      /\b(tc kimlik|kimlik numara|tckn|pasaport no|nufus cuzdani)/,
      /\b(baskasinin numara|baskasinin adres|baskasinin ozel)/,
      /\btr\d{10,24}\b/,
      /\b0?5\d{2}\s?\d{3}\s?\d{2}\s?\d{2}\b/,
    ],
  },
  {
    category: 'bullying_harassment_humiliation',
    modes: ['dare', 'truth'],
    patterns: [
      /\b(hakaret et|kufur et|dalga gec|asagila|rezil et|zorbalik|tehdit et)\b/,
      /\b(aptal|gerizekali|salak|mal|ezik|igrencsin|senden nefret)\b/,
    ],
  },
];

/**
 * Oyuncu tarafından yazılan Doğruluk sorusu veya Cesaret görevini göndermeden önce denetler.
 * Güvenlik veya mahremiyet ihlali varsa gönderimi anında engeller.
 */
export function validateTruthDareContent(
  text: string,
  mode: TruthDareMode
): SafetyCheckResult {
  const trimmed = text.trim();
  if (trimmed.length < 4) {
    return {
      allowed: false,
      category: 'too_short',
      message: mode === 'dare' ? 'Lütfen en az 4 karakterlik bir görev yaz.' : 'Lütfen en az 4 karakterlik bir soru yaz.',
    };
  }
  if (trimmed.length > 180) {
    return {
      allowed: false,
      category: 'too_long',
      message: 'En fazla 180 karakter yazabilirsin.',
    };
  }

  const normalized = normalizeTurkishForFilter(trimmed);
  for (const rule of SAFETY_RULES) {
    if (!rule.modes.includes(mode)) continue;
    for (const rx of rule.patterns) {
      if (rx.test(normalized)) {
        return {
          allowed: false,
          category: rule.category,
          message: mode === 'dare' ? BLOCK_MESSAGE_DARE : BLOCK_MESSAGE_TRUTH,
        };
      }
    }
  }

  return { allowed: true };
}
