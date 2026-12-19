import {
  AtSign,
  BarChart2,
  Camera,
  Clock,
  Frame,
  Hash,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Link2,
  Music2,
  Plus,
  Reply,
  Scissors,
  Search,
  Smile,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { searchProfilesForMention } from '../../services/socialService';
import type {
  ProfileSummary,
  StoryElement,
  StoryPhotoStickerShape,
} from '../../types/social';
import { RekaAvatar } from './RekaAvatar';

const STICKER_ACCENT_COLORS = [
  '#1A1F26',
  'linear-gradient(135deg, #2D3E4D, #1B2732)',
  'linear-gradient(135deg, #E1306C, #833AB4)',
  'linear-gradient(135deg, #FF7A18, #AF002D)',
  'linear-gradient(135deg, #168AAD, #184E77)',
  'linear-gradient(135deg, #2B9348, #007F5F)',
];

const SLIDER_EMOJIS = ['😍', '🔥', '😂', '💯', '❄️', '😮', '🫶', '✨', '🎉', '😢'];
const AVATAR_MOODS = ['✨', '😍', '🔥', '😎', '🫶', '☕', '🌙', '🎵'];
const QUICK_EMOJIS = [
  '😍', '🔥', '✨', '🤍', '😂', '🫶', '💫', '🌙', '🎵', '📸', '🦋', '☕',
  '🌿', '❄️', '🎉', '💯', '❤️', '🙌', '🤩', '😎', '🌸', '⚡', '🍿', '🎧',
];

const CUTOUT_SHAPES: Array<{ id: StoryPhotoStickerShape; label: string }> = [
  { id: 'circle', label: 'Daire' },
  { id: 'rounded', label: 'Yuvarlak' },
  { id: 'square', label: 'Kare' },
  { id: 'heart', label: 'Kalp' },
  { id: 'star', label: 'Yıldız' },
];

type SubEditorMode =
  | null
  | 'mention'
  | 'add_yours'
  | 'countdown'
  | 'poll'
  | 'question'
  | 'slider'
  | 'link'
  | 'hashtag'
  | 'frame'
  | 'photo'
  | 'photo_strip'
  | 'cutout'
  | 'avatar';

async function compressFileToStickerDataUrl(
  file: File,
  maxDim = 420
): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Görsel okunamadı.'));
      i.src = url;
    });
    const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(2, Math.round((img.naturalWidth || maxDim) * ratio));
    const h = Math.max(2, Math.round((img.naturalHeight || maxDim) * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas hatası.');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function getDefaultCountdownInputValue(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getCurrentClockParts(): { hhmm: string; dayTr: string; digits: string } {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const dayTr = new Intl.DateTimeFormat('tr-TR', { weekday: 'long' })
    .format(now)
    .toLocaleUpperCase('tr-TR');
  return { hhmm: `${hh}:${mm}`, dayTr, digits: `${hh}${mm}` };
}

interface StoryStickerDrawerProps {
  open: boolean;
  onClose: () => void;
  onAddElement: (el: Omit<StoryElement, 'id'>) => void;
  onOpenMusic: () => void;
  userAvatarUrl?: string | null;
  username?: string;
}

export function StoryStickerDrawer({
  open,
  onClose,
  onAddElement,
  onOpenMusic,
  userAvatarUrl,
  username,
}: StoryStickerDrawerProps) {
  const [search, setSearch] = useState('');
  const [subEditor, setSubEditor] = useState<SubEditorMode>(null);
  const [colorIdx, setColorIdx] = useState(0);

  // Bahsetme
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionResults, setMentionResults] = useState<ProfileSummary[]>([]);

  // Sen de Ekle
  const [addYoursText, setAddYoursText] = useState('');

  // Geri sayım
  const [countdownName, setCountdownName] = useState('');
  const [countdownLocalDt, setCountdownLocalDt] = useState(getDefaultCountdownInputValue);

  // Anket (2..4 şık)
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['Evet', 'Hayır']);

  // Sorular
  const [questionPrompt, setQuestionPrompt] = useState('Bana bir soru sor...');

  // Emoji kaydırıcı
  const [sliderPrompt, setSliderPrompt] = useState('');
  const [sliderEmoji, setSliderEmoji] = useState('😍');

  // Bağlantı
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');

  // Konu etiketi
  const [hashtagText, setHashtagText] = useState('');

  // Fotoğraf / Çerçeve / Şerit / Kesim
  const [pickedImageUrl, setPickedImageUrl] = useState<string | null>(null);
  const [pickedStripUrls, setPickedStripUrls] = useState<string[]>([]);
  const [frameCaption, setFrameCaption] = useState('');
  const [cutoutShape, setCutoutShape] = useState<StoryPhotoStickerShape>('circle');
  const [imageBusy, setImageBusy] = useState(false);

  // Avatar
  const [avatarLabel, setAvatarLabel] = useState('');
  const [avatarMood, setAvatarMood] = useState('✨');

  const singleImgInputRef = useRef<HTMLInputElement | null>(null);
  const stripImgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setSubEditor(null);
      setSearch('');
    }
  }, [open]);

  useEffect(() => {
    if (subEditor !== 'mention') return;
    let active = true;
    const t = window.setTimeout(() => {
      void searchProfilesForMention(mentionQuery, 12).then((list) => {
        if (active) setMentionResults(list);
      });
    }, 140);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [subEditor, mentionQuery]);

  const clockNow = useMemo(() => getCurrentClockParts(), [open]);
  const activeAccent = STICKER_ACCENT_COLORS[colorIdx % STICKER_ACCENT_COLORS.length];
  const cycleColor = () => setColorIdx((c) => (c + 1) % STICKER_ACCENT_COLORS.length);

  const normalizedSearch = search.trim().toLocaleLowerCase('tr-TR');
  const matchesQuery = (...keywords: string[]) => {
    if (!normalizedSearch) return true;
    return keywords.some((k) => k.toLocaleLowerCase('tr-TR').includes(normalizedSearch));
  };

  const closeAll = () => {
    setSubEditor(null);
    onClose();
  };

  const openSubEditor = (mode: SubEditorMode) => {
    setColorIdx(0);
    setPickedImageUrl(null);
    setPickedStripUrls([]);
    if (mode === 'mention') setMentionQuery('');
    if (mode === 'add_yours') setAddYoursText('');
    if (mode === 'countdown') {
      setCountdownName('');
      setCountdownLocalDt(getDefaultCountdownInputValue());
    }
    if (mode === 'poll') {
      setPollQuestion('');
      setPollOptions(['Evet', 'Hayır']);
    }
    if (mode === 'question') setQuestionPrompt('Bana bir soru sor...');
    if (mode === 'slider') {
      setSliderPrompt('');
      setSliderEmoji('😍');
    }
    if (mode === 'link') {
      setLinkUrl('');
      setLinkLabel('');
    }
    if (mode === 'hashtag') setHashtagText('');
    if (mode === 'frame') setFrameCaption('');
    if (mode === 'cutout') setCutoutShape('circle');
    if (mode === 'avatar') {
      setAvatarLabel(username ? `@${username}` : '');
      setAvatarMood('✨');
    }
    setSubEditor(mode);
  };

  const handleSingleImgPicked = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    setImageBusy(true);
    try {
      const dataUrl = await compressFileToStickerDataUrl(file, 440);
      if (subEditor === 'photo') {
        onAddElement({
          type: 'photo',
          x: 50,
          y: 46,
          text: '',
          imageUrl: dataUrl,
          photoShape: 'rounded',
        });
        closeAll();
      } else {
        setPickedImageUrl(dataUrl);
      }
    } finally {
      setImageBusy(false);
    }
  };

  const handleStripImgsPicked = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImageBusy(true);
    try {
      const valid = Array.from(files)
        .filter((f) => f.type.startsWith('image/'))
        .slice(0, 4);
      const encoded = await Promise.all(
        valid.map((f) => compressFileToStickerDataUrl(f, 340))
      );
      setPickedStripUrls((prev) => [...prev, ...encoded].slice(0, 4));
    } finally {
      setImageBusy(false);
    }
  };

  // Geri sayım önizleme basamakları
  const countdownPreviewDigits = useMemo(() => {
    const target = new Date(countdownLocalDt).getTime();
    const diff = Number.isFinite(target) ? Math.max(0, target - Date.now()) : 0;
    const totalSec = Math.floor(diff / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (days > 0) {
      return [
        String(Math.min(99, days)).padStart(2, '0'),
        String(hrs).padStart(2, '0'),
        String(mins).padStart(2, '0'),
      ];
    }
    return [
      String(hrs).padStart(2, '0'),
      String(mins).padStart(2, '0'),
      String(secs).padStart(2, '0'),
    ];
  }, [countdownLocalDt]);

  if (!open) return null;

  return (
    <>
      <input
        ref={singleImgInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          void handleSingleImgPicked(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={stripImgInputRef}
        type="file"
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          void handleStripImgsPicked(e.target.files);
          e.target.value = '';
        }}
      />

      {/* TAM EKRAN ÇIKARTMA DÜZENLEYİCİLERİ (Görsel 1, 3, 4) */}
      {subEditor !== null ? (
        <div
          className="reka-stk-editor-backdrop"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Üst çubuk: İptal · Renk Çarkı · Bitti */}
          <div className="reka-stk-editor-top">
            <button
              type="button"
              className="reka-stk-editor-textbtn"
              onClick={() => setSubEditor(null)}
            >
              İptal
            </button>

            {['add_yours', 'countdown', 'question', 'hashtag', 'mention'].includes(
              subEditor
            ) ? (
              <button
                type="button"
                className="reka-stk-color-wheel"
                onClick={cycleColor}
                aria-label="Rengi değiştir"
                title="Rengi değiştir"
              />
            ) : (
              <span />
            )}

            <button
              type="button"
              className="reka-stk-editor-textbtn reka-stk-editor-textbtn--done"
              onClick={() => {
                if (subEditor === 'add_yours') {
                  onAddElement({
                    type: 'add_yours',
                    x: 50,
                    y: 66,
                    text: addYoursText.trim() || 'Günün anısını paylaş',
                    accentColor: activeAccent,
                    authorAvatarUrl: userAvatarUrl,
                    authorUsername: username,
                  });
                  closeAll();
                } else if (subEditor === 'countdown') {
                  const targetDate = new Date(countdownLocalDt);
                  const iso = Number.isFinite(targetDate.getTime())
                    ? targetDate.toISOString()
                    : new Date(Date.now() + 86_400_000).toISOString();
                  onAddElement({
                    type: 'countdown',
                    x: 50,
                    y: 44,
                    text: countdownName.trim() || 'GERİ SAYIM',
                    countdownTargetIso: iso,
                    accentColor: activeAccent,
                  });
                  closeAll();
                } else if (subEditor === 'poll') {
                  const cleanedOpts = pollOptions
                    .map((o) => o.trim())
                    .filter(Boolean);
                  const finalOpts =
                    cleanedOpts.length >= 2 ? cleanedOpts : ['Evet', 'Hayır'];
                  onAddElement({
                    type: 'poll',
                    x: 50,
                    y: 52,
                    text: pollQuestion.trim() || 'Hangisi?',
                    pollOptionA: finalOpts[0],
                    pollOptionB: finalOpts[1],
                    pollOptions: finalOpts,
                  });
                  closeAll();
                } else if (subEditor === 'question') {
                  onAddElement({
                    type: 'question',
                    x: 50,
                    y: 50,
                    text: questionPrompt.trim() || 'Bana bir soru sor...',
                    accentColor: activeAccent,
                    authorAvatarUrl: userAvatarUrl,
                    authorUsername: username,
                  });
                  closeAll();
                } else if (subEditor === 'slider') {
                  onAddElement({
                    type: 'slider',
                    x: 50,
                    y: 54,
                    text: sliderPrompt.trim() || 'Ne kadar sevdin?',
                    sliderEmoji,
                  });
                  closeAll();
                } else if (subEditor === 'link') {
                  const cleanUrl = linkUrl.trim();
                  if (!cleanUrl) return;
                  onAddElement({
                    type: 'link',
                    x: 50,
                    y: 62,
                    text: linkLabel.trim(),
                    linkUrl: cleanUrl,
                  });
                  closeAll();
                } else if (subEditor === 'hashtag') {
                  const clean = hashtagText.replace(/^#/, '').trim();
                  if (!clean) return;
                  onAddElement({
                    type: 'hashtag',
                    x: 50,
                    y: 50,
                    text: `#${clean}`,
                    accentColor: activeAccent,
                  });
                  closeAll();
                } else if (subEditor === 'frame') {
                  if (!pickedImageUrl) return;
                  onAddElement({
                    type: 'frame',
                    x: 50,
                    y: 48,
                    text: frameCaption.trim() || 'Anı',
                    subtitle: new Intl.DateTimeFormat('tr-TR', {
                      day: '2-digit',
                      month: 'short',
                    }).format(new Date()),
                    imageUrl: pickedImageUrl,
                  });
                  closeAll();
                } else if (subEditor === 'cutout') {
                  if (!pickedImageUrl) return;
                  onAddElement({
                    type: 'cutout',
                    x: 50,
                    y: 48,
                    text: '',
                    imageUrl: pickedImageUrl,
                    photoShape: cutoutShape,
                  });
                  closeAll();
                } else if (subEditor === 'photo_strip') {
                  if (pickedStripUrls.length === 0) return;
                  onAddElement({
                    type: 'photo_strip',
                    x: 50,
                    y: 48,
                    text: frameCaption.trim(),
                    imageUrls: pickedStripUrls,
                  });
                  closeAll();
                } else if (subEditor === 'avatar') {
                  onAddElement({
                    type: 'avatar',
                    x: 50,
                    y: 48,
                    text: avatarLabel.trim(),
                    sliderEmoji: avatarMood,
                    authorAvatarUrl: userAvatarUrl,
                    authorUsername: username,
                  });
                  closeAll();
                } else if (subEditor === 'mention') {
                  const clean = mentionQuery.replace(/^@/, '').trim();
                  if (!clean) return;
                  onAddElement({
                    type: 'mention',
                    x: 50,
                    y: 48,
                    text: `@${clean}`,
                    accentColor: colorIdx === 0 ? undefined : activeAccent,
                  });
                  closeAll();
                }
              }}
            >
              Bitti
            </button>
          </div>

          <div className="reka-stk-editor-body">
            {/* 1) GERİ SAYIM (Görsel 1) */}
            {subEditor === 'countdown' && (
              <div className="reka-stk-editor-center">
                <div
                  className="reka-stk-edit-card reka-stk-edit-card--countdown"
                  style={{ background: activeAccent }}
                >
                  <input
                    type="text"
                    className="reka-stk-cd-title-input"
                    placeholder="GERİ SAYIM ADI"
                    value={countdownName}
                    onChange={(e) => setCountdownName(e.target.value)}
                    maxLength={42}
                    autoFocus
                  />
                  <div className="reka-stk-countdown-digits reka-stk-countdown-digits--lg">
                    <span className="reka-stk-digit">{countdownPreviewDigits[0][0]}</span>
                    <span className="reka-stk-digit">{countdownPreviewDigits[0][1]}</span>
                    <span className="reka-stk-colon">:</span>
                    <span className="reka-stk-digit">{countdownPreviewDigits[1][0]}</span>
                    <span className="reka-stk-digit">{countdownPreviewDigits[1][1]}</span>
                    <span className="reka-stk-colon">:</span>
                    <span className="reka-stk-digit">{countdownPreviewDigits[2][0]}</span>
                    <span className="reka-stk-digit">{countdownPreviewDigits[2][1]}</span>
                  </div>
                  <label className="reka-stk-cd-picker-label">
                    <span>Bitiş tarihini ve saatini ayarla</span>
                    <input
                      type="datetime-local"
                      value={countdownLocalDt}
                      onChange={(e) => setCountdownLocalDt(e.target.value)}
                    />
                  </label>
                </div>
                <p className="reka-stk-editor-hint">
                  İnsanlar hatırlatmaları açabilecek ve hikâyelerindeki bu geri sayımı paylaşabilecek.
                </p>
              </div>
            )}

            {/* 2) SEN DE EKLE (Görsel 3) */}
            {subEditor === 'add_yours' && (
              <div className="reka-stk-editor-center">
                <div
                  className="reka-stk-edit-card reka-stk-edit-card--addyours"
                  style={{ background: activeAccent }}
                >
                  <input
                    type="text"
                    className="reka-stk-ay-input"
                    placeholder="Bir istem yaz"
                    value={addYoursText}
                    onChange={(e) => setAddYoursText(e.target.value)}
                    maxLength={70}
                    autoFocus
                  />
                  <div className="reka-stk-ay-preview-row">
                    <span className="reka-stk-addyours-pink">
                      <Reply size={14} />
                    </span>
                    <RekaAvatar src={userAvatarUrl} username={username} size={26} />
                  </div>
                  <div className="reka-stk-ay-cta-preview">
                    <Camera size={15} />
                    <span>Sen de Ekle</span>
                  </div>
                </div>
                <p className="reka-stk-editor-hint">
                  İnsanlar bu çıkartmaya eklenen hikâyeleri görebilir ve kendi hikâyelerini ekleyebilir.
                </p>
              </div>
            )}

            {/* 3) ANKET (Görsel 4 — 2..4 şık) */}
            {subEditor === 'poll' && (
              <div className="reka-stk-editor-center">
                <div className="reka-stk-edit-card reka-stk-edit-card--poll">
                  <input
                    type="text"
                    className="reka-stk-poll-q-input"
                    placeholder="SORU SOR..."
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    maxLength={80}
                    autoFocus
                  />
                  <div className="reka-stk-poll-edit-opts">
                    {pollOptions.map((opt, idx) => (
                      <div key={idx} className="reka-stk-poll-edit-row">
                        <input
                          type="text"
                          value={opt}
                          placeholder={`Şık ${idx + 1}`}
                          maxLength={32}
                          onChange={(e) => {
                            const next = [...pollOptions];
                            next[idx] = e.target.value;
                            setPollOptions(next);
                          }}
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            className="reka-stk-poll-rm"
                            onClick={() =>
                              setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Şıkkı sil"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                    {pollOptions.length < 4 && (
                      <button
                        type="button"
                        className="reka-stk-poll-add-opt"
                        onClick={() => setPollOptions((prev) => [...prev, ''])}
                      >
                        <Plus size={14} />
                        <span>Bir şık daha ekle...</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 4) SORULAR */}
            {subEditor === 'question' && (
              <div className="reka-stk-editor-center">
                <div
                  className="reka-stk-edit-card reka-stk-edit-card--question"
                  style={{ background: activeAccent }}
                >
                  <div className="reka-stk-question-avatar">
                    <RekaAvatar src={userAvatarUrl} username={username} size={42} />
                  </div>
                  <input
                    type="text"
                    className="reka-stk-ay-input"
                    placeholder="Bana bir soru sor..."
                    value={questionPrompt}
                    onChange={(e) => setQuestionPrompt(e.target.value)}
                    maxLength={70}
                    autoFocus
                  />
                  <div className="reka-stk-question-fake-input">Bir şey yaz...</div>
                </div>
                <p className="reka-stk-editor-hint">
                  İzleyiciler doğrudan bu kart üzerinden sana yanıt gönderebilir.
                </p>
              </div>
            )}

            {/* 5) EMOJİ KAYDIRICI */}
            {subEditor === 'slider' && (
              <div className="reka-stk-editor-center">
                <div className="reka-stk-edit-card reka-stk-edit-card--slider">
                  <input
                    type="text"
                    className="reka-stk-ay-input"
                    placeholder="Bir soru veya başlık yaz..."
                    value={sliderPrompt}
                    onChange={(e) => setSliderPrompt(e.target.value)}
                    maxLength={60}
                    autoFocus
                  />
                  <div className="reka-stk-slider-track-wrap" style={{ marginTop: 12 }}>
                    <div className="reka-stk-slider-track">
                      <div className="reka-stk-slider-fill" style={{ width: '65%' }} />
                    </div>
                    <span className="reka-stk-slider-thumb" style={{ left: '65%' }}>
                      {sliderEmoji}
                    </span>
                  </div>
                  <div className="reka-stk-emoji-strip">
                    {SLIDER_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className={`reka-stk-emoji-pick ${
                          sliderEmoji === em ? 'reka-stk-emoji-pick--active' : ''
                        }`}
                        onClick={() => setSliderEmoji(em)}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 6) BAĞLANTI */}
            {subEditor === 'link' && (
              <div className="reka-stk-editor-center">
                <div className="reka-stk-edit-card reka-stk-edit-card--form">
                  <label className="reka-stk-field">
                    <span>Bağlantı URL&apos;si</span>
                    <input
                      type="url"
                      placeholder="https://ornek.com"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      autoFocus
                    />
                  </label>
                  <label className="reka-stk-field">
                    <span>Çıkartma metni (isteğe bağlı)</span>
                    <input
                      type="text"
                      placeholder="Örn. Web siteme göz at"
                      value={linkLabel}
                      onChange={(e) => setLinkLabel(e.target.value)}
                      maxLength={40}
                    />
                  </label>
                </div>
              </div>
            )}

            {/* 7) # KONU ETİKETİ */}
            {subEditor === 'hashtag' && (
              <div className="reka-stk-editor-center">
                <div
                  className="reka-stk-tag-edit-pill"
                  style={{ background: activeAccent }}
                >
                  <span>#</span>
                  <input
                    type="text"
                    placeholder="konuetiketi"
                    value={hashtagText}
                    onChange={(e) =>
                      setHashtagText(e.target.value.replace(/\s+/g, ''))
                    }
                    maxLength={32}
                    autoFocus
                  />
                </div>
                <p className="reka-stk-editor-hint">
                  İzleyiciler bu etikete dokunduğunda ilgili konu akışına gider.
                </p>
              </div>
            )}

            {/* 8) @ BAHSETME */}
            {subEditor === 'mention' && (
              <div className="reka-stk-editor-center">
                <div
                  className="reka-stk-tag-edit-pill"
                  style={{ background: activeAccent }}
                >
                  <span>@</span>
                  <input
                    type="text"
                    placeholder="kullaniciadi"
                    value={mentionQuery}
                    onChange={(e) =>
                      setMentionQuery(e.target.value.replace(/^@/, ''))
                    }
                    maxLength={32}
                    autoFocus
                  />
                </div>
                {mentionResults.length > 0 && (
                  <div className="reka-stk-mention-list">
                    {mentionResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="reka-stk-mention-row"
                        onClick={() => {
                          onAddElement({
                            type: 'mention',
                            x: 50,
                            y: 46,
                            text: `@${p.username}`,
                            accentColor: colorIdx === 0 ? undefined : activeAccent,
                          });
                          closeAll();
                        }}
                      >
                        <RekaAvatar
                          src={p.resolvedAvatarUrl}
                          displayName={p.display_name}
                          username={p.username}
                          size={30}
                        />
                        <div>
                          <strong>@{p.username}</strong>
                          <small>{p.display_name}</small>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 9) ÇERÇEVELER (Polaroid Dokun-Aç) */}
            {subEditor === 'frame' && (
              <div className="reka-stk-editor-center">
                <div className="reka-stk-edit-card reka-stk-edit-card--form">
                  {pickedImageUrl ? (
                    <div className="reka-stk-frame-edit-preview">
                      <img src={pickedImageUrl} alt="" />
                      <button
                        type="button"
                        className="reka-stk-pick-btn"
                        onClick={() => singleImgInputRef.current?.click()}
                      >
                        Fotoğrafı değiştir
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="reka-stk-pick-btn reka-stk-pick-btn--lg"
                      disabled={imageBusy}
                      onClick={() => singleImgInputRef.current?.click()}
                    >
                      <Frame size={22} />
                      <span>{imageBusy ? 'Hazırlanıyor...' : 'Çerçeve için fotoğraf seç'}</span>
                    </button>
                  )}
                  <label className="reka-stk-field">
                    <span>Alt yazı</span>
                    <input
                      type="text"
                      placeholder="Örn. En sevdiğim an ✨"
                      value={frameCaption}
                      onChange={(e) => setFrameCaption(e.target.value)}
                      maxLength={40}
                    />
                  </label>
                </div>
                <p className="reka-stk-editor-hint">
                  İzleyiciler fotoğrafı net görmek için Polaroid çerçeveye dokunur.
                </p>
              </div>
            )}

            {/* 10) KESİMLER (Şekilli Fotoğraf Çıkartması) */}
            {subEditor === 'cutout' && (
              <div className="reka-stk-editor-center">
                <div className="reka-stk-edit-card reka-stk-edit-card--form">
                  {pickedImageUrl ? (
                    <div className="reka-stk-cutout-preview-wrap">
                      <div
                        className={`reka-stk-photo reka-stk-photo--${cutoutShape} reka-stk-photo--cutout`}
                      >
                        <img src={pickedImageUrl} alt="" />
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="reka-stk-pick-btn reka-stk-pick-btn--lg"
                      disabled={imageBusy}
                      onClick={() => singleImgInputRef.current?.click()}
                    >
                      <Scissors size={22} />
                      <span>{imageBusy ? 'Hazırlanıyor...' : 'Kesim için fotoğraf seç'}</span>
                    </button>
                  )}
                  <div className="reka-stk-shape-row">
                    {CUTOUT_SHAPES.map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        className={`reka-subpill ${
                          cutoutShape === sh.id ? 'reka-subpill--active' : ''
                        }`}
                        onClick={() => setCutoutShape(sh.id)}
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 11) FOTOĞRAF ŞERİDİ */}
            {subEditor === 'photo_strip' && (
              <div className="reka-stk-editor-center">
                <div className="reka-stk-edit-card reka-stk-edit-card--form">
                  <div className="reka-stk-strip-picker-grid">
                    {pickedStripUrls.map((u, i) => (
                      <div key={i} className="reka-stk-strip-pick-thumb">
                        <img src={u} alt="" />
                        <button
                          type="button"
                          onClick={() =>
                            setPickedStripUrls((prev) => prev.filter((_, idx) => idx !== i))
                          }
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                    {pickedStripUrls.length < 4 && (
                      <button
                        type="button"
                        className="reka-stk-strip-add-cell"
                        disabled={imageBusy}
                        onClick={() => stripImgInputRef.current?.click()}
                      >
                        <Plus size={20} />
                        <span>{pickedStripUrls.length}/4</span>
                      </button>
                    )}
                  </div>
                  <label className="reka-stk-field">
                    <span>Şerit etiketi (isteğe bağlı)</span>
                    <input
                      type="text"
                      placeholder="Örn. Hafta sonu"
                      value={frameCaption}
                      onChange={(e) => setFrameCaption(e.target.value)}
                      maxLength={28}
                    />
                  </label>
                </div>
              </div>
            )}

            {/* 12) AVATAR ÇIKARTMASI */}
            {subEditor === 'avatar' && (
              <div className="reka-stk-editor-center">
                <div className="reka-stk-edit-card reka-stk-edit-card--form">
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                    <div className="reka-stk-avatar-ring">
                      <RekaAvatar src={userAvatarUrl} username={username} size={68} />
                      <span className="reka-stk-avatar-mood">{avatarMood}</span>
                    </div>
                  </div>
                  <div className="reka-stk-emoji-strip">
                    {AVATAR_MOODS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className={`reka-stk-emoji-pick ${
                          avatarMood === em ? 'reka-stk-emoji-pick--active' : ''
                        }`}
                        onClick={() => setAvatarMood(em)}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <label className="reka-stk-field">
                    <span>Alt etiket (isteğe bağlı)</span>
                    <input
                      type="text"
                      placeholder="Örn. Mood ✨"
                      value={avatarLabel}
                      onChange={(e) => setAvatarLabel(e.target.value)}
                      maxLength={28}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* INSTAGRAM TARZI KOYU ÇIKARTMA ÇEKMECESİ (Görsel 5 — Konum hariç) */
        <div
          className="reka-stk-drawer-backdrop"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Hikâye çıkartmaları"
        >
          <div
            className="reka-stk-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reka-stk-drawer-handle" />

            {/* Arama kutusu */}
            <div className="reka-stk-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                placeholder="Ara"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="reka-stk-search-clear"
                  onClick={() => setSearch('')}
                  aria-label="Aramayı temizle"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="reka-stk-drawer-scroll">
              {/* Instagram çıkartma hapları (Konum hariç) */}
              <div className="reka-stk-pill-cloud">
                {matchesQuery('bahsetme', 'mention', 'etiket', '@') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('mention')}
                  >
                    <AtSign size={17} color="#FF9F2E" />
                    <span>bahsetme</span>
                  </button>
                )}

                {matchesQuery('müzik', 'muzik', 'şarkı', 'ses') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => {
                      onClose();
                      onOpenMusic();
                    }}
                  >
                    <Music2 size={17} color="#FF3B7F" />
                    <span>Müzik</span>
                  </button>
                )}

                {matchesQuery('sen de ekle', 'add yours', 'istem', 'zincir') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('add_yours')}
                  >
                    <Layers size={17} color="#FF2E7E" />
                    <span>Sen de Ekle</span>
                  </button>
                )}

                {matchesQuery('çerçeveler', 'cerceveler', 'polaroid', 'frame') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('frame')}
                  >
                    <Frame size={17} color="#FF9F2E" />
                    <span>Çerçeveler</span>
                  </button>
                )}

                {matchesQuery('fotoğraf şeridi', 'fotograf seridi', 'strip', 'kolaj') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('photo_strip')}
                  >
                    <ImageIcon size={17} color="#D9F1F7" />
                    <span>Fotoğraf şeridi</span>
                  </button>
                )}

                {matchesQuery('fotoğraf', 'fotograf', 'resim', 'görsel') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => {
                      setSubEditor('photo');
                      setTimeout(() => singleImgInputRef.current?.click(), 40);
                    }}
                  >
                    <ImageIcon size={17} color="#4ADE80" />
                    <span>Fotoğraf</span>
                  </button>
                )}

                {matchesQuery('kesimler', 'cutout', 'kırp', 'makas') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('cutout')}
                  >
                    <Scissors size={17} color="#84CC16" />
                    <span>Kesimler</span>
                  </button>
                )}

                {matchesQuery('sorular', 'soru', 'bana sor', 'question') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('question')}
                  >
                    <HelpCircle size={17} color="#A855F7" />
                    <span>Sorular</span>
                  </button>
                )}

                {matchesQuery('avatar', 'profil', 'ifade') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('avatar')}
                  >
                    <Smile size={17} color="#FB923C" />
                    <span>Avatar</span>
                  </button>
                )}

                {matchesQuery('emoji', 'ifade', 'kalp') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill reka-stk-drawer-pill--emoji-circle"
                    onClick={() => {
                      onAddElement({ type: 'emoji', x: 50, y: 46, text: '😍' });
                      closeAll();
                    }}
                    aria-label="Hızlı emoji ekle"
                  >
                    <span>😍</span>
                  </button>
                )}

                {matchesQuery('anket', 'oy', 'poll', 'şık') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('poll')}
                  >
                    <BarChart2 size={17} color="#38BDF8" />
                    <span>Anket</span>
                  </button>
                )}

                {matchesQuery('kaydırıcı', 'kaydirici', 'slider', 'emoji', 'puan') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill reka-stk-drawer-pill--slider-mini"
                    onClick={() => openSubEditor('slider')}
                    aria-label="Emoji kaydırıcı"
                  >
                    <span className="reka-stk-mini-slider-bar">
                      <span className="reka-stk-mini-slider-fill" />
                      <span className="reka-stk-mini-slider-em">😍</span>
                    </span>
                  </button>
                )}

                {matchesQuery('bağlantı', 'baglanti', 'link', 'url') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('link')}
                  >
                    <Link2 size={17} color="#3B82F6" />
                    <span>Bağlantı</span>
                  </button>
                )}

                {matchesQuery('konu etiketi', 'hashtag', '#', 'etiket') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('hashtag')}
                  >
                    <Hash size={17} color="#C084FC" />
                    <span>konu etiketi</span>
                  </button>
                )}

                {matchesQuery('geri sayım', 'geri sayim', 'sayaç', 'countdown', 'zaman') && (
                  <button
                    type="button"
                    className="reka-stk-drawer-pill"
                    onClick={() => openSubEditor('countdown')}
                  >
                    <Clock size={17} color="#EF4444" />
                    <span>Geri sayım</span>
                  </button>
                )}
              </div>

              {/* Alt Grafik Çıkartmalar (Saat · ❤️ 1 · SOUND ON · Kırmızı Ok — Görsel 5) */}
              {matchesQuery('saat', 'gün', 'kalp', 'ses', 'sound', 'ok', 'dekor') && (
                <div className="reka-stk-graphic-grid">
                  <button
                    type="button"
                    className="reka-stk-graphic-tile"
                    onClick={() => {
                      onAddElement({
                        type: 'clock_badge',
                        x: 50,
                        y: 26,
                        text: `${clockNow.hhmm}|${clockNow.dayTr}`,
                      });
                      closeAll();
                    }}
                  >
                    <div className="reka-stk-clock-badge reka-stk-clock-badge--sm">
                      <span className="reka-stk-clock-flip">{clockNow.digits[0]}</span>
                      <span className="reka-stk-clock-flip">{clockNow.digits[1]}</span>
                      <span className="reka-stk-clock-flip">{clockNow.digits[2]}</span>
                      <span className="reka-stk-clock-flip">{clockNow.digits[3]}</span>
                      <span className="reka-stk-clock-day">{clockNow.dayTr}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="reka-stk-graphic-tile"
                    onClick={() => {
                      onAddElement({
                        type: 'deco_badge',
                        x: 50,
                        y: 44,
                        text: '1',
                        subtitle: 'heart',
                      });
                      closeAll();
                    }}
                  >
                    <div className="reka-stk-deco-heart">
                      <Heart size={14} fill="#fff" color="#fff" />
                      <span>1</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="reka-stk-graphic-tile"
                    onClick={() => {
                      onAddElement({
                        type: 'deco_badge',
                        x: 50,
                        y: 74,
                        text: 'SOUND ON',
                        subtitle: 'sound',
                      });
                      closeAll();
                    }}
                  >
                    <div className="reka-stk-deco-sound">
                      <Volume2 size={15} />
                      <span>SOUND ON</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="reka-stk-graphic-tile"
                    onClick={() => {
                      onAddElement({
                        type: 'deco_badge',
                        x: 50,
                        y: 48,
                        text: 'OK',
                        subtitle: 'arrow',
                      });
                      closeAll();
                    }}
                    aria-label="Kırmızı ok çıkartması"
                  >
                    <svg width="48" height="28" viewBox="0 0 64 36" fill="none">
                      <path
                        d="M4 28 C20 12, 38 10, 56 16 M46 8 L58 16 L45 24"
                        stroke="#FF2E4D"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              )}

              {/* Hızlı Emojiler */}
              <div className="reka-stk-quick-emojis">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className="reka-stk-quick-emoji-btn"
                    onClick={() => {
                      onAddElement({ type: 'emoji', x: 50, y: 46, text: em });
                      closeAll();
                    }}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
