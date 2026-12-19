import { Capacitor } from '@capacitor/core';
import {
  Check,
  Heart,
  ImagePlus,
  Loader2,
  Mic,
  Music,
  Pause,
  Pencil,
  Play,
  Reply,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  addComment,
  deleteComment,
  fetchComments,
  toggleCommentLike,
  updateComment,
} from '../../services/socialService';
import {
  extractMentionedUsernames,
  notifyMentionedUsersInDm,
  uploadPublicVoiceAudio,
} from '../../services/messagingService';
import type { CommentItem, PostItem } from '../../types/social';
import { formatRelativeTurkishTime } from '../../utils/socialUtils';
import { AlertBanner } from '../AlertBanner';
import { BottomSheet } from './BottomSheet';
import { MentionSuggestionsBar } from './MentionSuggestionsBar';
import { MentionText } from './MentionText';
import { RekaAvatar } from './RekaAvatar';
import { CreatorTickBadge } from './CreatorTickBadge';
import { CreatorTextStyleTrigger } from './CreatorTextStylePicker';
import { hasCreatorFeatures } from '../../services/creatorService';
import {
  buildInlineCreatorTextCss,
  encodeCreatorTextStyle,
  stripCreatorTextStyle,
  type CreatorInlineTextStyle,
} from '../../utils/creatorTextStyleCodec';
import { UniversalMusicPickerSheet } from './UniversalMusicPickerSheet';
import { searchGifsAdapter, type GifSearchItem } from '../../services/messagingAdapters';
import { BUILT_IN_STICKER_PACKS } from '../../services/stickerCatalog';
import { notifyAudioStarted, registerAudioPlayer } from '../../services/messagingRealtime';
import { pickSingleImageNative } from '../../utils/nativeMediaPicker';
import {
  decodeRichCommentBody,
  encodeRichCommentBody,
  toCommentMusicAttachment,
  uploadPublicCommentPhoto,
  type RichCommentAttachment,
} from '../../utils/richCommentCodec';
import type { NoteMusicTrack } from '../../types/messaging';
import { CompactVoicePlayer } from '../messaging/CompactVoicePlayer';
import {
  PromptedVoiceRecorder,
  type CapturedVoicePayload,
} from '../messaging/PromptedVoiceRecorder';

interface CommentsSheetProps {
  post: PostItem | null;
  onClose: () => void;
  onCommentCountChange: (postId: string, delta: number) => void;
}

export function CommentsSheet({
  post,
  onClose,
  onCommentCountChange,
}: CommentsSheetProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const creatorStylesEnabled = hasCreatorFeatures(profile);
  const [commentTextStyle, setCommentTextStyle] = useState<CreatorInlineTextStyle>({});

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [body, setBody] = useState('');
  const [bodyCaret, setBodyCaret] = useState<number | null>(null);
  const [replyingTo, setReplyingTo] = useState<CommentItem | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editCaret, setEditCaret] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Yorum zengin ekleri: Fotoğraf / GIF / Sticker / Şarkı
  const commentAudioId = useId();
  const [richAttachment, setRichAttachment] = useState<RichCommentAttachment | null>(null);
  const [richPanel, setRichPanel] = useState<null | 'gif' | 'sticker'>(null);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [gifItems, setGifItems] = useState<GifSearchItem[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [stickerPackId, setStickerPackId] = useState(BUILT_IN_STICKER_PACKS[0].id);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [voiceRecorderOpen, setVoiceRecorderOpen] = useState(false);
  const [playingCommentId, setPlayingCommentId] = useState<string | null>(null);
  const commentAudioRef = useRef<HTMLAudioElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return registerAudioPlayer(commentAudioId, () => {
      commentAudioRef.current?.pause();
      setPlayingCommentId(null);
    });
  }, [commentAudioId]);

  useEffect(() => {
    if (!post) {
      commentAudioRef.current?.pause();
      setPlayingCommentId(null);
      setRichAttachment(null);
      setRichPanel(null);
      setVoiceRecorderOpen(false);
    }
  }, [post]);

  useEffect(() => {
    if (richPanel !== 'gif') return;
    const t = window.setTimeout(() => {
      setGifLoading(true);
      void searchGifsAdapter(gifQuery)
        .then((res) => setGifItems(res.items))
        .finally(() => setGifLoading(false));
    }, 240);
    return () => clearTimeout(t);
  }, [richPanel, gifQuery]);

  const toggleCommentMusic = (cid: string, previewUrl: string) => {
    if (playingCommentId === cid) {
      commentAudioRef.current?.pause();
      setPlayingCommentId(null);
      return;
    }
    notifyAudioStarted(commentAudioId);
    if (!commentAudioRef.current) {
      commentAudioRef.current = new Audio();
      commentAudioRef.current.onended = () => setPlayingCommentId(null);
    }
    commentAudioRef.current.src = previewUrl;
    void commentAudioRef.current
      .play()
      .then(() => setPlayingCommentId(cid))
      .catch(() => setPlayingCommentId(null));
  };

  const handlePickCommentPhoto = async () => {
    if (!user) return;
    setError(null);
    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickSingleImageNative('photos');
        if (!picked) return;
        setPhotoUploading(true);
        const url = await uploadPublicCommentPhoto(user.id, picked.blob);
        setRichAttachment({ photoUrl: url });
        setRichPanel(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Fotoğraf eklenemedi.');
      } finally {
        setPhotoUploading(false);
      }
      return;
    }
    photoInputRef.current?.click();
  };

  const handleWebCommentPhoto = async (file: File | undefined) => {
    if (!file || !user) return;
    setError(null);
    setPhotoUploading(true);
    try {
      const url = await uploadPublicCommentPhoto(user.id, file);
      setRichAttachment({ photoUrl: url });
      setRichPanel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fotoğraf yüklenemedi.');
    } finally {
      setPhotoUploading(false);
    }
  };

  useEffect(() => {
    if (!post) return;
    let active = true;
    setLoading(true);
    setError(null);
    setReplyingTo(null);
    setEditingId(null);

    fetchComments(post.id, user?.id)
      .then((list) => {
        if (active) setComments(list);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Yorumlar yüklenemedi.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [post, user?.id]);

  // Üst düzey yorumlar ve yanıtlarını grupla
  const { topLevel, repliesByParent } = useMemo(() => {
    const top: CommentItem[] = [];
    const byParent = new Map<string, CommentItem[]>();
    const existingIds = new Set(comments.map((c) => c.id));

    for (const c of comments) {
      if (c.parent_comment_id && existingIds.has(c.parent_comment_id)) {
        const list = byParent.get(c.parent_comment_id) || [];
        list.push(c);
        byParent.set(c.parent_comment_id, list);
      } else {
        top.push(c);
      }
    }
    return { topLevel: top, repliesByParent: byParent };
  }, [comments]);

  const handleCompleteVoiceComment = async (payload: CapturedVoicePayload) => {
    if (!post || !user) return;
    setError(null);
    setSubmitting(true);
    try {
      const voiceUrl = await uploadPublicVoiceAudio(
        user.id,
        payload.blob,
        payload.ext,
        'comment-voice'
      );
      const voiceAtt: RichCommentAttachment = {
        voice: {
          url: voiceUrl,
          durationMs: payload.durationMs,
          waveform: payload.waveform,
          effectLabel: payload.effectLabel,
        },
      };
      const parentId = replyingTo ? replyingTo.parent_comment_id || replyingTo.id : null;
      const baseText =
        replyingTo && body.trim() && !body.trim().startsWith(`@${replyingTo.author.username}`)
          ? `@${replyingTo.author.username} ${body.trim()}`
          : body.trim();
      const styledText = encodeCreatorTextStyle(baseText, commentTextStyle);
      const finalBody = encodeRichCommentBody(styledText, voiceAtt);
      const created = await addComment(post.id, user.id, finalBody, parentId);
      setComments((prev) => [...prev, created]);
      setBody('');
      setRichAttachment(null);
      setRichPanel(null);
      setReplyingTo(null);
      setVoiceRecorderOpen(false);
      onCommentCountChange(post.id, 1);

      const commentMentions = extractMentionedUsernames(baseText);
      if (commentMentions.length > 0) {
        void notifyMentionedUsersInDm({
          senderId: user.id,
          usernames: commentMentions,
          sourceType: 'comment',
          contentId: post.id,
          previewText: baseText || '🎙️ Sesli yorum bıraktı',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sesli yorum gönderilemedi.');
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!post || !user || (!body.trim() && !richAttachment) || submitting) return;

    setError(null);
    setSubmitting(true);
    try {
      // Yanıta yanıt verildiyse ana ebeveynin altına bağla (2 seviyeli temiz görünüm)
      const parentId = replyingTo
        ? replyingTo.parent_comment_id || replyingTo.id
        : null;
      const baseText =
        replyingTo && body.trim() && !body.trim().startsWith(`@${replyingTo.author.username}`)
          ? `@${replyingTo.author.username} ${body.trim()}`
          : body.trim();
      const styledText = encodeCreatorTextStyle(baseText, commentTextStyle);
      const finalBody = encodeRichCommentBody(styledText, richAttachment);

      const created = await addComment(post.id, user.id, finalBody, parentId);
      setComments((prev) => [...prev, created]);
      setBody('');
      setRichAttachment(null);
      setRichPanel(null);
      setReplyingTo(null);
      onCommentCountChange(post.id, 1);

      const commentMentions = extractMentionedUsernames(baseText);
      if (commentMentions.length > 0) {
        void notifyMentionedUsersInDm({
          senderId: user.id,
          usernames: commentMentions,
          sourceType: 'comment',
          contentId: post.id,
          previewText: baseText || 'Yorumda bahsetti',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yorum eklenemedi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    if (!editDraft.trim() || savingEdit) return;
    setSavingEdit(true);
    setError(null);
    try {
      const target = comments.find((c) => c.id === commentId);
      const existingAtt = target ? decodeRichCommentBody(target.body).attachment : null;
      const finalBody = encodeRichCommentBody(editDraft, existingAtt);
      if (!finalBody) {
        setSavingEdit(false);
        return;
      }
      await updateComment(commentId, finalBody);
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? {
                ...c,
                body: finalBody,
                isEdited: true,
                updated_at: new Date().toISOString(),
              }
            : c
        )
      );
      setEditingId(null);
      setEditDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yorum güncellenemedi.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (!post) return;
    setError(null);
    try {
      const replyCount = (repliesByParent.get(commentId) || []).length;
      await deleteComment(commentId);
      setComments((prev) =>
        prev.filter((c) => c.id !== commentId && c.parent_comment_id !== commentId)
      );
      onCommentCountChange(post.id, -(1 + replyCount));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yorum silinemedi.');
    }
  };

  const handleToggleLike = async (comment: CommentItem) => {
    if (!user) return;
    const nextLiked = !comment.likedByMe;
    setComments((prev) =>
      prev.map((c) =>
        c.id === comment.id
          ? {
              ...c,
              likedByMe: nextLiked,
              likesCount: Math.max(0, c.likesCount + (nextLiked ? 1 : -1)),
            }
          : c
      )
    );
    try {
      await toggleCommentLike(user.id, comment.id, comment.likedByMe);
    } catch {
      setComments((prev) =>
        prev.map((c) => (c.id === comment.id ? comment : c))
      );
    }
  };

  const renderCommentRow = (c: CommentItem, isReply = false) => {
    const isAuthor = user?.id === c.author_id;
    const canDelete = isAuthor || user?.id === post?.author_id;
    const isEditing = editingId === c.id;

    return (
      <div key={c.id} className="comment-row" style={isReply ? { borderBottom: 'none', padding: '6px 0' } : undefined}>
        <button
          type="button"
          style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}
          onClick={() => {
            onClose();
            navigate(`/u/${c.author.username}`);
          }}
        >
          <RekaAvatar
            src={c.author.resolvedAvatarUrl}
            displayName={c.author.display_name}
            username={c.author.username}
            size={isReply ? 28 : 34}
          />
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <strong className="reka-inline-name-with-tick" style={{ fontSize: '0.85rem' }}>
              @{c.author.username}
              <CreatorTickBadge
                username={c.author.username}
                accountType={c.author.account_type}
                size={13}
              />
            </strong>
            <span style={{ fontSize: '0.73rem', color: 'var(--mecnun-smoke-blue-gray)' }}>
              {formatRelativeTurkishTime(c.created_at)}
              {c.isEdited ? ' · düzenlendi' : ''}
            </span>
          </div>

          {isEditing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
              <MentionSuggestionsBar
                value={editDraft}
                caretPos={editCaret}
                onSelect={(nextVal, nextPos) => {
                  setEditDraft(nextVal);
                  setEditCaret(nextPos);
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="text"
                  className="field-input"
                  style={{ minHeight: 38, padding: '6px 10px', fontSize: '0.9rem' }}
                  value={editDraft}
                  onChange={(e) => {
                    setEditDraft(e.target.value);
                    setEditCaret(e.target.selectionStart);
                  }}
                  onSelect={(e) => setEditCaret(e.currentTarget.selectionStart)}
                  disabled={savingEdit}
                />
                <button
                  type="button"
                  className="slot-mini-btn"
                  onClick={() => void handleSaveEdit(c.id)}
                  disabled={!editDraft.trim() || savingEdit}
                  aria-label="Kaydet"
                >
                  <Check size={15} />
                </button>
                <button
                  type="button"
                  className="slot-mini-btn"
                  onClick={() => {
                    setEditingId(null);
                    setEditDraft('');
                  }}
                  aria-label="Vazgeç"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          ) : (() => {
            const decoded = decodeRichCommentBody(c.body);
            const att = decoded.attachment;
            return (
              <div className="reka-comment-rich-body">
                {decoded.text && (
                  <p
                    style={{
                      margin: '3px 0 0',
                      fontSize: '0.9rem',
                      lineHeight: 1.45,
                      wordBreak: 'break-word',
                    }}
                  >
                    <MentionText text={decoded.text} onBeforeNavigate={onClose} />
                  </p>
                )}
                {att?.photoUrl && (
                  <img
                    src={att.photoUrl}
                    alt="Yorum fotoğrafı"
                    className="reka-comment-photo"
                    loading="lazy"
                  />
                )}
                {att?.gifUrl && (
                  <img
                    src={att.gifUrl}
                    alt="Yorum GIF"
                    className="reka-comment-gif"
                    loading="lazy"
                  />
                )}
                {att?.sticker && (
                  <div
                    className="reka-comment-sticker"
                    style={{ background: att.sticker.bg || '#D9F1F7' }}
                  >
                    <span>{att.sticker.emoji}</span>
                    <strong>{att.sticker.label}</strong>
                  </div>
                )}
                {att?.music && (
                  <div className="reka-comment-music-card">
                    {att.music.coverUrl ? (
                      <img src={att.music.coverUrl} alt={att.music.title} />
                    ) : (
                      <Music size={15} />
                    )}
                    <div className="reka-comment-music-meta">
                      <strong>{att.music.title}</strong>
                      <span>{att.music.artist}</span>
                    </div>
                    {att.music.previewUrl && (
                      <button
                        type="button"
                        className="reka-voice-play-btn"
                        style={{ width: 32, height: 32 }}
                        onClick={() => toggleCommentMusic(c.id, att.music!.previewUrl!)}
                        aria-label="Şarkıyı çal"
                      >
                        {playingCommentId === c.id ? <Pause size={13} /> : <Play size={13} />}
                      </button>
                    )}
                  </div>
                )}
                {att?.voice?.url && (
                  <CompactVoicePlayer
                    src={att.voice.url}
                    durationMs={att.voice.durationMs}
                    waveform={att.voice.waveform}
                    effectLabel={att.voice.effectLabel}
                    variant="comment"
                  />
                )}
              </div>
            );
          })()}

          <div className="comment-meta-actions">
            {c.likesCount > 0 && <span>{c.likesCount} beğeni</span>}

            {!post?.comments_disabled && (
              <button
                type="button"
                className="comment-mini-link"
                onClick={() => setReplyingTo(c)}
              >
                <Reply size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                Yanıtla
              </button>
            )}

            {isAuthor && !isEditing && (
              <button
                type="button"
                className="comment-mini-link"
                onClick={() => {
                  setEditingId(c.id);
                  setEditDraft(stripCreatorTextStyle(decodeRichCommentBody(c.body).text));
                }}
              >
                <Pencil size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                Düzenle
              </button>
            )}

            {canDelete && !isEditing && (
              <button
                type="button"
                className="comment-mini-link"
                style={{ color: 'var(--status-error)' }}
                onClick={() => void handleDelete(c.id)}
              >
                <Trash2 size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                Sil
              </button>
            )}
          </div>
        </div>

        {/* Yorumu beğenme kalbi */}
        <button
          type="button"
          className="icon-action-btn"
          style={{ width: 34, height: 34, flexShrink: 0 }}
          onClick={() => void handleToggleLike(c)}
          aria-label={c.likedByMe ? 'Yorum beğenisini kaldır' : 'Yorumu beğen'}
          aria-pressed={c.likedByMe}
        >
          <Heart
            size={16}
            fill={c.likedByMe ? '#5F6D78' : 'none'}
            color="#5F6D78"
            aria-hidden="true"
          />
        </button>
      </div>
    );
  };

  return (
    <BottomSheet
      open={Boolean(post)}
      onClose={onClose}
      title={`Yorumlar (${comments.length})`}
    >
      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 28 }}>
          <Loader2 size={24} className="spin" color="#5F6D78" />
        </div>
      ) : topLevel.length === 0 ? (
        <p className="auth-subtitle" style={{ textAlign: 'center', padding: '18px 0' }}>
          {post?.comments_disabled
            ? 'Bu gönderide yorumlar kapalı.'
            : 'Henüz yorum yapılmamış. İlk yorumu sen bırak!'}
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {topLevel.map((parent) => {
            const replies = repliesByParent.get(parent.id) || [];
            return (
              <div key={parent.id}>
                {renderCommentRow(parent, false)}
                {replies.length > 0 && (
                  <div className="comment-replies-list">
                    {replies.map((reply) => renderCommentRow(reply, true))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {post?.comments_disabled ? (
        <AlertBanner variant="info">
          Gönderi sahibi bu gönderide yorumları kapattı.
        </AlertBanner>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {replyingTo && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 10px',
                borderRadius: 10,
                backgroundColor: 'var(--mecnun-light-glacier)',
                fontSize: '0.78rem',
                fontWeight: 600,
              }}
            >
              <span>@{replyingTo.author.username} yorumuna yanıt veriyorsun</span>
              <button
                type="button"
                className="comment-mini-link"
                onClick={() => setReplyingTo(null)}
                aria-label="Yanıtı iptal et"
              >
                <X size={15} />
              </button>
            </div>
          )}

          <MentionSuggestionsBar
            value={body}
            caretPos={bodyCaret}
            onSelect={(nextVal, nextPos) => {
              setBody(nextVal);
              setBodyCaret(nextPos);
            }}
          />

          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void handleWebCommentPhoto(e.target.files?.[0]);
              e.currentTarget.value = '';
            }}
          />

          {/* Yorum için seçilen zengin ek ön izlemesi */}
          {richAttachment && (
            <div className="reka-comment-attach-preview">
              {richAttachment.photoUrl && (
                <img src={richAttachment.photoUrl} alt="Eklenen fotoğraf" />
              )}
              {richAttachment.gifUrl && (
                <img src={richAttachment.gifUrl} alt="Eklenen GIF" />
              )}
              {richAttachment.sticker && (
                <span>
                  {richAttachment.sticker.emoji} {richAttachment.sticker.label}
                </span>
              )}
              {richAttachment.music && (
                <span>
                  🎵 {richAttachment.music.title} · {richAttachment.music.artist}
                </span>
              )}
              <button
                type="button"
                className="reka-clear-input-btn"
                onClick={() => setRichAttachment(null)}
                aria-label="Eki kaldır"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Yorum zengin araç çubuğu: Tek hizada küçük yuvarlak simge butonları */}
          <div className="reka-comment-tools-row">
            <button
              type="button"
              className={`reka-comment-circle-btn ${
                richAttachment?.photoUrl ? 'reka-comment-circle-btn--active' : ''
              }`}
              disabled={photoUploading}
              onClick={() => void handlePickCommentPhoto()}
              aria-label="Fotoğraf ekle"
              title="Fotoğraf"
            >
              {photoUploading ? <Loader2 size={16} className="spin" /> : <ImagePlus size={17} />}
            </button>
            <button
              type="button"
              className={`reka-comment-circle-btn ${
                richPanel === 'gif' || richAttachment?.gifUrl ? 'reka-comment-circle-btn--active' : ''
              }`}
              onClick={() => setRichPanel((p) => (p === 'gif' ? null : 'gif'))}
              aria-label="GIF ekle"
              title="GIF"
            >
              <span className="reka-comment-gif-glyph">GIF</span>
            </button>
            <button
              type="button"
              className={`reka-comment-circle-btn ${
                richPanel === 'sticker' || richAttachment?.sticker
                  ? 'reka-comment-circle-btn--active'
                  : ''
              }`}
              onClick={() => setRichPanel((p) => (p === 'sticker' ? null : 'sticker'))}
              aria-label="Sticker ekle"
              title="Sticker"
            >
              <Sparkles size={17} />
            </button>
            <button
              type="button"
              className={`reka-comment-circle-btn ${
                richAttachment?.music ? 'reka-comment-circle-btn--active' : ''
              }`}
              onClick={() => {
                setRichPanel(null);
                setVoiceRecorderOpen(false);
                setMusicPickerOpen(true);
              }}
              aria-label="Şarkı ekle"
              title="Şarkı"
            >
              <Music size={17} />
            </button>
            <button
              type="button"
              className={`reka-comment-circle-btn ${
                voiceRecorderOpen ? 'reka-comment-circle-btn--active' : ''
              }`}
              onClick={() => {
                setRichPanel(null);
                setVoiceRecorderOpen((v) => !v);
              }}
              aria-label="Sesli yorum kaydet"
              title="Sesli Yorum"
            >
              <Mic size={17} />
            </button>
            <CreatorTextStyleTrigger
              compact
              enabled={creatorStylesEnabled}
              styleValue={commentTextStyle}
              onChange={setCommentTextStyle}
              sampleText={body}
              title="Yorum Yazı Stili, Renk & Efekt"
            />
          </div>

          {richPanel === 'gif' && (
            <div className="reka-comment-subpanel">
              <input
                type="search"
                className="reka-chat-input"
                placeholder="Yorum için GIF ara..."
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                style={{ width: '100%', marginBottom: 6 }}
              />
              {gifLoading ? (
                <div className="reka-empty-muted">GIF’ler yükleniyor...</div>
              ) : (
                <div className="reka-gif-grid">
                  {gifItems.slice(0, 12).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      className="reka-gif-tile"
                      onClick={() => {
                        setRichAttachment({ gifUrl: g.previewUrl });
                        setRichPanel(null);
                      }}
                    >
                      <img src={g.previewUrl} alt={g.title} loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {richPanel === 'sticker' && (
            <div className="reka-comment-subpanel">
              <div className="reka-folder-strip">
                {BUILT_IN_STICKER_PACKS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`reka-folder-pill ${
                      stickerPackId === p.id ? 'reka-folder-pill--active' : ''
                    }`}
                    onClick={() => setStickerPackId(p.id)}
                  >
                    <span>{p.icon}</span>
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
              <div className="reka-sticker-grid">
                {(
                  BUILT_IN_STICKER_PACKS.find((p) => p.id === stickerPackId) ||
                  BUILT_IN_STICKER_PACKS[0]
                ).stickers.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className="reka-offline-sticker-btn"
                    style={{ background: st.bg }}
                    onClick={() => {
                      setRichAttachment({
                        sticker: { emoji: st.emoji, label: st.label, bg: st.bg },
                      });
                      setRichPanel(null);
                    }}
                  >
                    <span className="reka-offline-sticker-emoji">{st.emoji}</span>
                    <span className="reka-offline-sticker-label">{st.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {voiceRecorderOpen ? (
            <PromptedVoiceRecorder
              maxDurationSec={60}
              sendLabel="Gönder"
              variant="comment"
              onCancel={() => setVoiceRecorderOpen(false)}
              onComplete={handleCompleteVoiceComment}
            />
          ) : (
            <form className="comment-composer" onSubmit={handleSubmit}>
              <input
                type="text"
                className="field-input"
                style={{
                  minHeight: 44,
                  padding: '10px 14px',
                  ...buildInlineCreatorTextCss(commentTextStyle),
                }}
                placeholder={
                  replyingTo
                    ? `@${replyingTo.author.username} için yanıt yaz...`
                    : 'Yorum ekle... (@kullaniciadi ile bahset)'
                }
                maxLength={1000}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  setBodyCaret(e.target.selectionStart);
                }}
                onSelect={(e) => setBodyCaret(e.currentTarget.selectionStart)}
                disabled={submitting}
              />
              <button
                type="submit"
                className="icon-action-btn"
                style={{
                  backgroundColor: 'var(--mecnun-steel-blue-gray)',
                  color: 'var(--mecnun-ice-white)',
                  flexShrink: 0,
                }}
                disabled={(!body.trim() && !richAttachment) || submitting}
                aria-label="Yorumu gönder"
              >
                <Send size={18} />
              </button>
            </form>
          )}

          <UniversalMusicPickerSheet
            open={musicPickerOpen}
            onClose={() => setMusicPickerOpen(false)}
            onSelectTrack={(track: NoteMusicTrack) => {
              setRichAttachment({ music: toCommentMusicAttachment(track) });
            }}
          />
        </div>
      )}
    </BottomSheet>
  );
}
