/**
 * Reka Hashtag Yazım, Normalizasyon ve Güvenli Ayrıştırma Yardımcıları
 *
 * Kurallar:
 * - Türkçe harfler, İngilizce harfler, sayılar ve alt çizgi desteklenir.
 * - Boşluk içeremez, en fazla 50 karakter.
 * - Bir içerikte en fazla 30 benzersiz hashtag.
 * - Nokta, virgül, emoji ve diğer noktalama işaretleri sondan otomatik ayrıştırılır.
 * - #Reka, #reka ve #REKA aynı normalize hashtag (reka) olarak kabul edilir.
 */

import { stripCreatorTextStyle } from './creatorTextStyleCodec';

export const MAX_HASHTAG_LENGTH = 50;
export const MAX_HASHTAGS_PER_CONTENT = 30;

// Türkçe + İngilizce harfler, sayılar ve alt çizgi
export const HASHTAG_CHAR_CLASS = '0-9A-Za-z_çğıöşüÇĞİÖŞÜ';

// Metin içinde geçerli hashtag eşleştirici (önünde harf/rakam olmamalı)
const EXTRACT_HASHTAG_RE = new RegExp(
  `(^|[^${HASHTAG_CHAR_CLASS}])#([${HASHTAG_CHAR_CLASS}]{1,${MAX_HASHTAG_LENGTH}})`,
  'g'
);

// Genişletilebilir moderasyon / yasaklı kelime altyapısı
const BLOCKED_HASHTAG_SET = new Set<string>([
  // Sunucudaki blocked_hashtags tablosuyla birlikte genişletilebilir
]);

export interface ParsedHashtag {
  display: string; // Kullanıcının yazdığı orijinal görünüm (# olmadan)
  normalized: string; // Küçük harfli Türkçe normalize biçim
}

/**
 * Türkçe harf uyumlu küçük harfe dönüştürür ve geçersiz karakterleri temizler.
 * Örn: "#Reka!" -> "reka", "#İstanbul," -> "istanbul", "#Fotoğraf✨" -> "fotoğraf"
 */
export function normalizeHashtag(raw: string | null | undefined): string {
  if (!raw) return '';
  const stripped = raw.trim().replace(/^#+/, '');
  const lowered = stripped.toLocaleLowerCase('tr-TR');
  const cleaned = lowered.replace(new RegExp(`[^${HASHTAG_CHAR_CLASS}]`, 'g'), '');
  return cleaned.slice(0, MAX_HASHTAG_LENGTH);
}

/**
 * Türkçe karakterleri arama eşleştirme için katlar (fotoğraf <-> fotograf, istanbul <-> ıstanbul).
 */
export function foldTurkishForSearch(input: string): string {
  return (input || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/i̇/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u');
}

export function isHashtagModerated(normalizedTag: string): boolean {
  return BLOCKED_HASHTAG_SET.has(normalizedTag);
}

/**
 * Bir metindeki geçerli hashtag'leri kurallara uygun şekilde çıkarır (maks 30 benzersiz).
 */
export function extractHashtags(text: string | null | undefined): ParsedHashtag[] {
  if (!text) return [];
  const cleanText = stripCreatorTextStyle(text);
  if (!cleanText) return [];
  const seen = new Set<string>();
  const out: ParsedHashtag[] = [];
  EXTRACT_HASHTAG_RE.lastIndex = 0;

  let m: RegExpExecArray | null;
  while ((m = EXTRACT_HASHTAG_RE.exec(cleanText)) !== null) {
    if (out.length >= MAX_HASHTAGS_PER_CONTENT) break;
    const display = m[2].slice(0, MAX_HASHTAG_LENGTH);
    const normalized = normalizeHashtag(display);
    if (!normalized || seen.has(normalized) || isHashtagModerated(normalized)) {
      continue;
    }
    seen.add(normalized);
    out.push({ display, normalized });
  }

  return out;
}

export interface ActiveHashtagMatch {
  query: string;
  normalizedQuery: string;
  startIndex: number;
  endIndex: number;
}

/**
 * İmleç konumundaki aktif `#...` yazımını tespit eder (canlı öneri menüsü için).
 */
export function getActiveHashtagToken(
  value: string,
  caretPos?: number | null
): ActiveHashtagMatch | null {
  const pos = caretPos ?? value.length;
  const before = value.slice(0, pos);
  const re = new RegExp(`(^|[\\s(])#([${HASHTAG_CHAR_CLASS}]{0,${MAX_HASHTAG_LENGTH}})$`);
  const match = re.exec(before);
  if (!match) return null;
  const query = match[2];
  const hashIndex = pos - query.length - 1;
  return {
    query,
    normalizedQuery: normalizeHashtag(query),
    startIndex: hashIndex,
    endIndex: pos,
  };
}

/**
 * Aktif `#...` token'ını seçilen `#tag ` ile değiştirir.
 */
export function applyHashtagToken(
  value: string,
  match: ActiveHashtagMatch,
  tagName: string
): { nextValue: string; nextCaret: number } {
  const clean = tagName.replace(/^#+/, '').slice(0, MAX_HASHTAG_LENGTH);
  const inserted = `#${clean} `;
  const nextValue =
    value.slice(0, match.startIndex) + inserted + value.slice(match.endIndex);
  return {
    nextValue,
    nextCaret: match.startIndex + inserted.length,
  };
}
