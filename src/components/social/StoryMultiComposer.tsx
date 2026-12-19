import {
  ArrowLeft,
  ArrowRight,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Shuffle,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { MediaType } from '../../types/social';
import {
  getCollageLayoutById,
  getCollageLayoutsForCount,
  getDefaultCollageLayoutId,
  getStoryTemplateById,
  getStoryTemplateThemeById,
  renderStoryCollageToBlob,
  renderStoryTemplateToBlob,
  STORY_TEMPLATE_THEMES,
  STORY_TEMPLATES,
  type CollageLayoutId,
  type StoryTemplateId,
  type StoryTemplateThemeId,
} from '../../utils/storyCollageTemplates';

export interface StorySelectedMedia {
  id: string;
  nativeKey?: string;
  file: File | Blob;
  previewUrl: string;
  posterUrl?: string | null;
  mediaType: MediaType;
}

export type StoryMultiMode = 'separate' | 'collage' | 'template';

interface StoryMultiComposerProps {
  items: StorySelectedMedia[];
  initialMode?: StoryMultiMode;
  initialTemplateId?: StoryTemplateId;
  publishing?: boolean;
  publishStatus?: string | null;
  onBack: () => void;
  onUpdateItems: (next: StorySelectedMedia[]) => void;
  onEditComposed: (payload: { blob: Blob; previewUrl: string }) => void;
  onEditSeparateSlides: (items: StorySelectedMedia[]) => void;
  onPublishSeparate: (items: StorySelectedMedia[]) => void;
  onPublishComposed: (payload: { blob: Blob; previewUrl: string }) => void;
}

const COLLAGE_BORDER_COLORS = [
  { id: 'dark', color: '#0D1115', label: 'Koyu' },
  { id: 'white', color: '#F4F8FA', label: 'Beyaz' },
  { id: 'ice', color: '#D9F1F7', label: 'Buz' },
];

export function StoryMultiComposer({
  items,
  initialMode,
  initialTemplateId = 'polaroid',
  publishing = false,
  publishStatus = null,
  onBack,
  onUpdateItems,
  onEditComposed,
  onEditSeparateSlides,
  onPublishSeparate,
  onPublishComposed,
}: StoryMultiComposerProps) {
  const canCollage = items.length >= 2;
  const [mode, setMode] = useState<StoryMultiMode>(
    () => initialMode || (canCollage ? 'collage' : 'template')
  );
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  // Kolaj durumları
  const availableLayouts = useMemo(
    () => getCollageLayoutsForCount(Math.max(2, items.length)),
    [items.length]
  );
  const [layoutId, setLayoutId] = useState<CollageLayoutId>(() =>
    getDefaultCollageLayoutId(Math.max(2, items.length))
  );
  const [collageGap, setCollageGap] = useState<number>(0);
  const [collageBorderColor, setCollageBorderColor] = useState<string>('#0D1115');
  const [swapSourceIdx, setSwapSourceIdx] = useState<number | null>(null);

  // Şablon durumları
  const [templateId, setTemplateId] = useState<StoryTemplateId>(initialTemplateId);
  const activeTemplate = useMemo(() => getStoryTemplateById(templateId), [templateId]);
  const [templateThemeId, setTemplateThemeId] = useState<StoryTemplateThemeId>(
    () => getStoryTemplateById(initialTemplateId).defaultTheme
  );
  const [templateTitle, setTemplateTitle] = useState<string>(
    () => getStoryTemplateById(initialTemplateId).defaultTitle
  );
  const [templateSubtitle, setTemplateSubtitle] = useState<string>(
    () => getStoryTemplateById(initialTemplateId).defaultSubtitle
  );
  const [editingTemplateText, setEditingTemplateText] = useState(false);

  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  // Fotoğraf sayısı değişince uygun kolaj yerleşimine geç
  useEffect(() => {
    if (items.length < 2 && mode === 'collage') {
      setMode('template');
    }
    const valid = availableLayouts.some((l) => l.id === layoutId);
    if (!valid && items.length >= 2) {
      setLayoutId(getDefaultCollageLayoutId(items.length));
    }
    if (activeSlideIdx >= items.length) {
      setActiveSlideIdx(Math.max(0, items.length - 1));
    }
  }, [items.length, availableLayouts, layoutId, mode, activeSlideIdx]);

  const visualUrls = useMemo(
    () =>
      items.map((it) =>
        it.mediaType === 'video' ? it.posterUrl || it.previewUrl : it.previewUrl
      ),
    [items]
  );

  const activeLayout = useMemo(() => getCollageLayoutById(layoutId), [layoutId]);
  const activeTheme = useMemo(
    () => getStoryTemplateThemeById(templateThemeId),
    [templateThemeId]
  );

  const handleSelectTemplate = (id: StoryTemplateId) => {
    const def = getStoryTemplateById(id);
    setTemplateId(id);
    setTemplateThemeId(def.defaultTheme);
    setTemplateTitle(def.defaultTitle);
    setTemplateSubtitle(def.defaultSubtitle);
  };

  const handleCollageCellClick = (cellIdx: number) => {
    if (cellIdx >= items.length) return;
    if (swapSourceIdx === null) {
      setSwapSourceIdx(cellIdx);
      return;
    }
    if (swapSourceIdx === cellIdx) {
      setSwapSourceIdx(null);
      return;
    }
    const next = [...items];
    const tmp = next[swapSourceIdx];
    next[swapSourceIdx] = next[cellIdx];
    next[cellIdx] = tmp;
    onUpdateItems(next);
    setSwapSourceIdx(null);
  };

  const handleRemoveItem = (idx: number) => {
    const next = items.filter((_, i) => i !== idx);
    if (next.length === 0) {
      onBack();
      return;
    }
    onUpdateItems(next);
  };

  const buildComposedResult = async (): Promise<{ blob: Blob; previewUrl: string }> => {
    if (mode === 'collage') {
      return renderStoryCollageToBlob({
        imageUrls: visualUrls,
        layoutId,
        gapPx: collageGap,
        borderColor: collageBorderColor,
      });
    }
    return renderStoryTemplateToBlob({
      imageUrls: visualUrls,
      templateId,
      themeId: templateThemeId,
      title: templateTitle,
      subtitle: templateSubtitle,
    });
  };

  const handleEditClick = async () => {
    if (rendering || publishing) return;
    setRenderError(null);
    if (mode === 'separate') {
      onEditSeparateSlides(items);
      return;
    }
    setRendering(true);
    try {
      const composed = await buildComposedResult();
      onEditComposed(composed);
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Görsel hazırlanamadı.');
    } finally {
      setRendering(false);
    }
  };

  const handlePublishClick = async () => {
    if (rendering || publishing) return;
    setRenderError(null);
    if (mode === 'separate') {
      onPublishSeparate(items);
      return;
    }
    setRendering(true);
    try {
      const composed = await buildComposedResult();
      onPublishComposed(composed);
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Hikâye hazırlanamadı.');
    } finally {
      setRendering(false);
    }
  };

  const activeSlide = items[activeSlideIdx] || items[0];

  const renderTemplateLivePreview = () => {
    const isLight = activeTheme.darkText;
    const fg = isLight ? '#1D2933' : '#F4F8FA';
    const subFg = isLight ? 'rgba(29,41,51,0.68)' : 'rgba(244,248,250,0.75)';
    const photos = visualUrls.slice(0, activeTemplate.maxPhotos);

    return (
      <div
        className="reka-tpl-stage"
        style={{
          background: `linear-gradient(155deg, ${activeTheme.bgStart}, ${activeTheme.bgEnd})`,
          color: fg,
        }}
      >
        {activeTheme.id === 'blur' && photos[0] && (
          <img src={photos[0]} alt="" className="reka-tpl-blur-bg" />
        )}

        {templateId === 'polaroid' && (
          <div className="reka-tpl-polaroid-wrap">
            {photos.length === 1 ? (
              <div className="reka-tpl-polaroid-card reka-tpl-polaroid-card--single">
                <img src={photos[0]} alt="" />
                <div className="reka-tpl-polaroid-cap">
                  <span className="reka-tpl-script">{templateTitle}</span>
                  <small>{templateSubtitle}</small>
                </div>
              </div>
            ) : photos.length === 2 ? (
              <div className="reka-tpl-polaroid-duo">
                <div className="reka-tpl-polaroid-card reka-tpl-polaroid-card--tilt-l">
                  <img src={photos[0]} alt="" />
                </div>
                <div className="reka-tpl-polaroid-card reka-tpl-polaroid-card--tilt-r">
                  <img src={photos[1]} alt="" />
                  <div className="reka-tpl-polaroid-cap">
                    <span className="reka-tpl-script">{templateTitle}</span>
                    <small>{templateSubtitle}</small>
                  </div>
                </div>
              </div>
            ) : (
              <div className="reka-tpl-polaroid-quad-shell">
                <div className="reka-tpl-polaroid-quad">
                  {photos.slice(0, 4).map((u, i) => (
                    <div
                      key={i}
                      className={`reka-tpl-polaroid-mini reka-tpl-polaroid-mini--${i}`}
                    >
                      <img src={u} alt="" />
                    </div>
                  ))}
                </div>
                <div className="reka-tpl-bottom-caption" style={{ color: fg }}>
                  <span className="reka-tpl-script">{templateTitle}</span>
                  <small style={{ color: subFg }}>{templateSubtitle}</small>
                </div>
              </div>
            )}
          </div>
        )}

        {templateId === 'filmstrip' && (
          <div className="reka-tpl-filmstrip">
            <div className="reka-tpl-film-sprockets reka-tpl-film-sprockets--left">
              {Array.from({ length: 12 }).map((_, i) => (
                <span key={i} />
              ))}
            </div>
            <div className="reka-tpl-film-body">
              <div className="reka-tpl-film-head">
                <span>{templateTitle.toUpperCase()}</span>
                <span>{templateSubtitle.toUpperCase()}</span>
              </div>
              <div className="reka-tpl-film-frames">
                {photos.slice(0, 4).map((u, i) => (
                  <div key={i} className="reka-tpl-film-frame">
                    <img src={u} alt="" />
                    <span className="reka-tpl-film-num">0{i + 1}A</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="reka-tpl-film-sprockets reka-tpl-film-sprockets--right">
              {Array.from({ length: 12 }).map((_, i) => (
                <span key={i} />
              ))}
            </div>
          </div>
        )}

        {templateId === 'scrapbook' && (
          <div className="reka-tpl-scrapbook">
            <div className="reka-tpl-scrap-head">
              <strong>{templateTitle}</strong>
              <span style={{ color: subFg }}>{templateSubtitle.toUpperCase()}</span>
            </div>
            <div className={`reka-tpl-scrap-grid reka-tpl-scrap-grid--c${Math.min(6, photos.length)}`}>
              {photos.slice(0, 6).map((u, i) => (
                <div key={i} className={`reka-tpl-scrap-card reka-tpl-scrap-card--${i}`}>
                  <img src={u} alt="" />
                </div>
              ))}
            </div>
          </div>
        )}

        {templateId === 'magazine' && (
          <div className="reka-tpl-magazine">
            {photos[0] && <img src={photos[0]} alt="" className="reka-tpl-mag-hero" />}
            <div className="reka-tpl-mag-border">
              <div className="reka-tpl-mag-title">{templateTitle.toUpperCase()}</div>
              {photos.length > 1 && (
                <div className="reka-tpl-mag-insets">
                  {photos.slice(1, 3).map((u, i) => (
                    <img key={i} src={u} alt="" />
                  ))}
                </div>
              )}
              <div className="reka-tpl-mag-foot">
                <span className="reka-tpl-mag-issue">ISSUE · 2026</span>
                <strong>{templateSubtitle}</strong>
              </div>
            </div>
          </div>
        )}

        {templateId === 'minimal-frame' && (
          <div className="reka-tpl-minimal">
            <div className="reka-tpl-minimal-frame">
              {photos.length >= 2 ? (
                <div className="reka-tpl-minimal-split">
                  <img src={photos[0]} alt="" />
                  <img src={photos[1]} alt="" />
                </div>
              ) : (
                photos[0] && <img src={photos[0]} alt="" />
              )}
            </div>
            <div className="reka-tpl-minimal-foot">
              <span className="reka-tpl-serif">{templateTitle}</span>
              <small style={{ color: subFg }}>{templateSubtitle}</small>
            </div>
          </div>
        )}

        {templateId === 'daily-recap' && (
          <div className="reka-tpl-recap">
            <div className="reka-tpl-recap-head">
              <strong>{templateTitle}</strong>
              <span style={{ color: subFg }}>{templateSubtitle}</span>
            </div>
            <div className="reka-tpl-recap-grid">
              {(photos.length === 1
                ? [{ x: 0, y: 0, w: 1, h: 1 }]
                : getCollageLayoutById(getDefaultCollageLayoutId(photos.length)).cells
              ).map((cell, i) => (
                <div
                  key={i}
                  className="reka-tpl-recap-cell"
                  style={{
                    left: `${cell.x * 100}%`,
                    top: `${cell.y * 100}%`,
                    width: `${cell.w * 100}%`,
                    height: `${cell.h * 100}%`,
                  }}
                >
                  {photos[i] && <img src={photos[i]} alt="" />}
                </div>
              ))}
            </div>
          </div>
        )}

        {templateId === 'add-yours' && (
          <div className="reka-tpl-addyours">
            <div className="reka-tpl-addyours-bg">
              {photos.length >= 2 ? (
                getCollageLayoutById(getDefaultCollageLayoutId(photos.length)).cells.map(
                  (cell, i) => (
                    <div
                      key={i}
                      style={{
                        position: 'absolute',
                        left: `${cell.x * 100}%`,
                        top: `${cell.y * 100}%`,
                        width: `${cell.w * 100}%`,
                        height: `${cell.h * 100}%`,
                      }}
                    >
                      {photos[i] && (
                        <img
                          src={photos[i]}
                          alt=""
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      )}
                    </div>
                  )
                )
              ) : (
                photos[0] && (
                  <img
                    src={photos[0]}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                )
              )}
            </div>
            <div className="reka-tpl-addyours-card">
              <p>{templateTitle}</p>
              <span className="reka-tpl-addyours-pill">+ {templateSubtitle}</span>
            </div>
          </div>
        )}

        {templateId === 'mood-card' && (
          <div className="reka-tpl-mood">
            <div
              className="reka-tpl-mood-card"
              style={{
                background: isLight ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.1)',
                borderColor: isLight ? 'rgba(29,41,51,0.12)' : 'rgba(217,241,247,0.22)',
              }}
            >
              <strong>{templateTitle}</strong>
              <div className="reka-tpl-mood-media">
                {photos.length >= 2 ? (
                  <>
                    <img src={photos[0]} alt="" />
                    <img src={photos[1]} alt="" />
                  </>
                ) : (
                  photos[0] && <img src={photos[0]} alt="" />
                )}
              </div>
              <span
                className="reka-tpl-mood-pill"
                style={{
                  background: isLight ? '#1D2933' : '#D9F1F7',
                  color: isLight ? '#F4F8FA' : '#18242D',
                }}
              >
                {templateSubtitle}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="reka-multi-composer">
      {/* Üst çubuk */}
      <div className="reka-multi-top">
        <button
          type="button"
          className="reka-multi-back-btn"
          onClick={onBack}
          disabled={publishing || rendering}
          aria-label="Geri dön"
        >
          <ArrowLeft size={22} />
        </button>

        <span className="reka-multi-title-pill">
          {mode === 'separate'
            ? `Ayrı Hikâyeler (${items.length})`
            : mode === 'collage'
              ? `Kolaj · ${activeLayout.label}`
              : `Şablon · ${activeTemplate.label}`}
        </span>

        {mode === 'collage' ? (
          <button
            type="button"
            className="reka-multi-top-chip"
            onClick={() => {
              if (items.length < 2) return;
              const rotated = [...items.slice(1), items[0]];
              onUpdateItems(rotated);
              setSwapSourceIdx(null);
            }}
            title="Fotoğrafların sırasını kaydır"
          >
            <Shuffle size={15} />
          </button>
        ) : mode === 'template' ? (
          <button
            type="button"
            className={`reka-multi-top-chip ${
              editingTemplateText ? 'reka-multi-top-chip--active' : ''
            }`}
            onClick={() => setEditingTemplateText((v) => !v)}
            title="Şablon metnini düzenle"
          >
            <Pencil size={15} />
          </button>
        ) : (
          <span style={{ width: 38 }} />
        )}
      </div>

      {renderError && <div className="reka-multi-error">{renderError}</div>}

      {/* Şablon metin düzenleyici açılır satırı */}
      {mode === 'template' && editingTemplateText && (
        <div className="reka-tpl-text-bar">
          <input
            type="text"
            value={templateTitle}
            onChange={(e) => setTemplateTitle(e.target.value)}
            placeholder="Ana başlık"
            maxLength={60}
          />
          <input
            type="text"
            value={templateSubtitle}
            onChange={(e) => setTemplateSubtitle(e.target.value)}
            placeholder="Alt başlık / etiket"
            maxLength={40}
          />
          <button
            type="button"
            className="reka-tpl-text-done"
            onClick={() => setEditingTemplateText(false)}
          >
            Tamam
          </button>
        </div>
      )}

      {/* Merkez 9:16 Canlı Önizleme Kartı */}
      <div className="reka-multi-stage-wrap">
        <div className="reka-multi-card">
          {mode === 'separate' && activeSlide && (
            <div className="reka-multi-sep-stage">
              {/* Üst hikâye ilerleme çizgileri */}
              <div className="reka-multi-sep-bars">
                {items.map((it, idx) => (
                  <span
                    key={it.id}
                    className={`reka-multi-sep-bar ${
                      idx === activeSlideIdx ? 'reka-multi-sep-bar--active' : ''
                    }`}
                  />
                ))}
              </div>
              {activeSlide.mediaType === 'video' ? (
                <video
                  key={activeSlide.id}
                  src={activeSlide.previewUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="reka-multi-sep-media"
                />
              ) : (
                <img
                  src={activeSlide.previewUrl}
                  alt={`Hikâye ${activeSlideIdx + 1}`}
                  className="reka-multi-sep-media"
                />
              )}
              <button
                type="button"
                className="reka-multi-sep-nav reka-multi-sep-nav--prev"
                aria-label="Önceki slayt"
                onClick={() =>
                  setActiveSlideIdx((i) => (i - 1 + items.length) % items.length)
                }
              />
              <button
                type="button"
                className="reka-multi-sep-nav reka-multi-sep-nav--next"
                aria-label="Sonraki slayt"
                onClick={() => setActiveSlideIdx((i) => (i + 1) % items.length)}
              />
            </div>
          )}

          {mode === 'collage' && (
            <div
              className="reka-collage-canvas"
              style={{
                backgroundColor: collageBorderColor,
                padding: collageGap > 0 ? 4 : 0,
              }}
            >
              <div className="reka-collage-inner">
                {activeLayout.cells.map((cell, idx) => {
                  const imgUrl = visualUrls[idx];
                  const isSwapSource = swapSourceIdx === idx;
                  const isOverlayInset = activeLayout.isOverlay && idx > 0;
                  return (
                    <button
                      key={`${layoutId}-${idx}`}
                      type="button"
                      className={`reka-collage-cell ${
                        isSwapSource ? 'reka-collage-cell--swap' : ''
                      } ${isOverlayInset ? 'reka-collage-cell--pip' : ''}`}
                      style={{
                        left: `${cell.x * 100}%`,
                        top: `${cell.y * 100}%`,
                        width: `${cell.w * 100}%`,
                        height: `${cell.h * 100}%`,
                        padding: !activeLayout.isOverlay && collageGap > 0 ? 3 : 0,
                      }}
                      onClick={() => handleCollageCellClick(idx)}
                      aria-label={`Kolaj karesi ${idx + 1}`}
                    >
                      <div
                        className="reka-collage-cell-frame"
                        style={{
                          borderRadius: isOverlayInset
                            ? 14
                            : collageGap > 0
                              ? 10
                              : 0,
                        }}
                      >
                        {imgUrl ? (
                          <img src={imgUrl} alt={`Kolaj ${idx + 1}`} draggable={false} />
                        ) : (
                          <span className="reka-collage-empty-slot">+</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
              {swapSourceIdx !== null && (
                <div className="reka-collage-swap-hint">
                  Yer değiştirmek için başka bir kareye dokun
                </div>
              )}
            </div>
          )}

          {mode === 'template' && renderTemplateLivePreview()}
        </div>
      </div>

      {/* Alt Seçenek Şeridi (Kolaj Yerleşimleri / Şablonlar / Ayrı Slaytlar) */}
      <div className="reka-multi-substrip">
        {mode === 'separate' && (
          <div className="reka-multi-thumbs-row">
            {items.map((it, idx) => (
              <div
                key={it.id}
                className={`reka-multi-mini-thumb ${
                  idx === activeSlideIdx ? 'reka-multi-mini-thumb--active' : ''
                }`}
              >
                <button
                  type="button"
                  className="reka-multi-mini-thumb-btn"
                  onClick={() => setActiveSlideIdx(idx)}
                >
                  <img
                    src={it.mediaType === 'video' ? it.posterUrl || it.previewUrl : it.previewUrl}
                    alt={`Slayt ${idx + 1}`}
                  />
                  <span className="reka-multi-mini-idx">{idx + 1}</span>
                </button>
                {items.length > 1 && (
                  <button
                    type="button"
                    className="reka-multi-mini-del"
                    onClick={() => handleRemoveItem(idx)}
                    aria-label="Kaldır"
                  >
                    <X size={10} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {mode === 'collage' && (
          <div className="reka-collage-controls-row">
            {availableLayouts.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`reka-subpill ${layoutId === l.id ? 'reka-subpill--active' : ''}`}
                onClick={() => {
                  setLayoutId(l.id);
                  setSwapSourceIdx(null);
                }}
              >
                {l.label}
              </button>
            ))}
            <span className="reka-subdivider" />
            <button
              type="button"
              className={`reka-subpill ${collageGap > 0 ? 'reka-subpill--active' : ''}`}
              onClick={() => setCollageGap((g) => (g === 0 ? 12 : 0))}
            >
              Çerçeve
            </button>
            {collageGap > 0 &&
              COLLAGE_BORDER_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`reka-theme-dot ${
                    collageBorderColor === c.color ? 'reka-theme-dot--active' : ''
                  }`}
                  style={{ background: c.color }}
                  onClick={() => setCollageBorderColor(c.color)}
                  aria-label={c.label}
                />
              ))}
          </div>
        )}

        {mode === 'template' && (
          <div className="reka-collage-controls-row">
            {STORY_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className={`reka-subpill ${templateId === tpl.id ? 'reka-subpill--active' : ''}`}
                onClick={() => handleSelectTemplate(tpl.id)}
              >
                <span>{tpl.badge}</span>
                <span>{tpl.label}</span>
              </button>
            ))}
            <span className="reka-subdivider" />
            {STORY_TEMPLATE_THEMES.map((th) => (
              <button
                key={th.id}
                type="button"
                className={`reka-theme-dot ${
                  templateThemeId === th.id ? 'reka-theme-dot--active' : ''
                }`}
                style={{ background: th.swatch }}
                onClick={() => setTemplateThemeId(th.id)}
                title={th.label}
                aria-label={th.label}
              />
            ))}
          </div>
        )}
      </div>

      {/* Instagram Tarzı Yuvarlak Mod Seçici (Ayrı Hikâyeler · Kolaj · Şablonlar) */}
      <div className="reka-multi-mode-row" role="tablist" aria-label="Hikâye modu">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'separate'}
          className={`reka-mode-circle ${mode === 'separate' ? 'reka-mode-circle--active' : ''}`}
          onClick={() => setMode('separate')}
          title="Ayrı hikâyeler"
          aria-label="Ayrı hikâyeler"
        >
          {/* Kesikli hikâye halkası ikonu */}
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <circle cx="12" cy="12" r="8.5" strokeDasharray="4.8 4.2" />
          </svg>
        </button>

        {canCollage && (
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'collage'}
            className={`reka-mode-circle ${mode === 'collage' ? 'reka-mode-circle--active' : ''}`}
            onClick={() => setMode('collage')}
            title="Kolaj / Yerleşim"
            aria-label="Hikâye kolajı"
          >
            {/* Instagram tarzı kolaj ikonu */}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <rect x="3" y="3" width="8" height="18" rx="2.5" />
              <rect x="13" y="3" width="8" height="8" rx="2.5" />
              <rect x="13" y="13" width="8" height="8" rx="2.5" />
            </svg>
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'template'}
          className={`reka-mode-circle ${mode === 'template' ? 'reka-mode-circle--active' : ''}`}
          onClick={() => setMode('template')}
          title="Hikâye şablonları"
          aria-label="Hikâye şablonları"
        >
          {/* Şablon / Çerçeve ikonu */}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round">
            <rect x="3.5" y="4" width="17" height="16" rx="3" />
            <line x1="10" y1="4" x2="10" y2="20" />
            <line x1="10" y1="12" x2="20.5" y2="12" />
          </svg>
        </button>
      </div>

      {/* Alt Instagram Tarzı "Düzenle" + "Paylaş" Çubuğu */}
      <div className="reka-multi-bottom-bar">
        <button
          type="button"
          className="reka-multi-btn reka-multi-btn--edit"
          disabled={rendering || publishing}
          onClick={() => void handleEditClick()}
        >
          {rendering ? (
            <Loader2 size={18} className="spin" />
          ) : (
            <ImageIcon size={18} />
          )}
          <span>Düzenle</span>
        </button>

        <button
          type="button"
          className="reka-multi-btn reka-multi-btn--next"
          disabled={rendering || publishing}
          onClick={() => void handlePublishClick()}
        >
          {publishing ? (
            <>
              <Loader2 size={18} className="spin" />
              <span>{publishStatus || 'Paylaşılıyor...'}</span>
            </>
          ) : (
            <>
              <span>
                {mode === 'separate' && items.length > 1
                  ? `${items.length} Hikâye Paylaş`
                  : 'Hikâyen'}
              </span>
              <ArrowRight size={18} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
