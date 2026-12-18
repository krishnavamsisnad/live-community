import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { MessageModule } from 'primeng/message';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    MessageModule,
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notify = inject(NotificationService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly unverifiedEmail = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  async submit(): Promise<void> {
    this.errorMessage.set(null);
    this.unverifiedEmail.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Please enter a valid email and password (minimum 6 characters).');
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.loading.set(true);
    const { error } = await this.auth.signIn(email, password);
    this.loading.set(false);

    if (error) {
      this.errorMessage.set(error);
      if (error.toLowerCase().includes('email not confirmed')) {
        this.unverifiedEmail.set(email.trim());
      }
      return;
    }

    this.notify.success('Signed In', 'Welcome back to Live Community.');
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/dashboard';
    await this.router.navigateByUrl(returnUrl);
  }

  async resendVerification(): Promise<void> {
    const email = this.unverifiedEmail();
    if (!email) return;

    this.loading.set(true);
    const { error } = await this.auth.resendVerificationEmail(email);
    this.loading.set(false);

    if (error) {
      this.notify.error('Verification Email Failed', error);
      return;
    }

    this.notify.success('Verification Sent', `Check ${email} for your confirmation link.`);
  }
}
