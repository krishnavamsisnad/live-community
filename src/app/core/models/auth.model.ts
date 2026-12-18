export type UserRole = 'member' | 'creator' | 'moderator' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  bio?: string;
  role: UserRole;
  isVerified: boolean;
  isSuspended: boolean;
  isOnline?: boolean;
  createdAt: string;
  updatedAt: string;
}
