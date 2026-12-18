export type SubscriptionPlanId = 'weekly' | 'monthly' | 'premium';
export type SubscriptionStatus = 'active' | 'trial' | 'expired' | 'cancelled' | 'pending';

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  tagline: string;
  priceInr: number;
  billingCycleLabel: string;
  durationDays: number;
  isPopular?: boolean;
  features: string[];
}

export interface UserSubscription {
  id: string;
  userId: string;
  planId: SubscriptionPlanId;
  planName: string;
  status: SubscriptionStatus;
  startsAt: string;
  expiresAt: string;
  razorpayPaymentId?: string;
  razorpayOrderId?: string;
  autoRenew: boolean;
}

export interface UserTrialState {
  userId: string;
  startedAt: string | null;
  expiresAt: string | null;
  remainingSeconds: number;
  isActive: boolean;
  isExhausted: boolean;
}
