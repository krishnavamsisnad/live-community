export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';
export type ReportTargetType = 'room' | 'user' | 'message';

export interface ModerationReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reason: string;
  details?: string;
  status: ReportStatus;
  createdAt: string;
}
