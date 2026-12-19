import {
  Bell,
  BellRing,
  Camera,
  Check,
  Clock,
  ExternalLink,
  Hash,
  Heart,
  Link2,
  MapPin,
  Music2,
  Reply,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { StoryElement } from '../../types/social';
import { buildStoryTextStyle, getStoryAnimationClass } from '../../utils/mediaFilters';
import { MentionText } from './MentionText';
import { RekaAvatar } from './RekaAvatar';

const INTERACTION_STORE_KEY = 'reka_story_sticker_interactions_v1';

interface StickerInteractionStore {
  polls: Record<string, { choice: number; counts: number[] }>;
  sliders: Record<string, { value: number }>;
  reminders: Record<string, boolean>;
  answeredQuestions: Record<string, string>;
}

function readInteractionStore(): StickerInteractionStore {
  try {
    const raw = localStorage.getItem(INTERACTION_STORE_KEY);
    if (!raw) return { polls: {}, sliders: {}, reminders: {}, answeredQuestions: {} };
    const p = JSON.parse(raw) as Partial<StickerInteractionStore>;
    return {
      polls: p.polls || {},
      sliders: p.sliders || {},
      reminders: p.reminders || {},
      answeredQuestions: p.answeredQuestions || {},
    };
  } catch {
    return { polls: {}, sliders: {}, reminders: {}, answeredQuestions: {} };
  }
}

function writeInteractionStore(next: StickerInteractionStore): void {
  try {
    localStorage.setItem(INTERACTION_STORE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota
  }
}

function formatCountdownParts(targetIso?: string): {
  d1: string;
  d2: string;
  h1: string;
  h2: string;
  m1: string;
  m2: string;
  labels: [string, string, string];
  finished: boolean;
} {
  if (!targetIso) {
    return {
      d1: '0',
      d2: '0',
      h1: '0',
      h2: '0',
      m1: '0',
      m2: '0',
      labels: ['SAAT', 'DAK', 'SAN'],
      finished: false,
    };
  }
  const diffMs = new Date(targetIso).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return {
      d1: '0',
      d2: '0',
      h1: '0',
      h2: '0',
      m1: '0',
      m2: '0',
      labels: ['SAAT', 'DAK', 'SAN'],
      finished: true,
    };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) {
    const pA = String(Math.min(99, days)).padStart(2, '0');
    const pB = String(hours).padStart(2, '0');
    const pC = String(mins).padStart(2, '0');
    return {
      d1: pA[0],
      d2: pA[1],
      h1: pB[0],
      h2: pB[1],
      m1: pC[0],
      m2: pC[1],
      labels: ['GÜN', 'SAAT', 'DAK'],
      finished: false,
    };
  }
  const pA = String(hours).padStart(2, '0');
  const pB = String(mins).padStart(2, '0');
  const pC = String(secs).padStart(2, '0');
  return {
    d1: pA[0],
    d2: pA[1],
    h1: pB[0],
    h2: pB[1],
    m1: pC[0],
    m2: pC[1],
    labels: ['SAAT', 'DAK', 'SAN'],
    finished: false,
  };
}

export interface StoryStickerViewProps {
  element: StoryElement;
  storyId?: string;
  interactive?: boolean;
  onBeforeNavigate?: () => void;
  onMentionClick?: (username: string) => void;
  onHashtagClick?: (tag: string) => void;
  onAddYoursClick?: (el: StoryElement) => void;
  onQuestionSubmit?: (prompt: string, answer: string) => Promise<void> | void;
  onPauseChange?: (paused: boolean) => void;
  onToast?: (message: string) => void;
}

export function StoryStickerView({
  element: el,
  storyId = 'preview',
  interactive = false,
  onBeforeNavigate,
  onMentionClick,
  onHashtagClick,
  onAddYoursClick,
  onQuestionSubmit,
  onPauseChange,
  onToast,
}: StoryStickerViewProps) {
  const storeKey = `${storyId}:${el.id}`;

  // Canlı geri sayım sayacı
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (el.type !== 'countdown' || !el.countdownTargetIso) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [el.type, el.countdownTargetIso]);
  void tick;

  // Anket oyu
  const [pollState, setPollState] = useState<{ choice: number; counts: number[] } | null>(() =>
    interactive ? readInteractionStore().polls[storeKey] || null : null
  );

  // Emoji kaydırıcı oyu
  const [sliderVal, setSliderVal] = useState<number>(() =>
    interactive ? (readInteractionStore().sliders[storeKey]?.value ?? 50) : 64
  );
  const [sliderVoted, setSliderVoted] = useState<boolean>(() =>
    interactive ? Boolean(readInteractionStore().sliders[storeKey]) : false
  );

  // Geri sayım hatırlatma
  const [reminderOn, setReminderOn] = useState<boolean>(() =>
    interactive ? Boolean(readInteractionStore().reminders[storeKey]) : false
  );

  // Soru yanıtı
  const [questionDraft, setQuestionDraft] = useState('');
  const [questionSending, setQuestionSending] = useState(false);
  const [questionSentText, setQuestionSentText] = useState<string | null>(() =>
    interactive ? readInteractionStore().answeredQuestions[storeKey] || null : null
  );

  // Çerçeve dokun-aç
  const [frameRevealed, setFrameRevealed] = useState(!interactive);

  // Bağlantı tıkla-onayla
  const [linkBubbleOpen, setLinkBubbleOpen] = useState(false);

  if (el.type === 'meta') return null;

  if (el.type === 'text') {
    return (
      <div
        className={getStoryAnimationClass(el.textAnimation)}
        style={buildStoryTextStyle(el)}
      >
        {interactive ? (
          <MentionText
            text={el.text}
            onBeforeNavigate={onBeforeNavigate}
            mentionColor={el.bgStyle === 'solid' ? undefined : '#D9F1F7'}
          />
        ) : (
          el.text
        )}
      </div>
    );
  }

  if (el.type === 'emoji') {
    return <div style={{ fontSize: '2.7rem', lineHeight: 1 }}>{el.text}</div>;
  }

  if (el.type === 'music') {
    return (
      <div className="story-sticker-pill story-sticker-pill--music">
        <Music2 size={14} aria-hidden="true" />
        <span>{el.text}</span>
      </div>
    );
  }

  if (el.type === 'location') {
    return (
      <div className="story-sticker-pill">
        <MapPin size={14} aria-hidden="true" />
        <span>{el.text}</span>
      </div>
    );
  }

  if (el.type === 'time') {
    return (
      <div className="story-sticker-pill">
        <Clock size={14} aria-hidden="true" />
        <span>{el.text}</span>
      </div>
    );
  }

  if (el.type === 'mention') {
    const cleanHandle = el.text.replace(/^@/, '').trim();
    return (
      <button
        type="button"
        className="story-sticker-pill story-sticker-pill--mention"
        style={
          el.accentColor
            ? { background: el.accentColor, color: '#ffffff' }
            : undefined
        }
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          if (cleanHandle) onMentionClick?.(cleanHandle.toLowerCase());
        }}
      >
        <span>@{cleanHandle}</span>
      </button>
    );
  }

  if (el.type === 'hashtag') {
    const cleanTag = el.text.replace(/^#/, '').trim();
    return (
      <button
        type="button"
        className="story-sticker-pill story-sticker-pill--hashtag"
        style={
          el.accentColor
            ? { background: el.accentColor, color: '#ffffff' }
            : undefined
        }
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          if (cleanTag) onHashtagClick?.(cleanTag);
        }}
      >
        <Hash size={14} aria-hidden="true" />
        <span>{cleanTag.toUpperCase()}</span>
      </button>
    );
  }

  if (el.type === 'link') {
    const safeUrl = el.linkUrl
      ? /^https?:\/\//i.test(el.linkUrl)
        ? el.linkUrl
        : `https://${el.linkUrl}`
      : '';
    const displayLabel =
      el.text.trim() ||
      safeUrl.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0] ||
      'Bağlantı';

    return (
      <div
        className="reka-stk-link-wrap"
        onClick={(e) => {
          if (!interactive || !safeUrl) return;
          e.stopPropagation();
          setLinkBubbleOpen((v) => !v);
        }}
      >
        <div className="reka-stk-link-pill">
          <Link2 size={15} className="reka-stk-link-ico" aria-hidden="true" />
          <span>{displayLabel}</span>
        </div>
        {interactive && linkBubbleOpen && safeUrl && (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="reka-stk-link-visit"
            onClick={(e) => e.stopPropagation()}
          >
            <span>Bağlantıyı ziyaret et</span>
            <ExternalLink size={12} />
          </a>
        )}
      </div>
    );
  }

  if (el.type === 'poll') {
    const options =
      el.pollOptions && el.pollOptions.length >= 2
        ? el.pollOptions
        : [el.pollOptionA || 'Evet', el.pollOptionB || 'Hayır'];

    const totalVotes = pollState
      ? pollState.counts.reduce((acc, n) => acc + n, 0)
      : 0;

    const handleVote = (idx: number) => {
      if (!interactive) return;
      const store = readInteractionStore();
      const prev = store.polls[storeKey];
      const nextCounts = options.map((_, i) =>
        prev?.counts?.[i] !== undefined ? prev.counts[i] : 0
      );
      if (prev && prev.choice === idx) return;
      if (prev && prev.choice >= 0 && prev.choice < nextCounts.length) {
        nextCounts[prev.choice] = Math.max(0, nextCounts[prev.choice] - 1);
      }
      nextCounts[idx] = (nextCounts[idx] || 0) + 1;
      const nextState = { choice: idx, counts: nextCounts };
      store.polls[storeKey] = nextState;
      writeInteractionStore(store);
      setPollState(nextState);
      onToast?.(`"${options[idx]}" seçeneğine oy verildi.`);
    };

    return (
      <div
        className="reka-stk-poll-card"
        onClick={(e) => {
          if (interactive) e.stopPropagation();
        }}
      >
        {el.text.trim() && (
          <div className="reka-stk-poll-title">{el.text.trim()}</div>
        )}
        <div className="reka-stk-poll-list">
          {options.map((opt, idx) => {
            const voted = pollState !== null;
            const isChosen = pollState?.choice === idx;
            const count = pollState?.counts[idx] || 0;
            const pct =
              voted && totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;

            return (
              <button
                key={idx}
                type="button"
                className={`reka-stk-poll-opt ${
                  isChosen ? 'reka-stk-poll-opt--chosen' : ''
                }`}
                onClick={(e) => {
                  if (!interactive) return;
                  e.stopPropagation();
                  handleVote(idx);
                }}
              >
                {voted && (
                  <span
                    className="reka-stk-poll-fill"
                    style={{ width: `${pct}%` }}
                  />
                )}
                <span className="reka-stk-poll-label">{opt}</span>
                {voted && <span className="reka-stk-poll-pct">%{pct}</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (el.type === 'countdown') {
    const parts = formatCountdownParts(el.countdownTargetIso);
    const accent = el.accentColor || '#1A1F26';

    return (
      <div
        className="reka-stk-countdown"
        style={{ background: accent }}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          const store = readInteractionStore();
          const next = !reminderOn;
          store.reminders[storeKey] = next;
          writeInteractionStore(store);
          setReminderOn(next);
          onToast?.(
            next
              ? 'Geri sayım hatırlatması açıldı.'
              : 'Geri sayım hatırlatması kapatıldı.'
          );
        }}
      >
        <div className="reka-stk-countdown-head">
          <span>{(el.text || 'GERİ SAYIM').toUpperCase()}</span>
          {interactive && (
            <span
              className={`reka-stk-countdown-bell ${
                reminderOn ? 'reka-stk-countdown-bell--on' : ''
              }`}
            >
              {reminderOn ? <BellRing size={14} /> : <Bell size={14} />}
            </span>
          )}
        </div>

        {parts.finished ? (
          <div className="reka-stk-countdown-done">Süre doldu 🎉</div>
        ) : (
          <>
            <div className="reka-stk-countdown-digits">
              <span className="reka-stk-digit">{parts.d1}</span>
              <span className="reka-stk-digit">{parts.d2}</span>
              <span className="reka-stk-colon">:</span>
              <span className="reka-stk-digit">{parts.h1}</span>
              <span className="reka-stk-digit">{parts.h2}</span>
              <span className="reka-stk-colon">:</span>
              <span className="reka-stk-digit">{parts.m1}</span>
              <span className="reka-stk-digit">{parts.m2}</span>
            </div>
            <div className="reka-stk-countdown-labels">
              <span>{parts.labels[0]}</span>
              <span>{parts.labels[1]}</span>
              <span>{parts.labels[2]}</span>
            </div>
          </>
        )}

        {interactive && (
          <div className="reka-stk-countdown-sub">
            {reminderOn ? 'Hatırlatma açık ✓' : 'Hatırlatmak için dokun'}
          </div>
        )}
      </div>
    );
  }

  if (el.type === 'add_yours') {
    const accent = el.accentColor || '#171C22';
    return (
      <button
        type="button"
        className="reka-stk-addyours"
        style={{ background: accent }}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          onAddYoursClick?.(el);
        }}
      >
        {el.text.trim() && (
          <div className="reka-stk-addyours-prompt">{el.text.trim()}</div>
        )}
        <div className="reka-stk-addyours-row">
          <span className="reka-stk-addyours-icons">
            <span className="reka-stk-addyours-pink">
              <Reply size={12} />
            </span>
            <RekaAvatar
              src={el.authorAvatarUrl}
              username={el.authorUsername}
              size={22}
            />
          </span>
          <span className="reka-stk-addyours-cta">
            <Camera size={13} aria-hidden="true" />
            <span>Sen de Ekle</span>
          </span>
        </div>
      </button>
    );
  }

  if (el.type === 'question') {
    const accent = el.accentColor || '#1C222A';
    return (
      <div
        className="reka-stk-question"
        style={{ background: accent }}
        onClick={(e) => {
          if (interactive) e.stopPropagation();
        }}
      >
        <div className="reka-stk-question-avatar">
          <RekaAvatar
            src={el.authorAvatarUrl}
            username={el.authorUsername}
            size={34}
          />
        </div>
        <div className="reka-stk-question-prompt">
          {el.text.trim() || 'Bana bir soru sor'}
        </div>

        {!interactive ? (
          <div className="reka-stk-question-fake-input">Bir şey yaz...</div>
        ) : questionSentText ? (
          <div className="reka-stk-question-sent">
            <Check size={14} />
            <span>Yanıtın gönderildi</span>
          </div>
        ) : (
          <form
            className="reka-stk-question-form"
            onSubmit={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              const clean = questionDraft.trim();
              if (!clean || questionSending) return;
              setQuestionSending(true);
              try {
                await onQuestionSubmit?.(el.text.trim() || 'Soru', clean);
                const store = readInteractionStore();
                store.answeredQuestions[storeKey] = clean;
                writeInteractionStore(store);
                setQuestionSentText(clean);
                setQuestionDraft('');
                onPauseChange?.(false);
                onToast?.('Yanıtın hikâye sahibine iletildi.');
              } catch {
                onToast?.('Yanıt gönderilemedi.');
              } finally {
                setQuestionSending(false);
              }
            }}
          >
            <input
              type="text"
              value={questionDraft}
              placeholder="Bir şey yaz..."
              maxLength={140}
              onFocus={() => onPauseChange?.(true)}
              onBlur={() => onPauseChange?.(false)}
              onChange={(e) => setQuestionDraft(e.target.value)}
              onClick={(e) => e.stopPropagation()}
            />
            {questionDraft.trim() && (
              <button
                type="submit"
                disabled={questionSending}
                aria-label="Yanıtı gönder"
              >
                <Send size={13} />
              </button>
            )}
          </form>
        )}
      </div>
    );
  }

  if (el.type === 'slider') {
    const emoji = el.sliderEmoji || '😍';
    return (
      <div
        className="reka-stk-slider"
        onClick={(e) => {
          if (interactive) e.stopPropagation();
        }}
      >
        {el.text.trim() && (
          <div className="reka-stk-slider-prompt">{el.text.trim()}</div>
        )}
        <div className="reka-stk-slider-track-wrap">
          <div className="reka-stk-slider-track">
            <div
              className="reka-stk-slider-fill"
              style={{ width: `${sliderVal}%` }}
            />
          </div>
          <span
            className="reka-stk-slider-thumb"
            style={{ left: `${sliderVal}%` }}
            aria-hidden="true"
          >
            {emoji}
          </span>
          {interactive && (
            <input
              type="range"
              min={0}
              max={100}
              value={sliderVal}
              className="reka-stk-slider-input"
              aria-label="Emoji kaydırıcı"
              onPointerDown={(e) => {
                e.stopPropagation();
                onPauseChange?.(true);
              }}
              onChange={(e) => setSliderVal(Number(e.target.value))}
              onPointerUp={(e) => {
                e.stopPropagation();
                const store = readInteractionStore();
                store.sliders[storeKey] = { value: sliderVal };
                writeInteractionStore(store);
                setSliderVoted(true);
                onPauseChange?.(false);
                onToast?.(`${emoji} %${sliderVal} olarak puanlandı!`);
              }}
            />
          )}
        </div>
        {interactive && sliderVoted && (
          <div className="reka-stk-slider-meta">Puanın: %{sliderVal}</div>
        )}
      </div>
    );
  }

  if (el.type === 'photo' || el.type === 'cutout') {
    const shape = el.photoShape || (el.type === 'cutout' ? 'circle' : 'rounded');
    return (
      <div
        className={`reka-stk-photo reka-stk-photo--${shape} ${
          el.type === 'cutout' ? 'reka-stk-photo--cutout' : ''
        }`}
      >
        {el.imageUrl && (
          <img src={el.imageUrl} alt={el.text || 'Fotoğraf çıkartması'} draggable={false} />
        )}
      </div>
    );
  }

  if (el.type === 'frame') {
    return (
      <div
        className="reka-stk-frame"
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          if (!frameRevealed) {
            setFrameRevealed(true);
          }
        }}
      >
        <div className="reka-stk-frame-img-wrap">
          {el.imageUrl && (
            <img
              src={el.imageUrl}
              alt={el.text || 'Çerçeve'}
              draggable={false}
              className={frameRevealed ? '' : 'reka-stk-frame-blurred'}
            />
          )}
          {interactive && !frameRevealed && (
            <div className="reka-stk-frame-reveal-hint">
              <Sparkles size={14} />
              <span>Görmek için dokun</span>
            </div>
          )}
        </div>
        <div className="reka-stk-frame-caption">
          <span>{el.text || 'Anı'}</span>
          {el.subtitle && <small>{el.subtitle}</small>}
        </div>
      </div>
    );
  }

  if (el.type === 'photo_strip') {
    const urls = el.imageUrls && el.imageUrls.length > 0 ? el.imageUrls : el.imageUrl ? [el.imageUrl] : [];
    return (
      <div className="reka-stk-strip">
        {urls.slice(0, 4).map((u, i) => (
          <img key={i} src={u} alt={`Kare ${i + 1}`} draggable={false} />
        ))}
        {el.text.trim() && <span className="reka-stk-strip-cap">{el.text.trim()}</span>}
      </div>
    );
  }

  if (el.type === 'avatar') {
    return (
      <div className="reka-stk-avatar-sticker">
        <div className="reka-stk-avatar-ring">
          <RekaAvatar
            src={el.authorAvatarUrl || el.imageUrl}
            username={el.authorUsername}
            size={64}
          />
          <span className="reka-stk-avatar-mood">{el.sliderEmoji || '✨'}</span>
        </div>
        {el.text.trim() && (
          <span className="reka-stk-avatar-label">{el.text.trim()}</span>
        )}
      </div>
    );
  }

  if (el.type === 'clock_badge') {
    const [hhmm, day] = (el.text || '12:00|PAZAR').split('|');
    const digits = (hhmm || '12:00').replace(/[^0-9]/g, '').padStart(4, '0').slice(0, 4);
    return (
      <div className="reka-stk-clock-badge">
        <span className="reka-stk-clock-flip">{digits[0]}</span>
        <span className="reka-stk-clock-flip">{digits[1]}</span>
        <span className="reka-stk-clock-flip">{digits[2]}</span>
        <span className="reka-stk-clock-flip">{digits[3]}</span>
        {day && <span className="reka-stk-clock-day">{day}</span>}
      </div>
    );
  }

  if (el.type === 'deco_badge') {
    if (el.subtitle === 'heart') {
      return (
        <div className="reka-stk-deco-heart">
          <Heart size={15} fill="#ffffff" color="#ffffff" />
          <span>{el.text || '1'}</span>
        </div>
      );
    }
    if (el.subtitle === 'sound') {
      return (
        <div className="reka-stk-deco-sound">
          <Volume2 size={16} />
          <span>SOUND ON</span>
        </div>
      );
    }
    if (el.subtitle === 'arrow') {
      return (
        <svg
          width="64"
          height="36"
          viewBox="0 0 64 36"
          fill="none"
          className="reka-stk-deco-arrow"
          aria-hidden="true"
        >
          <path
            d="M4 28 C20 12, 38 10, 56 16 M46 8 L58 16 L45 24"
            stroke="#FF2E4D"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    return (
      <div className="reka-stk-deco-pill">
        <Sparkles size={13} />
        <span>{el.text || 'YENİ'}</span>
      </div>
    );
  }

  return null;
}
