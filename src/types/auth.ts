export type AuthProviderType = 'email' | 'google';
export type AccountType = 'user' | 'creator' | 'admin';

export interface UserProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  avatar_path?: string | null;
  banner_path?: string | null;
  avatar_frame?: string | null;
  banner_frame?: string | null;
  account_type?: AccountType;
  bio?: string;
  website?: string;
  theme_song?: string;
  is_private?: boolean;
  onboarding_completed?: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserPrivate {
  user_id: string;
  birth_date: string;
  account_created_at: string;
  auth_provider: AuthProviderType;
}

export interface SignupDraft {
  displayName: string;
  username: string;
  birthDate: string;
  email: string;
}

export type UsernameAvailabilityStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'taken'
  | 'invalid'
  | 'error';

export type PasswordStrengthLevel = 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordStrengthResult {
  score: 1 | 2 | 3 | 4;
  level: PasswordStrengthLevel;
  label: string;
  tip: string;
}

export interface ProviderConflictInfo {
  email: string | null;
  existingProvider: AuthProviderType;
  attemptedProvider: AuthProviderType;
  reason: string;
}
