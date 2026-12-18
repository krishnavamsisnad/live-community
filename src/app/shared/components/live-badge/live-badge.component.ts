import { Component, input } from '@angular/core';

@Component({
  selector: 'app-live-badge',
  standalone: true,
  template: `
    <span class="lc-live-badge" [class.is-scheduled]="status() === 'scheduled'" [class.is-compact]="compact()">
      <span class="pulse-dot" aria-hidden="true"></span>
      <span class="label">{{ status() === 'live' ? 'LIVE' : status() === 'scheduled' ? 'UPCOMING' : 'ENDED' }}</span>
      @if (viewerCount() !== null && viewerCount() !== undefined) {
        <span class="divider"></span>
        <i class="pi pi-users" aria-hidden="true"></i>
        <span class="count">{{ viewerCount() }}</span>
      }
    </span>
  `,
  styles: `
    .lc-live-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.25rem 0.65rem;
      border-radius: 999px;
      background: rgba(239, 68, 68, 0.16);
      border: 1px solid rgba(239, 68, 68, 0.45);
      color: #fca5a5;
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      line-height: 1;
      backdrop-filter: blur(8px);

      &.is-compact {
        padding: 0.2rem 0.5rem;
        font-size: 0.68rem;
      }

      &.is-scheduled {
        background: rgba(99, 102, 241, 0.16);
        border-color: rgba(99, 102, 241, 0.45);
        color: #c7d2fe;

        .pulse-dot {
          background: #818cf8;
          animation: none;
        }
      }

      .pulse-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #ef4444;
        box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7);
        animation: lcPulse 1.8s infinite;
      }

      .divider {
        width: 1px;
        height: 10px;
        background: rgba(255, 255, 255, 0.2);
      }

      .pi {
        font-size: 0.68rem;
        opacity: 0.9;
      }
    }

    @keyframes lcPulse {
      0% {
        box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.65);
      }
      70% {
        box-shadow: 0 0 0 7px rgba(239, 68, 68, 0);
      }
      100% {
        box-shadow: 0 0 0 0 rgba(239, 68, 68, 0);
      }
    }
  `,
})
export class LiveBadgeComponent {
  readonly status = input<'live' | 'scheduled' | 'ended'>('live');
  readonly viewerCount = input<number | null>(null);
  readonly compact = input(false);
}
