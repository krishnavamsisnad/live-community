import { Component, input } from '@angular/core';
import { SkeletonModule } from 'primeng/skeleton';

@Component({
  selector: 'app-skeleton-card',
  standalone: true,
  imports: [SkeletonModule],
  template: `
    <div class="lc-skeleton-card" [class.is-compact]="variant() === 'metric'">
      @if (variant() === 'room') {
        <p-skeleton width="100%" height="9.5rem" borderRadius="10px" />
        <div class="sk-body">
          <div class="sk-row">
            <p-skeleton shape="circle" size="2.25rem" />
            <div class="sk-lines">
              <p-skeleton width="75%" height="0.95rem" />
              <p-skeleton width="48%" height="0.75rem" />
            </div>
          </div>
          <p-skeleton width="92%" height="0.8rem" />
          <div class="sk-footer">
            <p-skeleton width="4.5rem" height="1.5rem" borderRadius="999px" />
            <p-skeleton width="5.5rem" height="2rem" borderRadius="8px" />
          </div>
        </div>
      } @else {
        <div class="sk-metric">
          <p-skeleton width="45%" height="0.8rem" />
          <p-skeleton width="60%" height="1.75rem" />
          <p-skeleton width="75%" height="0.75rem" />
        </div>
      }
    </div>
  `,
  styles: `
    .lc-skeleton-card {
      background: var(--lc-surface-card, #171d2b);
      border: 1px solid var(--lc-border, rgba(255, 255, 255, 0.08));
      border-radius: var(--lc-radius-lg, 14px);
      padding: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }

    .sk-body {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .sk-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .sk-lines {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }

    .sk-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 0.25rem;
    }

    .sk-metric {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }
  `,
})
export class SkeletonCardComponent {
  readonly variant = input<'room' | 'metric'>('room');
}
