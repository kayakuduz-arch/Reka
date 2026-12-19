import { Hash, PlusCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import {
  searchHashtagSuggestions,
  type HashtagSuggestion,
} from '../../services/hashtagService';
import { searchProfilesForMention } from '../../services/socialService';
import type { ProfileSummary } from '../../types/social';
import {
  applyHashtagToken,
  getActiveHashtagToken,
} from '../../utils/hashtagUtils';
import { RekaAvatar } from './RekaAvatar';

export interface ActiveMentionMatch {
  query: string;
  startIndex: number;
  endIndex: number;
}

/**
 * İmleç konumundaki (veya metin sonundaki) aktif `@kullanici` parçasını bulur.
 */
export function getActiveMentionToken(
  value: string,
  caretPos?: number | null
): ActiveMentionMatch | null {
  const pos = caretPos ?? value.length;
  const before = value.slice(0, pos);
  const match = /(^|[\s(])@([a-zA-Z0-9._]{0,30})$/.exec(before);
  if (!match) return null;
  const query = match[2];
  const atIndex = pos - query.length - 1;
  return {
    query,
    startIndex: atIndex,
    endIndex: pos,
  };
}

/**
 * Aktif `@...` parçasını seçilen `@username ` ile değiştirir ve yeni imleç konumunu döndürür.
 */
export function applyMentionToken(
  value: string,
  match: ActiveMentionMatch,
  username: string
): { nextValue: string; nextCaret: number } {
  const inserted = `@${username} `;
  const nextValue =
    value.slice(0, match.startIndex) + inserted + value.slice(match.endIndex);
  return {
    nextValue,
    nextCaret: match.startIndex + inserted.length,
  };
}

interface MentionSuggestionsBarProps {
  value: string;
  caretPos?: number | null;
  onSelect: (nextValue: string, nextCaret: number, user?: ProfileSummary) => void;
  variant?: 'light' | 'dark';
  forceOpen?: boolean;
}

type HashtagOption =
  | { kind: 'existing'; item: HashtagSuggestion }
  | { kind: 'create'; displayTag: string; normalizedTag: string };

export function MentionSuggestionsBar({
  value,
  caretPos,
  onSelect,
  variant = 'light',
  forceOpen = false,
}: MentionSuggestionsBarProps) {
  const { user } = useAuth();
  const [mentionResults, setMentionResults] = useState<ProfileSummary[]>([]);
  const [hashtagResults, setHashtagResults] = useState<HashtagSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissedToken, setDismissedToken] = useState<string | null>(null);

  const activeMention = useMemo(
    () => getActiveMentionToken(value, caretPos),
    [value, caretPos]
  );

  const activeHashtag = useMemo(
    () => (activeMention || forceOpen ? null : getActiveHashtagToken(value, caretPos)),
    [activeMention, forceOpen, value, caretPos]
  );

  const mode: 'mention' | 'hashtag' | 'none' =
    activeMention || forceOpen
      ? 'mention'
      : activeHashtag
        ? 'hashtag'
        : 'none';

  const tokenSignature =
    mode === 'mention'
      ? `@:${activeMention?.startIndex ?? -1}:${activeMention?.query ?? ''}`
      : mode === 'hashtag'
        ? `#:${activeHashtag?.startIndex ?? -1}:${activeHashtag?.query ?? ''}`
        : '';

  // Token değiştiğinde kapatma durumunu ve klavye imlecini sıfırla
  useEffect(() => {
    setActiveIndex(0);
    if (dismissedToken && dismissedToken !== tokenSignature) {
      setDismissedToken(null);
    }
  }, [tokenSignature, dismissedToken]);

  const isDismissed = Boolean(tokenSignature && dismissedToken === tokenSignature);

  // @kullanıcı önerileri (debounced)
  useEffect(() => {
    if (mode !== 'mention' || isDismissed) {
      setMentionResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const term = activeMention ? activeMention.query : '';
    const timer = setTimeout(() => {
      searchProfilesForMention(term, 8)
        .then((list) => {
          if (!cancelled) setMentionResults(list);
        })
        .catch(() => {
          if (!cancelled) setMentionResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, isDismissed, activeMention]);

  // #hashtag önerileri (debounced, Türkçe karakter uyumlu, en fazla 8)
  useEffect(() => {
    if (mode !== 'hashtag' || !activeHashtag || isDismissed) {
      setHashtagResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const query = activeHashtag.query;
    const timer = setTimeout(() => {
      searchHashtagSuggestions(query, user?.id, 8)
        .then((list) => {
          if (!cancelled) setHashtagResults(list.slice(0, 8));
        })
        .catch(() => {
          if (!cancelled) setHashtagResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 140);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, activeHashtag, isDismissed, user?.id]);

  const hashtagOptions = useMemo<HashtagOption[]>(() => {
    if (mode !== 'hashtag' || !activeHashtag) return [];
    const opts: HashtagOption[] = hashtagResults
      .slice(0, 8)
      .map((item) => ({ kind: 'existing', item }));

    const norm = activeHashtag.normalizedQuery;
    if (norm.length > 0) {
      const hasExact = hashtagResults.some((h) => h.normalizedName === norm);
      if (!hasExact) {
        const capped = opts.slice(0, 7);
        capped.push({
          kind: 'create',
          displayTag: activeHashtag.query,
          normalizedTag: norm,
        });
        return capped;
      }
    }
    return opts;
  }, [mode, activeHashtag, hashtagResults]);

  const selectMention = useCallback(
    (u: ProfileSummary) => {
      if (activeMention) {
        const { nextValue, nextCaret } = applyMentionToken(
          value,
          activeMention,
          u.username
        );
        onSelect(nextValue, nextCaret, u);
      } else {
        const sep = value && !/\s$/.test(value) ? ' ' : '';
        const nextValue = `${value}${sep}@${u.username} `;
        onSelect(nextValue, nextValue.length, u);
      }
    },
    [activeMention, value, onSelect]
  );

  const selectHashtagOption = useCallback(
    (opt: HashtagOption) => {
      if (!activeHashtag) return;
      const tagToInsert =
        opt.kind === 'existing' ? opt.item.name : opt.displayTag;
      const { nextValue, nextCaret } = applyHashtagToken(
        value,
        activeHashtag,
        tagToInsert
      );
      onSelect(nextValue, nextCaret);
    },
    [activeHashtag, value, onSelect]
  );

  const itemCount =
    mode === 'mention'
      ? mentionResults.length
      : mode === 'hashtag'
        ? hashtagOptions.length
        : 0;

  // Klavye ile yukarı/aşağı/Enter/Escape seçimi
  useEffect(() => {
    if (mode === 'none' || isDismissed || itemCount === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % itemCount);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + itemCount) % itemCount);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setDismissedToken(tokenSignature);
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        if (mode === 'hashtag' && hashtagOptions[activeIndex]) {
          e.preventDefault();
          selectHashtagOption(hashtagOptions[activeIndex]);
        } else if (mode === 'mention' && mentionResults[activeIndex]) {
          e.preventDefault();
          selectMention(mentionResults[activeIndex]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [
    mode,
    isDismissed,
    itemCount,
    activeIndex,
    tokenSignature,
    hashtagOptions,
    mentionResults,
    selectHashtagOption,
    selectMention,
  ]);

  if (mode === 'none' || isDismissed) return null;

  if (mode === 'mention') {
    if (!loading && mentionResults.length === 0) return null;
    return (
      <div
        className={`mention-suggest-bar ${
          variant === 'dark' ? 'mention-suggest-bar--dark' : ''
        }`}
        role="listbox"
        aria-label="Bahsedilecek kullanıcı önerileri"
      >
        {loading && mentionResults.length === 0 ? (
          <span className="mention-suggest-empty">Kullanıcılar aranıyor...</span>
        ) : (
          mentionResults.map((u, idx) => (
            <button
              key={u.id}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              className={`mention-suggest-chip ${
                idx === activeIndex ? 'mention-suggest-chip--active' : ''
              }`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => selectMention(u)}
            >
              <RekaAvatar
                src={u.resolvedAvatarUrl}
                displayName={u.display_name}
                username={u.username}
                size={24}
              />
              <span className="mention-suggest-handle">@{u.username}</span>
            </button>
          ))
        )}
      </div>
    );
  }

  // Hashtag öneri menüsü (en fazla 8 öğe, mobil klavye uyumlu)
  if (!loading && hashtagOptions.length === 0) return null;

  return (
    <div
      className={`reka-hashtag-suggest-list ${
        variant === 'dark' ? 'reka-hashtag-suggest-list--dark' : ''
      }`}
      role="listbox"
      aria-label="Hashtag önerileri"
    >
      {loading && hashtagOptions.length === 0 ? (
        <span className="mention-suggest-empty">Hashtag’ler aranıyor...</span>
      ) : (
        hashtagOptions.map((opt, idx) => {
          const isSelected = idx === activeIndex;
          if (opt.kind === 'create') {
            return (
              <button
                key={`create-${opt.normalizedTag}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`reka-hashtag-suggest-row reka-hashtag-suggest-row--create ${
                  isSelected ? 'reka-hashtag-suggest-row--active' : ''
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selectHashtagOption(opt)}
              >
                <span className="reka-hashtag-suggest-icon">
                  <PlusCircle size={15} />
                </span>
                <span className="reka-hashtag-suggest-name">
                  Yeni hashtag oluştur: <strong>#{opt.displayTag}</strong>
                </span>
                <span className="reka-hashtag-suggest-count">Yeni</span>
              </button>
            );
          }

          return (
            <button
              key={opt.item.normalizedName}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={`reka-hashtag-suggest-row ${
                isSelected ? 'reka-hashtag-suggest-row--active' : ''
              }`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => selectHashtagOption(opt)}
            >
              <span className="reka-hashtag-suggest-icon">
                <Hash size={14} />
              </span>
              <span className="reka-hashtag-suggest-name">#{opt.item.name}</span>
              <span className="reka-hashtag-suggest-count">
                {opt.item.usageCount > 0
                  ? `${opt.item.usageCount} paylaşım`
                  : 'Yeni'}
              </span>
            </button>
          );
        })
      )}
    </div>
  );
}
