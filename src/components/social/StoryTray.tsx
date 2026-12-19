import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { useLiveSession } from '../../context/LiveSessionContext';
import {
  subscribeActiveLiveStreams,
  type LiveStreamMeta,
} from '../../services/liveStreamService';
import '../../styles/live-stream.css';
import type { StoryGroup } from '../../types/social';
import { resolveAvatarUrl } from '../../utils/socialUtils';
import { RekaAvatar } from './RekaAvatar';
import { CreatorTickBadge } from './CreatorTickBadge';

interface StoryTrayProps {
  groups: StoryGroup[];
  onOpenStoryGroup: (groupIndex: number) => void;
  onCreateStory: () => void;
}

export function StoryTray({
  groups,
  onOpenStoryGroup,
  onCreateStory,
}: StoryTrayProps) {
  const { profile } = useAuth();
  const { session: liveSession, expandLive } = useLiveSession();
  const navigate = useNavigate();
  const ownAvatarUrl = resolveAvatarUrl(profile);
  const [liveStreams, setLiveStreams] = useState<LiveStreamMeta[]>([]);
  const liveUnsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (liveUnsubRef.current) return;
    liveUnsubRef.current = subscribeActiveLiveStreams(setLiveStreams, profile?.id ?? null);
    return () => {
      liveUnsubRef.current?.();
      liveUnsubRef.current = null;
    };
  }, [profile?.id]);

  const ownGroupIndex = groups.findIndex((g) => g.isOwn);
  const ownGroup = ownGroupIndex >= 0 ? groups[ownGroupIndex] : null;
  const otherGroups = groups
    .map((g, idx) => ({ group: g, idx }))
    .filter((entry) => !entry.group.isOwn);

  return (
    <section className="story-tray" aria-label="Hikâyeler">
      {/* İlk öğe: Kullanıcının kendi hikâyesi + küçük artı rozeti */}
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <button
          type="button"
          className="story-bubble"
          onClick={() => {
            if (ownGroup && ownGroupIndex >= 0) {
              onOpenStoryGroup(ownGroupIndex);
            } else {
              onCreateStory();
            }
          }}
          aria-label={ownGroup ? 'Hikâyeni görüntüle' : 'Hikâye ekle'}
        >
          <span
            className={`story-ring ${
              ownGroup
                ? ownGroup.hasUnseen
                  ? 'story-ring--unseen'
                  : 'story-ring--seen'
                : 'story-ring--none'
            }`}
          >
            <span className="story-ring-inner">
              <RekaAvatar
                src={ownAvatarUrl}
                displayName={profile?.display_name}
                username={profile?.username}
                size={54}
              />
            </span>
          </span>
          <span className="story-bubble-label">Hikâyen</span>
        </button>

        <button
          type="button"
          className="story-add-badge"
          style={{ right: 4, bottom: 22, cursor: 'pointer' }}
          onClick={(e) => {
            e.stopPropagation();
            onCreateStory();
          }}
          aria-label="Yeni hikâye ekle"
          title="Yeni hikâye ekle"
        >
          <Plus size={13} strokeWidth={3} aria-hidden="true" />
        </button>
      </div>

      {/* Aktif Canlı Yayınlar */}
      {liveStreams.map((stream) => (
        <div key={stream.id} style={{ position: 'relative', flexShrink: 0 }}>
          <button
            type="button"
            className="story-bubble"
            onClick={() => {
              if (
                liveSession?.mode === 'host' &&
                profile?.id &&
                stream.hostId === profile.id
              ) {
                expandLive();
                return;
              }
              navigate(`/live/${stream.id}`, { state: { streamMeta: stream } });
            }}
            aria-label={`${stream.hostUsername} canlı yayınını izle`}
          >
            <span className="story-ring story-ring--live">
              <span className="story-ring-inner">
                <RekaAvatar
                  src={stream.hostAvatarUrl}
                  displayName={stream.hostDisplayName}
                  username={stream.hostUsername}
                  size={54}
                />
              </span>
            </span>
            <span className="story-bubble-label reka-inline-name-with-tick">
              <span>{stream.hostUsername}</span>
              <CreatorTickBadge username={stream.hostUsername} size={11} />
            </span>
          </button>
          <span className="story-live-pill-tag" aria-hidden="true">
            CANLI
          </span>
        </div>
      ))}

      {/* Diğer kullanıcıların aktif 24 saatlik hikâyeleri */}
      {otherGroups.map(({ group, idx }) => (
        <button
          key={group.author.id}
          type="button"
          className="story-bubble"
          onClick={() => onOpenStoryGroup(idx)}
          aria-label={`${group.author.username} hikâyesini aç`}
        >
          <span
            className={`story-ring ${
              group.hasUnseen ? 'story-ring--unseen' : 'story-ring--seen'
            }`}
          >
            <span className="story-ring-inner">
              <RekaAvatar
                src={group.author.resolvedAvatarUrl}
                displayName={group.author.display_name}
                username={group.author.username}
                size={54}
              />
            </span>
          </span>
          <span className="story-bubble-label reka-inline-name-with-tick">
            <span>{group.author.username}</span>
            <CreatorTickBadge
              username={group.author.username}
              accountType={group.author.account_type}
              size={11}
            />
          </span>
        </button>
      ))}
    </section>
  );
}
