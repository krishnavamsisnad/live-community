import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    CheckboxModule,
    MessageModule,
  ],
  templateUrl: './register.component.html',
  styleUrl: '../login/login.component.scss',
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    displayName: ['', [Validators.required, Validators.minLength(2)]],
    username: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9_]{3,20}$/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    acceptTerms: [false, [Validators.requiredTrue]],
  });

  async submit(): Promise<void> {
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set(
        'Please complete all fields (3–20 char alphanumeric username, 8+ char password) and accept guidelines.',
      );
      return;
    }

    const { displayName, username, email, password } = this.form.getRawValue();
    this.loading.set(true);
    const result = await this.auth.signUp({ displayName, username, email, password });
    this.loading.set(false);

    if (result.error) {
      this.errorMessage.set(result.error);
      return;
    }

    if (result.needsEmailVerification) {
      this.notify.info(
        'Verify Your Email',
        `A confirmation link has been sent to ${email.trim()}.`,
      );
      await this.router.navigate(['/verify-email'], { queryParams: { email: email.trim() } });
      return;
    }

    this.notify.success('Account Created', 'Welcome to Live Community!');
    await this.router.navigate(['/dashboard']);
  }
}
