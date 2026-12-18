import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule],
  templateUrl: './verify-email.component.html',
  styleUrl: '../login/login.component.scss',
})
export class VerifyEmailComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  private readonly notify = inject(NotificationService);

  readonly loading = signal(false);
  readonly resent = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  async ngOnInit(): Promise<void> {
    await this.auth.initialize();
    const queryEmail = this.route.snapshot.queryParamMap.get('email') || this.auth.user()?.email || '';
    if (queryEmail) {
      this.form.controls.email.setValue(queryEmail);
    }

    if (this.auth.isAuthenticated() && this.auth.isEmailVerified()) {
      this.notify.success('Email Verified', 'Your email address is verified.');
      await this.router.navigate(['/dashboard']);
    }
  }

  async resend(): Promise<void> {
    this.errorMessage.set(null);
    this.resent.set(false);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Please enter the email address you registered with.');
      return;
    }

    this.loading.set(true);
    const { error } = await this.auth.resendVerificationEmail(this.form.controls.email.value);
    this.loading.set(false);

    if (error) {
      this.errorMessage.set(error);
      return;
    }

    this.resent.set(true);
    this.notify.success('Verification Email Sent', 'Please check your inbox.');
  }

  async checkStatus(): Promise<void> {
    this.loading.set(true);
    await this.auth.refreshUser();
    this.loading.set(false);

    if (this.auth.isEmailVerified()) {
      this.notify.success('Verified!', 'Your account is now active.');
      await this.router.navigate(['/dashboard']);
    } else {
      this.notify.info('Still Pending', 'Click the link in your email first, then try again.');
    }
  }
}
