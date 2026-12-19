import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  Heart,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { memo, useMemo, useRef, useState } from 'react';
import {
  FILLABLE_STORY_TEMPLATES,
  TEMPLATE_CATEGORIES,
  TEMPLATE_PALETTES,
  getSavedFillableTemplateIds,
  toggleSavedFillableTemplateId,
  type FillableStoryTemplate,
  type FillableTemplateCategory,
  type TemplatePaletteKey,
} from '../../data/fillableStoryTemplates';
import {
  createInitialFillableState,
  renderFillableTemplateToBlob,
  type FillableTemplateState,
} from '../../utils/fillableTemplateCanvas';
import { pickSingleImageNative } from '../../utils/nativeMediaPicker';

export interface FillableTemplateExportPayload {
  blob: Blob;
  previewUrl: string;
  templateId: string;
  promptTitle: string;
}

interface FillableTemplatesHubProps {
  initialTemplateId?: string | null;
  publishing?: boolean;
  publishStatus?: string | null;
  onClose: () => void;
  onEditInStudio: (payload: FillableTemplateExportPayload) => void;
  onPublishDirect: (payload: FillableTemplateExportPayload) => void;
}

const PALETTE_KEYS = Object.keys(TEMPLATE_PALETTES) as TemplatePaletteKey[];

/**
 * Her şablon kartının gerçek görsel tasarımını (9:16 mini önizleme)
 * hafif DOM/CSS katmanıyla anında çizer — 104 şablonun tamamı canlı görünür.
 */
const FillableTemplateCardPreview = memo(function FillableTemplateCardPreview({
  template,
  saved,
  compact = false,
  onSelect,
  onToggleSave,
}: {
  template: FillableStoryTemplate;
  saved: boolean;
  compact?: boolean;
  onSelect: (tpl: FillableStoryTemplate) => void;
  onToggleSave: (id: string) => void;
}) {
  const theme = TEMPLATE_PALETTES[template.themeKey];

  return (
    <div
      className={`reka-ftpl-card ${compact ? 'reka-ftpl-card--compact' : ''}`}
      style={{
        background: theme.bg,
        color: theme.text,
        borderColor: theme.border,
      }}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(template)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(template);
        }
      }}
    >
      {/* Üst kaydet butonu */}
      <button
        type="button"
        className={`reka-ftpl-save-btn ${saved ? 'reka-ftpl-save-btn--saved' : ''}`}
        aria-label={saved ? 'Kaydedilenlerden çıkar' : 'Şablonu kaydet'}
        onClick={(e) => {
          e.stopPropagation();
          onToggleSave(template.id);
        }}
      >
        <Bookmark size={13} fill={saved ? 'currentColor' : 'none'} />
      </button>

      {/* Şablon iç çerçevesi */}
      <div className="reka-ftpl-card-inner" style={{ borderColor: theme.border }}>
        {/* Başlık */}
        <div className="reka-ftpl-mini-head">
          <div className="reka-ftpl-mini-title" style={{ color: theme.text }}>
            {template.title}
          </div>
          {template.subtitle && (
            <div
              className="reka-ftpl-mini-sub"
              style={{
                background: theme.cardBg,
                color: theme.accent,
                borderColor: theme.border,
              }}
            >
              {template.subtitle}
            </div>
          )}
        </div>

        {/* Türüne göre gerçek mini tasarım gövdesi */}
        <div className="reka-ftpl-mini-body">
          {template.kind === 'this_or_that' && (
            <div className="reka-ftpl-mini-tot">
              {(template.pairs || []).slice(0, 7).map(([l, r], idx) => (
                <div key={idx} className="reka-ftpl-mini-tot-row">
                  <span
                    className="reka-ftpl-mini-tot-num"
                    style={{ background: theme.accent }}
                  >
                    {idx + 1}
                  </span>
                  <span
                    className="reka-ftpl-mini-tot-pill"
                    style={{
                      background: idx === 0 || idx === 3 ? theme.checkColor : theme.cardBg,
                      color: idx === 0 || idx === 3 ? '#fff' : theme.text,
                      borderColor: theme.border,
                    }}
                  >
                    {l}
                  </span>
                  <span
                    className="reka-ftpl-mini-tot-pill"
                    style={{
                      background: idx === 1 || idx === 5 ? theme.checkColor : theme.cardBg,
                      color: idx === 1 || idx === 5 ? '#fff' : theme.text,
                      borderColor: theme.border,
                    }}
                  >
                    {r}
                  </span>
                </div>
              ))}
            </div>
          )}

          {template.kind === 'bingo' && (
            <div className="reka-ftpl-mini-bingo">
              {(template.items || []).slice(0, 16).map((item, idx) => {
                const sampleHit = idx === 1 || idx === 6 || idx === 10;
                return (
                  <div
                    key={idx}
                    className="reka-ftpl-mini-bingo-cell"
                    style={{
                      background: sampleHit ? theme.checkColor : theme.cardBg,
                      color: sampleHit ? '#fff' : theme.text,
                      borderColor: theme.border,
                    }}
                  >
                    <span>{item}</span>
                  </div>
                );
              })}
            </div>
          )}

          {template.kind === 'heart_grid' && (
            <div className="reka-ftpl-mini-hearts">
              {(template.items || []).slice(0, 12).map((item, idx) => {
                const sampleHit = idx === 0 || idx === 4 || idx === 7 || idx === 10;
                return (
                  <div
                    key={idx}
                    className="reka-ftpl-mini-heart-cell"
                    style={{
                      background: theme.cardBg,
                      borderColor: sampleHit ? theme.checkColor : theme.border,
                    }}
                  >
                    <Heart
                      size={11}
                      color={sampleHit ? theme.checkColor : theme.muted}
                      fill={sampleHit ? theme.checkColor : 'none'}
                    />
                    <span>{item}</span>
                  </div>
                );
              })}
            </div>
          )}

          {template.kind === 'city_bubbles' && (
            <div className="reka-ftpl-mini-cities">
              {(template.items || []).slice(0, 16).map((item, idx) => {
                const sampleHit = idx === 0 || idx === 2 || idx === 5 || idx === 11;
                return (
                  <div key={idx} className="reka-ftpl-mini-city">
                    <span
                      className="reka-ftpl-mini-city-dot"
                      style={{
                        background: sampleHit ? theme.checkColor : theme.cardBg,
                        borderColor: sampleHit ? theme.checkColor : theme.border,
                      }}
                    >
                      {sampleHit ? '❤️' : item.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="reka-ftpl-mini-city-lbl">{item}</span>
                  </div>
                );
              })}
            </div>
          )}

          {template.kind === 'checklist' && (
            <div className="reka-ftpl-mini-check">
              {(template.items || []).slice(0, 10).map((item, idx) => {
                const sampleHit = idx === 0 || idx === 3 || idx === 6;
                return (
                  <div
                    key={idx}
                    className="reka-ftpl-mini-check-item"
                    style={{
                      background: sampleHit ? theme.checkColor : theme.cardBg,
                      color: sampleHit ? '#fff' : theme.text,
                      borderColor: theme.border,
                    }}
                  >
                    <span className="reka-ftpl-mini-check-box">
                      {sampleHit ? '✓' : ''}
                    </span>
                    <span>{item}</span>
                  </div>
                );
              })}
            </div>
          )}

          {template.kind === 'fill_form' && (
            <div className="reka-ftpl-mini-form">
              {template.hasPhotoBox && (
                <div
                  className="reka-ftpl-mini-form-photo"
                  style={{ background: theme.cardBg, borderColor: theme.border }}
                >
                  <Camera size={12} color={theme.muted} />
                </div>
              )}
              {(template.fields || []).slice(0, template.hasPhotoBox ? 5 : 7).map((f, idx) => (
                <div
                  key={idx}
                  className="reka-ftpl-mini-form-row"
                  style={{ background: theme.cardBg, borderColor: theme.border }}
                >
                  <span style={{ color: theme.accent, fontWeight: 700 }}>{f.label}:</span>
                  <span style={{ color: theme.muted }}>{f.placeholder}</span>
                </div>
              ))}
            </div>
          )}

          {template.kind === 'quiz_radio' && (
            <div className="reka-ftpl-mini-quiz">
              {(template.quizBlocks || []).slice(0, 6).map((blk, idx) => (
                <div
                  key={idx}
                  className="reka-ftpl-mini-quiz-box"
                  style={{ background: theme.cardBg, borderColor: theme.border }}
                >
                  <div className="reka-ftpl-mini-quiz-q" style={{ color: theme.accent }}>
                    {blk.question}
                  </div>
                  {blk.options.slice(0, 3).map((opt, oi) => (
                    <div key={oi} className="reka-ftpl-mini-quiz-opt">
                      <span
                        className="reka-ftpl-mini-radio"
                        style={{
                          borderColor: oi === idx % 3 ? theme.checkColor : theme.border,
                          background: oi === idx % 3 ? theme.checkColor : 'transparent',
                        }}
                      />
                      <span>{opt}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {template.kind === 'top_list' && (
            <div className="reka-ftpl-mini-top">
              {(template.items || []).slice(0, 8).map((item, idx) => (
                <div
                  key={idx}
                  className="reka-ftpl-mini-top-row"
                  style={{ background: theme.cardBg, borderColor: theme.border }}
                >
                  <span
                    className="reka-ftpl-mini-top-rank"
                    style={{ background: idx < 3 ? theme.checkColor : theme.accent }}
                  >
                    {idx + 1}
                  </span>
                  <span style={{ color: theme.muted }}>
                    {item.replace(/^\d+\.\s*/, '')}
                  </span>
                </div>
              ))}
            </div>
          )}

          {template.kind === 'photo_grid_6' && (
            <div className="reka-ftpl-mini-photo6">
              {(template.slotLabels || ['1', '2', '3', '4', '5', '6']).map((lbl, idx) => (
                <div
                  key={idx}
                  className="reka-ftpl-mini-photo6-cell"
                  style={{
                    background:
                      idx % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)',
                    borderColor: theme.border,
                  }}
                >
                  <ImagePlus size={12} color={theme.muted} />
                  <span className="reka-ftpl-mini-photo6-lbl">{lbl}</span>
                </div>
              ))}
            </div>
          )}

          {template.kind === 'prompt_photo' && (
            <div className="reka-ftpl-mini-prompt">
              <div
                className="reka-ftpl-mini-prompt-box"
                style={{ background: theme.cardBg, borderColor: theme.border }}
              >
                <Sparkles size={18} color={theme.accent} />
                <span style={{ color: theme.muted }}>
                  {template.promptHint || 'Fotoğrafını & notunu ekle'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Instagram tarzı alt "Sen de Ekle" rozeti */}
        <div className="reka-ftpl-mini-pill">
          <span className="reka-ftpl-mini-pill-dot">↩</span>
          <span className="reka-ftpl-mini-pill-cta">Sen de Ekle</span>
        </div>
      </div>
    </div>
  );
});

export function FillableTemplatesHub({
  initialTemplateId = null,
  publishing = false,
  publishStatus = null,
  onClose,
  onEditInStudio,
  onPublishDirect,
}: FillableTemplatesHubProps) {
  const [activeTab, setActiveTab] = useState<'browse' | 'saved'>('browse');
  const [category, setCategory] = useState<FillableTemplateCategory>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [savedIds, setSavedIds] = useState<string[]>(() => getSavedFillableTemplateIds());

  // Etkileşimli doldurma ekranı state'i
  const [activeTemplate, setActiveTemplate] = useState<FillableStoryTemplate | null>(() =>
    initialTemplateId
      ? FILLABLE_STORY_TEMPLATES.find((t) => t.id === initialTemplateId) || null
      : null
  );
  const [fillState, setFillState] = useState<FillableTemplateState>(() => {
    const initial =
      (initialTemplateId &&
        FILLABLE_STORY_TEMPLATES.find((t) => t.id === initialTemplateId)) ||
      FILLABLE_STORY_TEMPLATES[0];
    return createInitialFillableState(initial);
  });
  const [exportingMode, setExportingMode] = useState<'studio' | 'publish' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Fotoğraf yükleme için gizli input
  const photoInputRef = useRef<HTMLInputElement>(null);
  const pendingPhotoSlotRef = useRef<number>(0);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const handleToggleSave = (id: string) => {
    setSavedIds(toggleSavedFillableTemplateId(id));
  };

  const openTemplateFiller = (tpl: FillableStoryTemplate) => {
    setActiveTemplate(tpl);
    setFillState(createInitialFillableState(tpl));
    setExportError(null);
  };

  const popularTemplates = useMemo(
    () => FILLABLE_STORY_TEMPLATES.filter((t) => t.section === 'popular'),
    []
  );
  const recommendedTemplates = useMemo(
    () => FILLABLE_STORY_TEMPLATES.filter((t) => t.section === 'recommended'),
    []
  );
  const promptTemplates = useMemo(
    () => FILLABLE_STORY_TEMPLATES.filter((t) => t.section === 'prompts'),
    []
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return FILLABLE_STORY_TEMPLATES.filter((t) => {
      if (activeTab === 'saved' && !savedSet.has(t.id)) return false;
      if (category !== 'all' && t.category !== category) return false;
      if (!q) return true;
      const haystack = [
        t.title,
        t.subtitle || '',
        ...(t.items || []),
        ...(t.pairs ? t.pairs.flat() : []),
        ...(t.fields ? t.fields.map((f) => f.label) : []),
        ...(t.slotLabels || []),
      ]
        .join(' ')
        .toLocaleLowerCase('tr-TR');
      return haystack.includes(q);
    });
  }, [activeTab, category, searchQuery, savedSet]);

  const pickPhotoForSlot = async (slotIndex: number) => {
    pendingPhotoSlotRef.current = slotIndex;
    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickSingleImageNative('photos');
        if (picked) {
          setFillState((prev) => ({
            ...prev,
            slotPhotos: { ...prev.slotPhotos, [slotIndex]: picked.previewUrl },
          }));
        }
      } catch {
        // Fallback to HTML input
        photoInputRef.current?.click();
      }
      return;
    }
    photoInputRef.current?.click();
  };

  const handleWebPhotoPicked = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const slotIndex = pendingPhotoSlotRef.current;
    setFillState((prev) => ({
      ...prev,
      slotPhotos: { ...prev.slotPhotos, [slotIndex]: url },
    }));
  };

  const toggleCheckedIndex = (idx: number) => {
    setFillState((prev) => {
      const exists = prev.checkedIndices.includes(idx);
      return {
        ...prev,
        checkedIndices: exists
          ? prev.checkedIndices.filter((x) => x !== idx)
          : [...prev.checkedIndices, idx],
      };
    });
  };

  const handleExport = async (mode: 'studio' | 'publish') => {
    if (!activeTemplate || exportingMode || publishing) return;
    setExportError(null);
    setExportingMode(mode);
    try {
      const { blob, previewUrl } = await renderFillableTemplateToBlob(
        activeTemplate,
        fillState
      );
      const payload: FillableTemplateExportPayload = {
        blob,
        previewUrl,
        templateId: activeTemplate.id,
        promptTitle: (fillState.customTitle || activeTemplate.title).trim(),
      };
      if (mode === 'studio') {
        onEditInStudio(payload);
      } else {
        onPublishDirect(payload);
      }
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Şablon dışa aktarılamadı.'
      );
    } finally {
      setExportingMode(null);
    }
  };

  // =========================================================================
  // GÖRÜNÜM 2: ETKİLEŞİMLİ ŞABLON DOLDURMA STÜDYOSU
  // =========================================================================
  if (activeTemplate) {
    const theme =
      TEMPLATE_PALETTES[fillState.themeKey] ||
      TEMPLATE_PALETTES[activeTemplate.themeKey];
    const isSaved = savedSet.has(activeTemplate.id);
    const checkedSet = new Set(fillState.checkedIndices);

    return (
      <div className="reka-ftpl-root reka-ftpl-root--filler">
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            handleWebPhotoPicked(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Üst çubuk */}
        <header className="reka-ftpl-filler-bar">
          <button
            type="button"
            className="reka-ftpl-icon-btn"
            onClick={() => setActiveTemplate(null)}
            aria-label="Şablon listesine dön"
          >
            <ArrowLeft size={21} />
          </button>

          <div className="reka-ftpl-filler-palette" aria-label="Tema rengi seç">
            {PALETTE_KEYS.map((key) => {
              const p = TEMPLATE_PALETTES[key];
              const active = fillState.themeKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`reka-ftpl-color-dot ${
                    active ? 'reka-ftpl-color-dot--active' : ''
                  }`}
                  style={{ background: p.bg, borderColor: active ? '#fff' : p.border }}
                  onClick={() => setFillState((prev) => ({ ...prev, themeKey: key }))}
                  aria-label={`Tema ${key}`}
                />
              );
            })}
          </div>

          <div className="reka-ftpl-filler-actions">
            <button
              type="button"
              className="reka-ftpl-icon-btn"
              onClick={() => setFillState(createInitialFillableState(activeTemplate))}
              aria-label="Sıfırla"
              title="Sıfırla"
            >
              <RotateCcw size={18} />
            </button>
            <button
              type="button"
              className="reka-ftpl-icon-btn"
              onClick={() => handleToggleSave(activeTemplate.id)}
              aria-label={isSaved ? 'Kaydedilenlerden çıkar' : 'Kaydet'}
            >
              <Bookmark size={19} fill={isSaved ? '#fff' : 'none'} />
            </button>
          </div>
        </header>

        {exportError && <div className="reka-ftpl-error">{exportError}</div>}

        {/* Ortadaki 9:16 Doldurulabilir Canlı Şablon Kartı */}
        <div className="reka-ftpl-filler-stage-wrap">
          <div
            className="reka-ftpl-canvas"
            style={{
              background:
                activeTemplate.kind === 'prompt_photo' && fillState.slotPhotos[0]
                  ? `linear-gradient(180deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.18) 48%, rgba(0,0,0,0.78) 100%), url(${fillState.slotPhotos[0]}) center/cover no-repeat`
                  : theme.bg,
              color:
                activeTemplate.kind === 'prompt_photo' && fillState.slotPhotos[0]
                  ? '#FFFFFF'
                  : theme.text,
              borderColor: theme.border,
            }}
          >
            {/* Düzenlenebilir Başlık */}
            <div className="reka-ftpl-canvas-header">
              <input
                type="text"
                className="reka-ftpl-title-input"
                value={fillState.customTitle}
                onChange={(e) =>
                  setFillState((prev) => ({ ...prev, customTitle: e.target.value }))
                }
                style={{
                  color:
                    activeTemplate.kind === 'prompt_photo' && fillState.slotPhotos[0]
                      ? '#FFFFFF'
                      : theme.text,
                }}
                aria-label="Şablon başlığı"
              />
              {activeTemplate.subtitle && (
                <div
                  className="reka-ftpl-canvas-sub"
                  style={{
                    background: theme.cardBg,
                    color:
                      activeTemplate.kind === 'prompt_photo' && fillState.slotPhotos[0]
                        ? '#FFFFFF'
                        : theme.accent,
                    borderColor: theme.border,
                  }}
                >
                  {activeTemplate.subtitle}
                </div>
              )}
            </div>

            {/* Etkileşimli İçerik Alanı */}
            <div className="reka-ftpl-canvas-body">
              {/* 1) O MU, BU MU? */}
              {activeTemplate.kind === 'this_or_that' && (
                <div className="reka-ftpl-edit-tot">
                  {(activeTemplate.pairs || []).map(([left, right], idx) => {
                    const choice = fillState.thisOrThat[idx];
                    return (
                      <div key={idx} className="reka-ftpl-edit-tot-row">
                        <span
                          className="reka-ftpl-edit-tot-num"
                          style={{ background: theme.accent }}
                        >
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          className="reka-ftpl-edit-tot-opt"
                          style={{
                            background:
                              choice === 'left' ? theme.checkColor : theme.cardBg,
                            color: choice === 'left' ? '#FFFFFF' : theme.text,
                            borderColor:
                              choice === 'left' ? theme.checkColor : theme.border,
                          }}
                          onClick={() =>
                            setFillState((prev) => ({
                              ...prev,
                              thisOrThat: {
                                ...prev.thisOrThat,
                                [idx]: prev.thisOrThat[idx] === 'left' ? undefined! : 'left',
                              },
                            }))
                          }
                        >
                          <span className="reka-ftpl-cb">
                            {choice === 'left' && <Check size={11} strokeWidth={3} />}
                          </span>
                          <span>{left}</span>
                        </button>
                        <button
                          type="button"
                          className="reka-ftpl-edit-tot-opt"
                          style={{
                            background:
                              choice === 'right' ? theme.checkColor : theme.cardBg,
                            color: choice === 'right' ? '#FFFFFF' : theme.text,
                            borderColor:
                              choice === 'right' ? theme.checkColor : theme.border,
                          }}
                          onClick={() =>
                            setFillState((prev) => ({
                              ...prev,
                              thisOrThat: {
                                ...prev.thisOrThat,
                                [idx]:
                                  prev.thisOrThat[idx] === 'right' ? undefined! : 'right',
                              },
                            }))
                          }
                        >
                          <span className="reka-ftpl-cb">
                            {choice === 'right' && <Check size={11} strokeWidth={3} />}
                          </span>
                          <span>{right}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 2) 4x4 BINGO */}
              {activeTemplate.kind === 'bingo' && (
                <div className="reka-ftpl-edit-bingo">
                  {(activeTemplate.items || []).slice(0, 16).map((label, idx) => {
                    const on = checkedSet.has(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="reka-ftpl-edit-bingo-cell"
                        style={{
                          background: on ? theme.checkColor : theme.cardBg,
                          color: on ? '#FFFFFF' : theme.text,
                          borderColor: on ? theme.checkColor : theme.border,
                        }}
                        onClick={() => toggleCheckedIndex(idx)}
                      >
                        {on && (
                          <span
                            className="reka-ftpl-bingo-tick"
                            style={{ color: theme.checkColor }}
                          >
                            <Check size={10} strokeWidth={3} />
                          </span>
                        )}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 3) KALPLİ SEVİYE TABLOSU */}
              {activeTemplate.kind === 'heart_grid' && (
                <div className="reka-ftpl-edit-hearts">
                  {(activeTemplate.items || []).slice(0, 12).map((label, idx) => {
                    const on = checkedSet.has(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="reka-ftpl-edit-heart-cell"
                        style={{
                          background: theme.cardBg,
                          color: theme.text,
                          borderColor: on ? theme.checkColor : theme.border,
                        }}
                        onClick={() => toggleCheckedIndex(idx)}
                      >
                        <Heart
                          size={22}
                          color={on ? theme.checkColor : theme.muted}
                          fill={on ? theme.checkColor : 'none'}
                        />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 4) GEZDİĞİN ŞEHİRLER / ROZETLER */}
              {activeTemplate.kind === 'city_bubbles' && (
                <div className="reka-ftpl-edit-cities">
                  {(activeTemplate.items || []).slice(0, 16).map((label, idx) => {
                    const on = checkedSet.has(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="reka-ftpl-edit-city-btn"
                        style={{ color: theme.text }}
                        onClick={() => toggleCheckedIndex(idx)}
                      >
                        <span
                          className="reka-ftpl-edit-city-circle"
                          style={{
                            background: on ? theme.checkColor : theme.cardBg,
                            borderColor: on ? theme.checkColor : theme.border,
                            color: on ? '#fff' : theme.accent,
                          }}
                        >
                          {on ? '❤️' : label.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="reka-ftpl-edit-city-name">{label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 5) 2 SÜTUN CHECKLIST */}
              {activeTemplate.kind === 'checklist' && (
                <div className="reka-ftpl-edit-check">
                  {(activeTemplate.items || []).map((label, idx) => {
                    const on = checkedSet.has(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="reka-ftpl-edit-check-item"
                        style={{
                          background: on ? theme.checkColor : theme.cardBg,
                          color: on ? '#FFFFFF' : theme.text,
                          borderColor: on ? theme.checkColor : theme.border,
                        }}
                        onClick={() => toggleCheckedIndex(idx)}
                      >
                        <span className="reka-ftpl-check-circle">
                          {on && <Check size={11} strokeWidth={3} />}
                        </span>
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 6) BOŞLUK DOLDURMA FORMU */}
              {activeTemplate.kind === 'fill_form' && (
                <div className="reka-ftpl-edit-form">
                  {activeTemplate.hasPhotoBox && (
                    <button
                      type="button"
                      className="reka-ftpl-edit-form-photo"
                      style={{
                        background: theme.cardBg,
                        borderColor: theme.border,
                        color: theme.muted,
                      }}
                      onClick={() => void pickPhotoForSlot(0)}
                    >
                      {fillState.slotPhotos[0] ? (
                        <img src={fillState.slotPhotos[0]} alt="Seçilen" />
                      ) : (
                        <>
                          <Camera size={20} />
                          <span>Fotoğraf ekle</span>
                        </>
                      )}
                    </button>
                  )}
                  {(activeTemplate.fields || []).map((f, idx) => (
                    <label
                      key={idx}
                      className="reka-ftpl-edit-form-field"
                      style={{
                        background: theme.cardBg,
                        borderColor: fillState.formValues[idx]
                          ? theme.accent
                          : theme.border,
                      }}
                    >
                      <span style={{ color: theme.accent }}>{f.label}</span>
                      <input
                        type="text"
                        value={fillState.formValues[idx] || ''}
                        placeholder={f.placeholder}
                        style={{ color: theme.text }}
                        onChange={(e) =>
                          setFillState((prev) => ({
                            ...prev,
                            formValues: { ...prev.formValues, [idx]: e.target.value },
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
              )}

              {/* 7) 6 SORULUK RADYO ANKET */}
              {activeTemplate.kind === 'quiz_radio' && (
                <div className="reka-ftpl-edit-quiz">
                  {(activeTemplate.quizBlocks || []).slice(0, 6).map((blk, bIdx) => (
                    <div
                      key={bIdx}
                      className="reka-ftpl-edit-quiz-card"
                      style={{ background: theme.cardBg, borderColor: theme.border }}
                    >
                      <div
                        className="reka-ftpl-edit-quiz-q"
                        style={{ color: theme.accent }}
                      >
                        {blk.question}
                      </div>
                      {blk.options.map((opt, oIdx) => {
                        const selected = fillState.quizChoices[bIdx] === oIdx;
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            className="reka-ftpl-edit-quiz-opt"
                            style={{ color: selected ? theme.text : theme.muted }}
                            onClick={() =>
                              setFillState((prev) => ({
                                ...prev,
                                quizChoices: { ...prev.quizChoices, [bIdx]: oIdx },
                              }))
                            }
                          >
                            <span
                              className="reka-ftpl-edit-radio"
                              style={{
                                borderColor: selected ? theme.checkColor : theme.border,
                              }}
                            >
                              {selected && (
                                <span
                                  className="reka-ftpl-edit-radio-dot"
                                  style={{ background: theme.checkColor }}
                                />
                              )}
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {/* 8) TOP 10 LİSTE */}
              {activeTemplate.kind === 'top_list' && (
                <div className="reka-ftpl-edit-top">
                  {(activeTemplate.items || []).map((placeholder, idx) => (
                    <div
                      key={idx}
                      className="reka-ftpl-edit-top-row"
                      style={{
                        background: theme.cardBg,
                        borderColor: fillState.formValues[idx]
                          ? theme.accent
                          : theme.border,
                      }}
                    >
                      <span
                        className="reka-ftpl-edit-top-rank"
                        style={{
                          background: idx < 3 ? theme.checkColor : theme.accent,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={fillState.formValues[idx] || ''}
                        placeholder={placeholder.replace(/^\d+\.\s*/, '')}
                        style={{ color: theme.text }}
                        onChange={(e) =>
                          setFillState((prev) => ({
                            ...prev,
                            formValues: { ...prev.formValues, [idx]: e.target.value },
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* 9) 6 FOTOĞRAFLI KOLAJ ŞABLONU */}
              {activeTemplate.kind === 'photo_grid_6' && (
                <div className="reka-ftpl-edit-photo6">
                  {(activeTemplate.slotLabels || ['1', '2', '3', '4', '5', '6']).map(
                    (lbl, idx) => {
                      const imgUrl = fillState.slotPhotos[idx];
                      return (
                        <button
                          key={idx}
                          type="button"
                          className="reka-ftpl-edit-photo6-cell"
                          style={{
                            background: theme.cardBg,
                            borderColor: theme.border,
                          }}
                          onClick={() => void pickPhotoForSlot(idx)}
                        >
                          {imgUrl ? (
                            <img src={imgUrl} alt={lbl} />
                          ) : (
                            <ImagePlus size={22} color={theme.muted} />
                          )}
                          <span className="reka-ftpl-edit-photo6-lbl">{lbl}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              )}

              {/* 10) FOTOĞRAF + İSTEM KARTI */}
              {activeTemplate.kind === 'prompt_photo' && (
                <div className="reka-ftpl-edit-prompt">
                  <button
                    type="button"
                    className="reka-ftpl-prompt-photo-btn"
                    onClick={() => void pickPhotoForSlot(0)}
                  >
                    <ImagePlus size={18} />
                    <span>
                      {fillState.slotPhotos[0]
                        ? 'Arka plan fotoğrafını değiştir'
                        : 'Arka plan fotoğrafı ekle'}
                    </span>
                  </button>

                  <textarea
                    rows={3}
                    className="reka-ftpl-prompt-textarea"
                    placeholder={
                      activeTemplate.promptHint || 'Şarkını veya notunu yaz...'
                    }
                    value={fillState.promptText}
                    onChange={(e) =>
                      setFillState((prev) => ({
                        ...prev,
                        promptText: e.target.value,
                      }))
                    }
                    style={{
                      background: fillState.slotPhotos[0]
                        ? 'rgba(12,16,22,0.72)'
                        : theme.cardBg,
                      color: fillState.slotPhotos[0] ? '#FFFFFF' : theme.text,
                      borderColor: fillState.slotPhotos[0]
                        ? 'rgba(255,255,255,0.28)'
                        : theme.border,
                    }}
                  />
                </div>
              )}
            </div>

            {/* Alt bilgi ipucu */}
            <div className="reka-ftpl-canvas-hint">
              Dokunarak doldur · Hikâyede <strong>Sen de Ekle</strong> etiketiyle paylaşılır
            </div>
          </div>
        </div>

        {/* Alt Instagram tarzı 2 butonlu eylem çubuğu: Düzenle | Hikâyen → */}
        <footer className="reka-ftpl-filler-footer">
          <button
            type="button"
            className="reka-ftpl-btn-secondary"
            disabled={Boolean(exportingMode) || publishing}
            onClick={() => void handleExport('studio')}
          >
            {exportingMode === 'studio' ? (
              <Loader2 size={17} className="spin" />
            ) : (
              <span>Düzenle</span>
            )}
          </button>

          <button
            type="button"
            className="reka-ftpl-btn-primary"
            disabled={Boolean(exportingMode) || publishing}
            onClick={() => void handleExport('publish')}
          >
            {exportingMode === 'publish' || publishing ? (
              <>
                <Loader2 size={17} className="spin" />
                <span>{publishStatus || 'Paylaşılıyor...'}</span>
              </>
            ) : (
              <>
                <span>Hikâyen</span>
                <ChevronRight size={18} />
              </>
            )}
          </button>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // GÖRÜNÜM 1: INSTAGRAM TARZI "GÖZ AT / KAYDEDİLENLER" ŞABLON GALERİSİ
  // =========================================================================
  const showCuratedSections =
    activeTab === 'browse' && category === 'all' && searchQuery.trim() === '';

  return (
    <div className="reka-ftpl-root">
      {/* Üst Başlık: < | Göz at   Kaydedilenler | 🔍 + */}
      <header className="reka-ftpl-topbar">
        <button
          type="button"
          className="reka-ftpl-icon-btn"
          onClick={onClose}
          aria-label="Kapat"
        >
          <ArrowLeft size={22} />
        </button>

        <div className="reka-ftpl-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'browse'}
            className={`reka-ftpl-tab ${
              activeTab === 'browse' ? 'reka-ftpl-tab--active' : ''
            }`}
            onClick={() => setActiveTab('browse')}
          >
            Göz at
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'saved'}
            className={`reka-ftpl-tab ${
              activeTab === 'saved' ? 'reka-ftpl-tab--active' : ''
            }`}
            onClick={() => setActiveTab('saved')}
          >
            Kaydedilenler
            {savedIds.length > 0 && (
              <span className="reka-ftpl-tab-count">{savedIds.length}</span>
            )}
          </button>
        </div>

        <div className="reka-ftpl-topbar-right">
          <button
            type="button"
            className={`reka-ftpl-icon-btn ${
              searchOpen ? 'reka-ftpl-icon-btn--active' : ''
            }`}
            onClick={() => {
              setSearchOpen((v) => !v);
              if (searchOpen) setSearchQuery('');
            }}
            aria-label="Şablon ara"
          >
            <Search size={19} />
          </button>
          <button
            type="button"
            className="reka-ftpl-icon-btn"
            onClick={onClose}
            aria-label="Fotoğraf seçiciye dön"
            title="Galeriden hikâye seç"
          >
            <Plus size={22} />
          </button>
        </div>
      </header>

      {/* Arama Çubuğu */}
      {searchOpen && (
        <div className="reka-ftpl-search-wrap">
          <Search size={16} className="reka-ftpl-search-ico" />
          <input
            type="search"
            className="reka-ftpl-search-input"
            placeholder="Şablon ara... (örn. O mu bu mu, şehir, bingo, şarkı)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          {searchQuery && (
            <button
              type="button"
              className="reka-ftpl-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Temizle"
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}

      {/* Kategori Filtre Hapları */}
      <div className="reka-ftpl-cats" role="tablist">
        {TEMPLATE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={category === cat.id}
            className={`reka-ftpl-cat-pill ${
              category === cat.id ? 'reka-ftpl-cat-pill--active' : ''
            }`}
            onClick={() => setCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Ana Kaydırılabilir İçerik */}
      <div className="reka-ftpl-scroll">
        {showCuratedSections ? (
          <>
            {/* 1. Popüler şablonlar */}
            <section className="reka-ftpl-section">
              <div className="reka-ftpl-section-head">
                <h2>Popüler şablonlar</h2>
                <span>{popularTemplates.length}</span>
              </div>
              <div className="reka-ftpl-hscroll">
                {popularTemplates.map((tpl) => (
                  <FillableTemplateCardPreview
                    key={tpl.id}
                    template={tpl}
                    saved={savedSet.has(tpl.id)}
                    onSelect={openTemplateFiller}
                    onToggleSave={handleToggleSave}
                  />
                ))}
              </div>
            </section>

            {/* 2. Sana özel tavsiyeler */}
            <section className="reka-ftpl-section">
              <div className="reka-ftpl-section-head">
                <h2>Sana özel tavsiyeler</h2>
                <span>{recommendedTemplates.length}</span>
              </div>
              <div className="reka-ftpl-hscroll">
                {recommendedTemplates.slice(0, 18).map((tpl) => (
                  <FillableTemplateCardPreview
                    key={tpl.id}
                    template={tpl}
                    saved={savedSet.has(tpl.id)}
                    onSelect={openTemplateFiller}
                    onToggleSave={handleToggleSave}
                  />
                ))}
              </div>
            </section>

            {/* 3. Popüler istemler (Instagram koyu istem şeridi) */}
            <section className="reka-ftpl-section">
              <div className="reka-ftpl-section-head">
                <h2>Popüler istemler</h2>
                <span>{promptTemplates.length}</span>
              </div>
              <div className="reka-ftpl-prompts-strip">
                {promptTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="reka-ftpl-prompt-card"
                    onClick={() => openTemplateFiller(tpl)}
                  >
                    <div className="reka-ftpl-prompt-card-title">{tpl.title}</div>
                    {tpl.subtitle && (
                      <div className="reka-ftpl-prompt-card-sub">{tpl.subtitle}</div>
                    )}
                    <div className="reka-ftpl-prompt-card-cta">
                      <Camera size={14} />
                      <span>Sen de Ekle</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 4. Tüm Şablonlar (104'ü birden canlı tasarımlarıyla 2 sütun ızgara) */}
            <section className="reka-ftpl-section">
              <div className="reka-ftpl-section-head">
                <h2>Tüm şablonlar</h2>
                <span>{FILLABLE_STORY_TEMPLATES.length} şablon</span>
              </div>
              <div className="reka-ftpl-grid">
                {FILLABLE_STORY_TEMPLATES.map((tpl) => (
                  <FillableTemplateCardPreview
                    key={tpl.id}
                    template={tpl}
                    compact
                    saved={savedSet.has(tpl.id)}
                    onSelect={openTemplateFiller}
                    onToggleSave={handleToggleSave}
                  />
                ))}
              </div>
            </section>
          </>
        ) : filteredTemplates.length === 0 ? (
          <div className="reka-ftpl-empty">
            <Bookmark size={32} opacity={0.45} />
            <p>
              {activeTab === 'saved'
                ? 'Henüz kaydettiğin bir şablon yok. Beğendiğin şablonların sağ üstündeki yer imine dokunabilirsin.'
                : 'Aramanla eşleşen şablon bulunamadı.'}
            </p>
            {activeTab === 'saved' && (
              <button
                type="button"
                className="reka-ftpl-empty-btn"
                onClick={() => setActiveTab('browse')}
              >
                Şablonlara göz at
              </button>
            )}
          </div>
        ) : (
          <section className="reka-ftpl-section">
            <div className="reka-ftpl-section-head">
              <h2>
                {activeTab === 'saved'
                  ? 'Kaydedilen şablonlar'
                  : TEMPLATE_CATEGORIES.find((c) => c.id === category)?.label ||
                    'Sonuçlar'}
              </h2>
              <span>{filteredTemplates.length} şablon</span>
            </div>
            <div className="reka-ftpl-grid">
              {filteredTemplates.map((tpl) => (
                <FillableTemplateCardPreview
                  key={tpl.id}
                  template={tpl}
                  compact
                  saved={savedSet.has(tpl.id)}
                  onSelect={openTemplateFiller}
                  onToggleSave={handleToggleSave}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
