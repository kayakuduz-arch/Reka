import { Fragment, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HASHTAG_CHAR_CLASS,
  MAX_HASHTAG_LENGTH,
  isHashtagModerated,
  normalizeHashtag,
} from '../../utils/hashtagUtils';
import { parseCreatorTextStyle } from '../../utils/creatorTextStyleCodec';

interface MentionTextProps {
  text: string;
  onBeforeNavigate?: () => void;
  mentionColor?: string;
  hashtagColor?: string;
}

const TOKEN_REGEX = new RegExp(
  `(@[a-zA-Z0-9._]{1,30}|#[${HASHTAG_CHAR_CLASS}]{1,${MAX_HASHTAG_LENGTH}})`,
  'g'
);
const CHAR_BEFORE_TAG_RE = new RegExp(`[${HASHTAG_CHAR_CLASS}]$`);

/**
 * Metin içindeki @kullaniciadi ve #hashtag ifadelerini güvenli, tıklanabilir
 * React bağlantılarına dönüştürür (HTML/script çalıştırmaz, XSS korumalıdır).
 */
export function MentionText({
  text,
  onBeforeNavigate,
  mentionColor,
  hashtagColor,
}: MentionTextProps) {
  const navigate = useNavigate();

  if (!text) return null;

  const parsed = parseCreatorTextStyle(text);
  const plainText = parsed.text;
  if (!plainText) return null;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  TOKEN_REGEX.lastIndex = 0;

  while ((match = TOKEN_REGEX.exec(plainText)) !== null) {
    const token = match[0];
    const index = match.index;

    // Hashtag'in hemen önünde harf/rakam varsa (# kelimenin içindeyse) normal metin olarak bırak
    if (token.startsWith('#') && index > 0) {
      const prevChar = plainText.slice(index - 1, index);
      if (CHAR_BEFORE_TAG_RE.test(prevChar)) {
        continue;
      }
    }

    if (index > lastIndex) {
      nodes.push(
        <Fragment key={`t-${lastIndex}`}>{plainText.slice(lastIndex, index)}</Fragment>
      );
    }

    if (token.startsWith('@')) {
      const handle = token.slice(1).toLowerCase();
      nodes.push(
        <button
          key={`m-${index}-${token}`}
          type="button"
          className="mention-inline-link"
          style={mentionColor ? { color: mentionColor } : undefined}
          onClick={(e) => {
            e.stopPropagation();
            onBeforeNavigate?.();
            navigate(`/u/${encodeURIComponent(handle)}`);
          }}
        >
          {token}
        </button>
      );
    } else {
      const normalized = normalizeHashtag(token);
      if (!normalized || isHashtagModerated(normalized)) {
        nodes.push(<Fragment key={`h-raw-${index}`}>{token}</Fragment>);
      } else {
        nodes.push(
          <button
            key={`h-${index}-${normalized}`}
            type="button"
            className="hashtag-inline-link"
            style={hashtagColor ? { color: hashtagColor } : undefined}
            onClick={(e) => {
              e.stopPropagation();
              onBeforeNavigate?.();
              navigate(`/hashtag/${encodeURIComponent(normalized)}`);
            }}
          >
            {token}
          </button>
        );
      }
    }

    lastIndex = index + token.length;
  }

  if (lastIndex < plainText.length) {
    nodes.push(
      <Fragment key={`t-end-${lastIndex}`}>{plainText.slice(lastIndex)}</Fragment>
    );
  }

  if (parsed.cssStyle) {
    return <span style={parsed.cssStyle}>{nodes}</span>;
  }

  return <>{nodes}</>;
}
