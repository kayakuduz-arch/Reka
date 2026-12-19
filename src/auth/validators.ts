import type { PasswordStrengthResult } from '../types/auth';

const USERNAME_REGEX = /^[a-z0-9._]{3,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateDisplayName(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'İsim alanı boş bırakılamaz.';
  }
  if (trimmed.length < 2) {
    return 'İsim en az 2 karakter olmalıdır.';
  }
  if (trimmed.length > 50) {
    return 'İsim en fazla 50 karakter olabilir.';
  }
  return null;
}

export function validateUsernameFormat(rawValue: string): string | null {
  if (!rawValue) {
    return 'Kullanıcı adı boş bırakılamaz.';
  }
  if (/\s/.test(rawValue)) {
    return 'Kullanıcı adında boşluk bulunamaz.';
  }
  if (/[A-ZÇĞİÖŞÜ]/.test(rawValue)) {
    return 'Kullanıcı adı yalnızca küçük harf içermelidir.';
  }
  if (rawValue.length < 3) {
    return 'Kullanıcı adı en az 3 karakter olmalıdır.';
  }
  if (rawValue.length > 30) {
    return 'Kullanıcı adı en fazla 30 karakter olabilir.';
  }
  if (!USERNAME_REGEX.test(rawValue)) {
    return 'Yalnızca küçük İngilizce harf (a-z), rakam (0-9), nokta (.) ve alt çizgi (_) kullanabilirsin.';
  }
  return null;
}

export function validateBirthDate(value: string): string | null {
  if (!value) {
    return 'Doğum tarihini seçmelisin.';
  }

  const parts = value.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return 'Geçerli bir doğum tarihi gir.';
  }

  const [year, month, day] = parts;
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return 'Geçerli bir doğum tarihi gir.';
  }

  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  if (parsed > todayMidnight) {
    return 'Doğum tarihi gelecekte bir tarih olamaz.';
  }

  if (year < 1900) {
    return 'Lütfen geçerli bir doğum yılı gir.';
  }

  const minAgeDate = new Date(
    today.getFullYear() - 13,
    today.getMonth(),
    today.getDate()
  );

  if (parsed > minAgeDate) {
    return 'Reka’nın bu başlangıç sürümünde hesap oluşturabilmek için en az 13 yaşında olman gerekiyor.';
  }

  return null;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'E-posta adresi boş bırakılamaz.';
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Lütfen geçerli bir e-posta adresi gir.';
  }
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) {
    return 'Şifre boş bırakılamaz.';
  }
  if (value.length < 8) {
    return 'Şifren en az 8 karakter olmalıdır.';
  }
  return null;
}

export function validatePasswordConfirm(password: string, confirm: string): string | null {
  if (!confirm) {
    return 'Lütfen şifreni tekrar gir.';
  }
  if (password !== confirm) {
    return 'Şifreler birbiriyle eşleşmiyor.';
  }
  return null;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return {
      score: 1,
      level: 'weak',
      label: 'Zayıf',
      tip: 'En az 8 karakter kullan',
    };
  }

  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^a-zA-Z0-9]/.test(password)) points += 1;

  if (password.length < 8 || points <= 1) {
    return {
      score: 1,
      level: 'weak',
      label: 'Zayıf',
      tip: 'En az 8 karakter ve rakam ekle',
    };
  }
  if (points === 2) {
    return {
      score: 2,
      level: 'fair',
      label: 'Orta',
      tip: 'Büyük harf veya sembolle güçlendir',
    };
  }
  if (points === 3 || points === 4) {
    return {
      score: 3,
      level: 'good',
      label: 'Güçlü',
      tip: 'Güvenli görünüyor',
    };
  }
  return {
    score: 4,
    level: 'strong',
    label: 'Çok güçlü',
    tip: 'Harika bir şifre',
  };
}

/**
 * E-posta adresini kısmen gizler: ornek@gmail.com -> o***k@gmail.com veya e***@gmail.com
 */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return trimmed;

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);

  if (local.length <= 1) {
    return `${local}***@${domain}`;
  }
  if (local.length === 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

export function formatTurkishDate(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatTurkishDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
