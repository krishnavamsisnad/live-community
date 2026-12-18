import { Component, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { AvatarModule } from 'primeng/avatar';
import { TagModule } from 'primeng/tag';
import { MessageModule } from 'primeng/message';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    TextareaModule,
    AvatarModule,
    TagModule,
    MessageModule,
    PageHeaderComponent,
  ],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent {
  private readonly fb = inject(FormBuilder);
  readonly auth = inject(AuthService);
  private readonly notify = inject(NotificationService);

  readonly saving = signal(false);
  readonly resending = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    displayName: ['', [Validators.required, Validators.minLength(2)]],
    username: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9_]{3,20}$/)]],
    email: [''],
    bio: [''],
  });

  constructor() {
    effect(() => {
      const profile = this.auth.profile();
      if (profile) {
        this.form.patchValue(
          {
            displayName: profile.displayName,
            username: profile.username,
            email: profile.email,
            bio: profile.bio ?? '',
          },
          { emitEvent: false },
        );
      }
    });
  }

  async saveProfile(): Promise<void> {
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set(
        'Display name (2+ chars) and username (3–20 alphanumeric/underscore chars) are required.',
      );
      return;
    }

    const { displayName, username, bio } = this.form.getRawValue();
    this.saving.set(true);
    const { error } = await this.auth.updateProfile({ displayName, username, bio });
    this.saving.set(false);

    if (error) {
      this.errorMessage.set(error);
      this.notify.error('Update Failed', error);
      return;
    }

    this.notify.success('Profile Saved', 'Your Supabase profile has been updated.');
  }

  async resendVerification(): Promise<void> {
    const email = this.auth.profile()?.email;
    if (!email) return;

    this.resending.set(true);
    const { error } = await this.auth.resendVerificationEmail(email);
    this.resending.set(false);

    if (error) {
      this.notify.error('Failed to Send', error);
      return;
    }
    this.notify.success('Verification Sent', `Check ${email} to verify your account.`);
  }

  async signOut(): Promise<void> {
    await this.auth.signOut();
  }
}
