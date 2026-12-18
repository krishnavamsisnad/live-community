export type ChatChannelType = 'room' | 'direct';

export interface ChatThread {
  id: string;
  participantId: string;
  participantName: string;
  participantUsername: string;
  participantAvatar?: string;
  isOnline: boolean;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  channelType: ChatChannelType;
  roomId?: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  senderRole?: 'host' | 'moderator' | 'member';
  recipientId?: string;
  content: string;
  createdAt: string;
}
