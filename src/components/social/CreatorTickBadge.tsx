import type { AccountType } from '../../types/auth';
import { useIsCreatorUser } from '../../services/creatorService';

interface CreatorTickBadgeProps {
  username?: string | null;
  accountType?: AccountType | null;
  size?: number;
  className?: string;
  /** Yalnızca rozet önizleme / durum kartı için her zaman göster */
  forceShow?: boolean;
}

/**
 * İçerik Üreticisi hesaplarının isminin / kullanıcı adının yanında her yerde
 * gösterilen mor onay rozeti (şeffaf arka planlı PNG).
 */
export function CreatorTickBadge({
  username,
  accountType,
  size = 15,
  className = '',
  forceShow = false,
}: CreatorTickBadgeProps) {
  const isCreator = useIsCreatorUser(username, accountType);
  if (!forceShow && !isCreator) return null;

  return (
    <img
      src="/badges/creator-tick.png"
      alt="İçerik Üreticisi"
      title="İçerik Üreticisi"
      width={size}
      height={size}
      draggable={false}
      decoding="async"
      className={`reka-creator-tick-badge ${className}`.trim()}
      style={{ width: size, height: size }}
    />
  );
}
