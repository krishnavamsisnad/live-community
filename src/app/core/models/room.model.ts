export type RoomStatus = 'live' | 'scheduled' | 'ended';
export type ParticipantRole = 'host' | 'speaker' | 'listener';

export interface LiveRoom {
  id: string;
  title: string;
  description: string;
  category: string;
  hostId: string;
  hostName: string;
  hostAvatar?: string;
  status: RoomStatus;
  participantCount: number;
  maxParticipants: number;
  isSubscriberOnly: boolean;
  thumbnailUrl?: string;
  scheduledFor?: string;
  startedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoomParticipant {
  id: string;
  roomId: string;
  userId: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  role: ParticipantRole;
  isMuted: boolean;
  isCameraOn: boolean;
  isSpeaking?: boolean;
  joinedAt: string;
}
