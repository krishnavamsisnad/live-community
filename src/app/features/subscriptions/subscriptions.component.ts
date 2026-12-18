import { Component, inject, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SubscriptionPlan } from '../../core/models';
import { NotificationService } from '../../core/services/notification.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { DurationPipe } from '../../shared/pipes/duration.pipe';

@Component({
  selector: 'app-subscriptions',
  standalone: true,
  imports: [
    ButtonModule,
    TagModule,
    DialogModule,
    MessageModule,
    PageHeaderComponent,
    DurationPipe,
  ],
  templateUrl: './subscriptions.component.html',
  styleUrl: './subscriptions.component.scss',
})
export class SubscriptionsComponent {
  private readonly notify = inject(NotificationService);

  readonly trialRemainingSeconds = signal(1458);
  readonly paymentPreviewState = signal<'none' | 'success' | 'failed'>('none');
  readonly selectedPlan = signal<SubscriptionPlan | null>(null);

  readonly plans: SubscriptionPlan[] = [
    {
      id: 'weekly',
      name: 'Weekly Pass',
      tagline: 'Flexible short-term access to all community rooms',
      priceInr: 149,
      billingCycleLabel: 'per week',
      durationDays: 7,
      features: [
        'Unlimited live audio & video room access',
        '1-on-1 & room realtime chat',
        '7-day full membership access',
      ],
    },
    {
      id: 'monthly',
      name: 'Monthly Pro',
      tagline: 'Best for regular community members and speakers',
      priceInr: 499,
      billingCycleLabel: 'per month',
      durationDays: 30,
      isPopular: true,
      features: [
        'Everything in Weekly Pass',
        'Host unlimited public & subscriber-only rooms',
        'Priority speaker queue & HD streaming',
        '30-day verified member badge',
      ],
    },
    {
      id: 'premium',
      name: 'Premium Creator',
      tagline: 'Built for hosts running large live sessions & events',
      priceInr: 1299,
      billingCycleLabel: 'per month',
      durationDays: 30,
      features: [
        'Up to 500 concurrent room participants',
        'Co-host moderation tools & room analytics',
        'Dedicated event scheduling highlights',
        'Priority creator support',
      ],
    },
  ];

  openCheckoutPreview(plan: SubscriptionPlan): void {
    this.selectedPlan.set(plan);
    this.paymentPreviewState.set('success');
    this.notify.info(
      'Razorpay Checkout Preview',
      `Server-side Razorpay order creation & signature verification will be wired in Phase 6 (${plan.name}).`,
    );
  }

  previewFailureState(): void {
    this.paymentPreviewState.set('failed');
  }
}
