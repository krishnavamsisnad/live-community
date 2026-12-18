import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DurationPipe } from '../../pipes/duration.pipe';

@Component({
  selector: 'app-trial-banner',
  standalone: true,
  imports: [RouterLink, ButtonModule, DurationPipe],
  template: `
    <div class="lc-trial-pill" [class.is-warning]="remainingSeconds() < 300">
      <div class="trial-meta">
        <i class="pi pi-clock"></i>
        <span>30-Min Trial</span>
        <strong>{{ remainingSeconds() | durationFormat }}</strong>
      </div>
      <a routerLink="/subscriptions" class="upgrade-link">Upgrade</a>
    </div>
  `,
  styles: `
    .lc-trial-pill {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.65rem;
      padding: 0.55rem 0.75rem;
      border-radius: 10px;
      background: linear-gradient(135deg, rgba(99, 102, 241, 0.16), rgba(16, 185, 129, 0.12));
      border: 1px solid rgba(99, 102, 241, 0.35);
      font-size: 0.78rem;

      &.is-warning {
        background: linear-gradient(135deg, rgba(245, 158, 11, 0.18), rgba(239, 68, 68, 0.12));
        border-color: rgba(245, 158, 11, 0.45);
      }

      .trial-meta {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        color: #e2e8f0;

        i {
          color: #818cf8;
          font-size: 0.85rem;
        }

        strong {
          font-family: var(--lc-font-mono, monospace);
          font-size: 0.82rem;
          color: #ffffff;
        }
      }

      .upgrade-link {
        color: #a5b4fc;
        font-weight: 600;
        text-decoration: none;
        white-space: nowrap;

        &:hover {
          color: #ffffff;
          text-decoration: underline;
        }
      }
    }
  `,
})
export class TrialBannerComponent {
  readonly remainingSeconds = input(1800);
}
