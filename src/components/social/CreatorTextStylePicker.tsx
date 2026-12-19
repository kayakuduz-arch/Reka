import { Palette, RotateCcw, Search, Sparkles, Type, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ALL_STORY_COLORS_WITH_CREATOR,
  ALL_STORY_EFFECTS_WITH_CREATOR,
  ALL_STORY_FONTS_WITH_CREATOR,
} from '../../utils/mediaFilters';
import {
  buildEffectCss,
  buildInlineCreatorTextCss,
  hasActiveCreatorTextStyle,
  type CreatorInlineTextStyle,
} from '../../utils/creatorTextStyleCodec';

interface CreatorTextStyleTriggerProps {
  enabled: boolean;
  styleValue: CreatorInlineTextStyle;
  onChange: (next: CreatorInlineTextStyle) => void;
  sampleText?: string;
  compact?: boolean;
  title?: string;
}

const FONT_CATEGORIES = [
  'Tümü',
  'Standart',
  'Sinema & Afiş',
  'Lüks & Editoryal',
  'El Yazısı & İmza',
  'Siber & Fütüristik',
  'Retro & Piksel',
  'Sokak & Çizgi',
  'Minimal & Modern',
  'Sanat & Gotik',
] as const;

export function CreatorTextStyleTrigger({
  enabled,
  styleValue,
  onChange,
  sampleText,
  compact = false,
  title = 'Yazı Stili, Renk & Efekt',
}: CreatorTextStyleTriggerProps) {
  const [open, setOpen] = useState(false);

  if (!enabled) return null;

  const active = hasActiveCreatorTextStyle(styleValue);

  return (
    <>
      <button
        type="button"
        className={`reka-cr-style-trigger ${compact ? 'reka-cr-style-trigger--compact' : ''} ${
          active ? 'reka-cr-style-trigger--active' : ''
        }`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={title}
        title={title}
      >
        <Type size={compact ? 14 : 15} aria-hidden="true" />
        {!compact && <span>Stil</span>}
        {active && <span className="reka-cr-style-trigger-dot" aria-hidden="true" />}
      </button>

      {open && (
        <CreatorTextStyleModal
          styleValue={styleValue}
          onChange={onChange}
          sampleText={sampleText}
          title={title}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

interface CreatorTextStyleModalProps {
  styleValue: CreatorInlineTextStyle;
  onChange: (next: CreatorInlineTextStyle) => void;
  sampleText?: string;
  title?: string;
  onClose: () => void;
}

export function CreatorTextStyleModal({
  styleValue,
  onChange,
  sampleText,
  title = 'İçerik Üreticisi Yazı Stüdyosu',
  onClose,
}: CreatorTextStyleModalProps) {
  const [tab, setTab] = useState<'font' | 'color' | 'effect'>('font');
  const [category, setCategory] = useState<string>('Tümü');
  const [query, setQuery] = useState('');

  const filteredFonts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_STORY_FONTS_WITH_CREATOR.filter((f) => {
      if (category !== 'Tümü') {
        const cat = f.category || 'Standart';
        if (cat !== category) return false;
      }
      if (q && !f.label.toLowerCase().includes(q) && !(f.category || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [category, query]);

  const previewCss = useMemo(() => buildInlineCreatorTextCss(styleValue), [styleValue]);
  const previewText = (sampleText || '').trim() || 'Reka İçerik Üreticisi Yazı Stili';
  const active = hasActiveCreatorTextStyle(styleValue);

  return (
    <div
      className="reka-cr-style-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div className="reka-cr-style-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="reka-cr-style-head">
          <div className="reka-cr-style-title-wrap">
            <Sparkles size={16} aria-hidden="true" />
            <strong>{title}</strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {active && (
              <button
                type="button"
                className="reka-cr-style-reset-btn"
                onClick={() => onChange({})}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Sıfırla</span>
              </button>
            )}
            <button
              type="button"
              className="reka-cr-style-close-btn"
              onClick={onClose}
              aria-label="Kapat"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Canlı Önizleme */}
        <div className="reka-cr-style-preview">
          <span className="reka-cr-style-preview-text" style={previewCss}>
            {previewText.slice(0, 120)}
          </span>
        </div>

        {/* 3 Sekme: Yazı Tipi / Renk / Efekt */}
        <div className="reka-cr-style-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'font'}
            className={`reka-cr-style-tab ${tab === 'font' ? 'reka-cr-style-tab--active' : ''}`}
            onClick={() => setTab('font')}
          >
            <Type size={14} aria-hidden="true" />
            <span>Yazı ({ALL_STORY_FONTS_WITH_CREATOR.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'color'}
            className={`reka-cr-style-tab ${tab === 'color' ? 'reka-cr-style-tab--active' : ''}`}
            onClick={() => setTab('color')}
          >
            <Palette size={14} aria-hidden="true" />
            <span>Renk ({ALL_STORY_COLORS_WITH_CREATOR.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'effect'}
            className={`reka-cr-style-tab ${tab === 'effect' ? 'reka-cr-style-tab--active' : ''}`}
            onClick={() => setTab('effect')}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Efekt ({ALL_STORY_EFFECTS_WITH_CREATOR.length})</span>
          </button>
        </div>

        {tab === 'font' && (
          <div className="reka-cr-style-body">
            <div className="reka-cr-style-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                placeholder="Yazı tipi ara (örn: Neon, İmza, Gotik, Piksel)..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} aria-label="Temizle">
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="reka-cr-style-cats">
              {FONT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`reka-cr-style-cat ${
                    category === cat ? 'reka-cr-style-cat--active' : ''
                  }`}
                  onClick={() => setCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="reka-cr-style-font-grid">
              {filteredFonts.map((f) => {
                const selected = (styleValue.fontId || 'classic') === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`reka-cr-style-font-card ${
                      selected ? 'reka-cr-style-font-card--active' : ''
                    }`}
                    onClick={() =>
                      onChange({
                        ...styleValue,
                        fontId: f.id === 'classic' ? undefined : f.id,
                      })
                    }
                  >
                    <span
                      className="reka-cr-style-font-sample"
                      style={{
                        fontFamily: f.fontFamily,
                        fontWeight: f.fontWeight,
                        fontStyle: f.fontStyle || 'normal',
                        letterSpacing: f.letterSpacing,
                        textTransform: f.textTransform,
                        textShadow: f.defaultTextShadow,
                      }}
                    >
                      {f.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'color' && (
          <div className="reka-cr-style-body">
            <div className="reka-cr-style-color-grid">
              <button
                type="button"
                className={`reka-cr-style-color-auto ${
                  !styleValue.color ? 'reka-cr-style-color-swatch--active' : ''
                }`}
                onClick={() => onChange({ ...styleValue, color: undefined })}
                title="Varsayılan renk"
              >
                Oto
              </button>
              {ALL_STORY_COLORS_WITH_CREATOR.map((c) => {
                const selected = styleValue.color?.toLowerCase() === c.value.toLowerCase();
                return (
                  <button
                    key={`${c.label}-${c.value}`}
                    type="button"
                    className={`reka-cr-style-color-swatch ${
                      selected ? 'reka-cr-style-color-swatch--active' : ''
                    }`}
                    style={{ background: c.value }}
                    onClick={() => onChange({ ...styleValue, color: c.value })}
                    title={c.label}
                    aria-label={c.label}
                  />
                );
              })}
            </div>
          </div>
        )}

        {tab === 'effect' && (
          <div className="reka-cr-style-body">
            <div className="reka-cr-style-effect-grid">
              {ALL_STORY_EFFECTS_WITH_CREATOR.map((ef) => {
                const selected = (styleValue.effectId || 'none') === ef.id;
                const efCss = buildEffectCss(ef.id, styleValue.color);
                return (
                  <button
                    key={ef.id}
                    type="button"
                    className={`reka-cr-style-effect-card ${
                      selected ? 'reka-cr-style-effect-card--active' : ''
                    }`}
                    onClick={() =>
                      onChange({
                        ...styleValue,
                        effectId: ef.id === 'none' ? undefined : ef.id,
                      })
                    }
                  >
                    <span
                      style={{
                        color: styleValue.color || undefined,
                        textShadow: efCss.textShadow,
                        WebkitTextStroke: efCss.WebkitTextStroke,
                      }}
                    >
                      {ef.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="reka-cr-style-footer">
          <button type="button" className="reka-cr-style-apply-btn" onClick={onClose}>
            Uygula
          </button>
        </div>
      </div>
    </div>
  );
}
