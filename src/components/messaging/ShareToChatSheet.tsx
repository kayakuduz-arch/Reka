import { Check, Plus, Search, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  createOrGetDirectConversation,
  fetchInboxConversations,
  getCachedInbox,
  sendChatMessage,
} from '../../services/messagingService';
import { searchProfiles } from '../../services/socialService';
import type { ConversationSummary, SharedContentType } from '../../types/messaging';
import type { ProfileSummary } from '../../types/social';
import { resolveAvatarUrl } from '../../utils/socialUtils';
import { RekaAvatar } from '../social/RekaAvatar';

export interface StorySharePostPayload {
  postId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl?: string | null;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  coverUrl?: string | null;
  isReks?: boolean;
  caption: string;
  musicLabel: string;
}

interface ShareToChatSheetProps {
  open: boolean;
  contentType: SharedContentType;
  contentId: string;
  titlePreview: string;
  storySharePost?: StorySharePostPayload;
  onClose: () => void;
  onShared?: (count: number) => void;
}

type ShareTarget =
  | { key: string; kind: 'conversation'; conversationId: string; label: string }
  | { key: string; kind: 'user'; userId: string; label: string };

export function ShareToChatSheet({
  open,
  contentType,
  contentId,
  titlePreview,
  storySharePost,
  onClose,
  onShared,
}: ShareToChatSheetProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [conversations, setConversations] = useState<ConversationSummary[]>(() =>
    user?.id ? getCachedInbox(user.id) || [] : []
  );
  const [searchUsers, setSearchUsers] = useState<ProfileSummary[]>([]);
  const [selectedTargets, setSelectedTargets] = useState<ShareTarget[]>([]);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user?.id) return;
    setSelectedTargets([]);
    setNote('');
    setQuery('');
    setError(null);
    const cached = getCachedInbox(user.id);
    if (cached) setConversations(cached.slice(0, 24));
    void fetchInboxConversations(user.id)
      .then((list) => setConversations(list.slice(0, 24)))
      .catch(() => {});
  }, [open, user?.id]);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setSearchUsers([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchProfiles(query.trim(), user?.id || '')
        .then((res) => setSearchUsers(res.filter((u) => u.id !== user?.id)))
        .catch(() => setSearchUsers([]));
    }, 220);
    return () => clearTimeout(t);
  }, [open, query, user?.id]);

  if (!open || !user || !profile) return null;

  const toggleTarget = (target: ShareTarget) => {
    setSelectedTargets((prev) =>
      prev.some((x) => x.key === target.key)
        ? prev.filter((x) => x.key !== target.key)
        : [...prev, target]
    );
  };

  const handleSendSelected = async () => {
    if (selectedTargets.length === 0 || sending) return;
    setSending(true);
    setError(null);
    let sentCount = 0;
    try {
      for (const target of selectedTargets) {
        const convId =
          target.kind === 'conversation'
            ? target.conversationId
            : await createOrGetDirectConversation(target.userId);
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'reka_content',
          body: note.trim() || titlePreview,
          sharedContentType: contentType,
          sharedContentId: contentId,
          metadata: { preview_title: titlePreview },
        });
        sentCount += 1;
      }
      onShared?.(sentCount);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gönderi paylaşılamadı.');
    } finally {
      setSending(false);
    }
  };

  const handleAddToStory = () => {
    if (!storySharePost) return;
    onClose();
    navigate('/create/story', {
      state: { sharedPost: storySharePost },
    });
  };

  const q = query.trim().toLowerCase();
  const filteredConvs = conversations.filter((c) => {
    if (!q) return true;
    const name =
      c.kind === 'group'
        ? c.title
        : c.otherMember?.nickname || c.otherMember?.profile.display_name || '';
    const uname = c.otherMember?.profile.username || '';
    return name.toLowerCase().includes(q) || uname.toLowerCase().includes(q);
  });

  // Arama sonucunda gelen ve son konuşmalarda zaten olmayan kullanıcıları ekle
  const existingDirectUserIds = new Set(
    conversations
      .filter((c) => c.kind === 'direct' && c.otherMember)
      .map((c) => c.otherMember!.user_id)
  );
  const extraUsers = searchUsers.filter((u) => !existingDirectUserIds.has(u.id));

  return (
    <div
      className="reka-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Reka içinde paylaş"
      onClick={onClose}
    >
      <div className="reka-share-ig-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="reka-sheet-handle" />

        {/* Üst arama çubuğu + Grup oluştur ikonu (Referans Görsel 1 & 2) */}
        <div className="reka-share-ig-top">
          <div className="reka-tray-search-box">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              placeholder="Ara"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="reka-clear-input-btn"
                onClick={() => setQuery('')}
                aria-label="Aramayı temizle"
              >
                <X size={15} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="reka-share-ig-group-btn"
            onClick={() => {
              onClose();
              navigate('/messages');
            }}
            aria-label="Mesajlara git"
            title="Sohbetler ve gruplar"
          >
            <Users size={19} />
          </button>
        </div>

        {error && <div className="reka-inline-banner reka-inline-banner--error">{error}</div>}

        {/* 3 Sütunlu Yuvarlak Profil Izgarası (1. sırada Hikâyene Ekle, devamı en son konuşmalar) */}
        <div className="reka-share-ig-grid">
          {storySharePost && !q && (
            <button
              type="button"
              className="reka-share-ig-tile"
              onClick={handleAddToStory}
            >
              <div className="reka-share-ig-avatar-wrap reka-share-ig-story-ring">
                <RekaAvatar
                  src={resolveAvatarUrl(profile)}
                  displayName={profile.display_name}
                  username={profile.username}
                  size={64}
                />
                <span className="reka-share-ig-story-plus" aria-hidden="true">
                  <Plus size={14} strokeWidth={3} />
                </span>
              </div>
              <span className="reka-share-ig-name">Hikâyene ekle</span>
            </button>
          )}

          {filteredConvs.map((c) => {
            const key = `conv:${c.id}`;
            const selected = selectedTargets.some((x) => x.key === key);
            const displayTitle =
              c.kind === 'group'
                ? c.title || 'Grup Sohbeti'
                : c.otherMember?.nickname || c.otherMember?.profile.display_name || 'Sohbet';
            const isOnline =
              c.kind === 'direct' && Boolean(c.otherMember?.presence?.isOnlineNow);

            return (
              <button
                key={key}
                type="button"
                className={`reka-share-ig-tile ${
                  selected ? 'reka-share-ig-tile--selected' : ''
                }`}
                onClick={() =>
                  toggleTarget({
                    key,
                    kind: 'conversation',
                    conversationId: c.id,
                    label: displayTitle,
                  })
                }
              >
                <div className="reka-share-ig-avatar-wrap">
                  <RekaAvatar
                    src={c.otherMember?.profile.resolvedAvatarUrl}
                    displayName={displayTitle}
                    username={c.otherMember?.profile.username || 'grup'}
                    size={64}
                  />
                  {selected ? (
                    <span className="reka-share-ig-check" aria-label="Seçildi">
                      <Check size={14} strokeWidth={3} />
                    </span>
                  ) : isOnline ? (
                    <span className="reka-share-ig-online" aria-label="Aktif" />
                  ) : null}
                </div>
                <span className="reka-share-ig-name">{displayTitle}</span>
              </button>
            );
          })}

          {extraUsers.map((u) => {
            const key = `user:${u.id}`;
            const selected = selectedTargets.some((x) => x.key === key);
            return (
              <button
                key={key}
                type="button"
                className={`reka-share-ig-tile ${
                  selected ? 'reka-share-ig-tile--selected' : ''
                }`}
                onClick={() =>
                  toggleTarget({
                    key,
                    kind: 'user',
                    userId: u.id,
                    label: u.display_name,
                  })
                }
              >
                <div className="reka-share-ig-avatar-wrap">
                  <RekaAvatar
                    src={u.resolvedAvatarUrl}
                    displayName={u.display_name}
                    username={u.username}
                    size={64}
                  />
                  {selected && (
                    <span className="reka-share-ig-check" aria-label="Seçildi">
                      <Check size={14} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <span className="reka-share-ig-name">{u.display_name}</span>
              </button>
            );
          })}
        </div>

        {filteredConvs.length === 0 && extraUsers.length === 0 && !storySharePost && (
          <div className="reka-empty-muted">Paylaşmak için yukarıdan kişi ara.</div>
        )}

        {/* Alt Mesaj Yaz + Gönder Çubuğu (Kişi seçildiğinde aktif — harici uygulamalar yok!) */}
        {selectedTargets.length > 0 && (
          <div className="reka-share-ig-footer">
            <input
              type="text"
              className="reka-share-ig-msg-input"
              placeholder="Mesaj yaz..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={sending}
            />
            <button
              type="button"
              className="reka-share-ig-send-btn"
              disabled={sending}
              onClick={() => void handleSendSelected()}
            >
              {sending
                ? 'Gönderiliyor...'
                : selectedTargets.length > 1
                  ? `Gönder (${selectedTargets.length})`
                  : 'Gönder'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
