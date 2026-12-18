import { Component, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [ButtonModule],
  template: `
    <div class="lc-empty-state" [class.is-error]="severity() === 'error'">
      <div class="icon-wrap">
        <i [class]="icon()"></i>
      </div>
      <h3>{{ title() }}</h3>
      <p>{{ message() }}</p>
      @if (actionLabel()) {
        <p-button
          [label]="actionLabel()!"
          [icon]="actionIcon()"
          severity="secondary"
          [outlined]="true"
          size="small"
          (onClick)="action.emit()"
        />
      }
    </div>
  `,
  styles: `
    .lc-empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 2.5rem 1.5rem;
      border-radius: var(--lc-radius-lg, 14px);
      background: rgba(255, 255, 255, 0.02);
      border: 1px dashed var(--lc-border, rgba(255, 255, 255, 0.12));

      &.is-error {
        border-color: rgba(239, 68, 68, 0.35);
        background: rgba(239, 68, 68, 0.05);

        .icon-wrap {
          background: rgba(239, 68, 68, 0.15);
          color: #f87171;
        }
      }

      .icon-wrap {
        width: 3rem;
        height: 3rem;
        border-radius: 12px;
        display: grid;
        place-items: center;
        background: rgba(99, 102, 241, 0.14);
        color: #818cf8;
        margin-bottom: 0.9rem;

        i {
          font-size: 1.25rem;
        }
      }

      h3 {
        margin: 0 0 0.35rem;
        font-size: 1.05rem;
        font-weight: 600;
        color: var(--lc-text-primary, #f8fafc);
      }

      p {
        margin: 0 0 1.15rem;
        font-size: 0.875rem;
        color: var(--lc-text-secondary, #94a3b8);
        max-width: 44ch;
      }
    }
  `,
})
export class EmptyStateComponent {
  readonly icon = input('pi pi-inbox');
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly severity = input<'neutral' | 'error'>('neutral');
  readonly actionLabel = input<string>();
  readonly actionIcon = input<string>('pi pi-refresh');
  readonly action = output<void>();
}
