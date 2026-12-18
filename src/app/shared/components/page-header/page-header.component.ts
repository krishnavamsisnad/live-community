import { Component, input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  standalone: true,
  template: `
    <header class="lc-page-header">
      <div class="header-copy">
        @if (eyebrow()) {
          <span class="eyebrow">{{ eyebrow() }}</span>
        }
        <h1>{{ title() }}</h1>
        @if (subtitle()) {
          <p>{{ subtitle() }}</p>
        }
      </div>
      <div class="header-actions">
        <ng-content />
      </div>
    </header>
  `,
  styles: `
    .lc-page-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.5rem;
      flex-wrap: wrap;
    }

    .header-copy {
      .eyebrow {
        display: inline-block;
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: var(--lc-primary-light, #818cf8);
        margin-bottom: 0.35rem;
      }

      h1 {
        margin: 0;
        font-size: clamp(1.35rem, 2.2vw, 1.85rem);
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--lc-text-primary, #f8fafc);
      }

      p {
        margin: 0.35rem 0 0;
        color: var(--lc-text-secondary, #94a3b8);
        font-size: 0.92rem;
        max-width: 64ch;
      }
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
  `,
})
export class PageHeaderComponent {
  readonly eyebrow = input<string>();
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
}
