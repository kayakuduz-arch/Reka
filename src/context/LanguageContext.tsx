import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { lookupUiTranslation } from '../i18n/translations';
import {
  translateText,
  type AppLanguageCode,
} from '../services/translationService';

const APP_LANG_KEY = 'reka_app_language_v1';
const AUTO_TRANSLATE_LANG_KEY = 'reka_auto_translate_lang_v1';
const VALID_LANGS = new Set<AppLanguageCode>(['tr', 'az', 'ru', 'de', 'en', 'zh', 'ko']);

function readStoredLang(key: string, fallback: AppLanguageCode): AppLanguageCode {
  try {
    const raw = localStorage.getItem(key) as AppLanguageCode | null;
    if (raw && VALID_LANGS.has(raw)) return raw;
  } catch {
    // ignore
  }
  return fallback;
}

interface LanguageContextValue {
  appLanguage: AppLanguageCode;
  setAppLanguage: (lang: AppLanguageCode) => void;
  autoTranslateLanguage: AppLanguageCode;
  setAutoTranslateLanguage: (lang: AppLanguageCode) => void;
  t: (turkishText: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

// Orijinal Türkçe DOM metinlerini kayıpsız geri dönüş için bellekte tutar
const originalTextMap = new WeakMap<Text, string>();
const originalPlaceholderMap = new WeakMap<Element, string>();
const inFlightStrings = new Set<string>();

function isTranslatableUiText(text: string): boolean {
  const s = text.trim();
  if (!s || s.length < 2 || s.length > 140) return false;
  // Kullanıcı adı, hashtag, URL, salt sayı veya yalnızca emoji ise çevirme
  if (/^[@#]/.test(s)) return false;
  if (/^https?:\/\//i.test(s)) return false;
  if (/^[\d\s.,:/+%()-]+$/.test(s)) return false;
  if (!/[a-zA-ZçğıöşüÇĞİÖŞÜ]/.test(s)) return false;
  // Marka adlarını koru
  if (/^reka(\s+0\.\d+\.\d+.*)?$/i.test(s)) return false;
  return true;
}

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  const tag = el.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'CODE' || tag === 'TEXTAREA' || tag === 'INPUT') {
    return true;
  }
  if (el.closest('[data-no-translate="true"]')) return true;
  return false;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [appLanguage, setAppLanguageState] = useState<AppLanguageCode>(() =>
    readStoredLang(APP_LANG_KEY, 'tr')
  );
  const [autoTranslateLanguage, setAutoTranslateLanguageState] = useState<AppLanguageCode>(() =>
    readStoredLang(AUTO_TRANSLATE_LANG_KEY, 'tr')
  );
  const hasTranslatedDomRef = useRef(false);

  const setAppLanguage = useCallback((lang: AppLanguageCode) => {
    setAppLanguageState(lang);
    try {
      localStorage.setItem(APP_LANG_KEY, lang);
    } catch {
      // ignore
    }
  }, []);

  const setAutoTranslateLanguage = useCallback((lang: AppLanguageCode) => {
    setAutoTranslateLanguageState(lang);
    try {
      localStorage.setItem(AUTO_TRANSLATE_LANG_KEY, lang);
    } catch {
      // ignore
    }
  }, []);

  const t = useCallback(
    (turkishText: string): string => {
      if (appLanguage === 'tr') return turkishText;
      return lookupUiTranslation(turkishText, appLanguage) || turkishText;
    },
    [appLanguage]
  );

  // Tüm arayüz metinlerini ve placeholder'ları seçili uygulama diline anında çevirir
  useEffect(() => {
    document.documentElement.lang = appLanguage;
    let cancelled = false;
    let isApplying = false;

    const applyToNode = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const textNode = node as Text;
        const parent = textNode.parentElement;
        if (shouldSkipElement(parent)) return;

        let orig = originalTextMap.get(textNode);
        if (orig === undefined) {
          orig = textNode.nodeValue || '';
          originalTextMap.set(textNode, orig);
        }

        if (appLanguage === 'tr') {
          if (textNode.nodeValue !== orig) {
            textNode.nodeValue = orig;
          }
          return;
        }

        if (!isTranslatableUiText(orig)) return;

        const fast = lookupUiTranslation(orig, appLanguage);
        if (fast) {
          if (textNode.nodeValue !== fast) {
            textNode.nodeValue = fast;
          }
          return;
        }

        // Sözlükte olmayan kısa arayüz metinlerini arka planda çevirip önbellekle
        const trimmed = orig.trim();
        const key = `${appLanguage}::${trimmed}`;
        if (!inFlightStrings.has(key)) {
          inFlightStrings.add(key);
          void translateText(trimmed, appLanguage, 'tr')
            .then((translated) => {
              if (cancelled || !translated) return;
              if (document.contains(textNode) && originalTextMap.get(textNode) === orig) {
                isApplying = true;
                textNode.nodeValue = orig.replace(trimmed, translated);
                isApplying = false;
              }
            })
            .catch(() => {
              // Çevrimdışıysa orijinal metni koru
            })
            .finally(() => {
              inFlightStrings.delete(key);
            });
        }
        return;
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element;
        if (el.closest('[data-no-translate="true"]')) return;

        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
          if (el.placeholder) {
            let origPh = originalPlaceholderMap.get(el);
            if (origPh === undefined) {
              origPh = el.placeholder;
              originalPlaceholderMap.set(el, origPh);
            }
            if (appLanguage === 'tr') {
              if (el.placeholder !== origPh) el.placeholder = origPh;
            } else if (isTranslatableUiText(origPh)) {
              const fastPh = lookupUiTranslation(origPh, appLanguage);
              if (fastPh && el.placeholder !== fastPh) {
                el.placeholder = fastPh;
              }
            }
          }
        }
      }
    };

    const walkTree = (root: Node) => {
      if (root.nodeType === Node.ELEMENT_NODE) {
        const el = root as Element;
        const tag = el.tagName;
        if (
          tag === 'SCRIPT' ||
          tag === 'STYLE' ||
          tag === 'NOSCRIPT' ||
          tag === 'SVG' ||
          tag === 'CODE' ||
          el.hasAttribute('data-no-translate')
        ) {
          return;
        }
      }
      isApplying = true;
      try {
        applyToNode(root);
        const walker = document.createTreeWalker(
          root,
          NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
          {
            acceptNode(node) {
              if (node.nodeType === Node.ELEMENT_NODE) {
                const el = node as Element;
                const tag = el.tagName;
                if (
                  tag === 'SCRIPT' ||
                  tag === 'STYLE' ||
                  tag === 'NOSCRIPT' ||
                  tag === 'SVG' ||
                  tag === 'CODE' ||
                  el.hasAttribute('data-no-translate')
                ) {
                  return NodeFilter.FILTER_REJECT;
                }
              }
              return NodeFilter.FILTER_ACCEPT;
            },
          }
        );
        let curr = walker.nextNode();
        while (curr) {
          applyToNode(curr);
          curr = walker.nextNode();
        }
      } finally {
        isApplying = false;
      }
    };

    const rootEl = document.getElementById('root') || document.body;

    // Varsayılan Türkçe modunda DOM daha önce başka dile çevrilmediyse
    // ne tarama ne de MutationObserver çalıştır — sıfır CPU yükü!
    if (appLanguage === 'tr') {
      if (hasTranslatedDomRef.current) {
        walkTree(rootEl);
        hasTranslatedDomRef.current = false;
      }
      return () => {
        cancelled = true;
      };
    }

    hasTranslatedDomRef.current = true;
    walkTree(rootEl);

    const observer = new MutationObserver((mutations) => {
      if (isApplying || cancelled) return;
      isApplying = true;
      try {
        for (const mut of mutations) {
          if (mut.type === 'characterData' && mut.target.nodeType === Node.TEXT_NODE) {
            const textNode = mut.target as Text;
            const currentVal = textNode.nodeValue || '';
            const prevOrig = originalTextMap.get(textNode);
            if (prevOrig !== currentVal) {
              const prevTranslated = prevOrig ? lookupUiTranslation(prevOrig, appLanguage) : null;
              if (currentVal !== prevTranslated) {
                originalTextMap.set(textNode, currentVal);
                applyToNode(textNode);
              }
            }
          } else if (mut.type === 'childList') {
            mut.addedNodes.forEach((added) => walkTree(added));
          }
        }
      } finally {
        isApplying = false;
      }
    });

    observer.observe(rootEl, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [appLanguage]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      appLanguage,
      setAppLanguage,
      autoTranslateLanguage,
      setAutoTranslateLanguage,
      t,
    }),
    [appLanguage, setAppLanguage, autoTranslateLanguage, setAutoTranslateLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
