import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/guards/auth.guards';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'dashboard',
  },
  {
    path: '',
    loadComponent: () =>
      import('./layout/auth-shell/auth-shell.component').then((m) => m.AuthShellComponent),
    children: [
      {
        path: 'login',
        canActivate: [guestGuard],
        title: 'Sign In — Live Community',
        loadComponent: () =>
          import('./features/auth/login/login.component').then((m) => m.LoginComponent),
      },
      {
        path: 'register',
        canActivate: [guestGuard],
        title: 'Create Account — Live Community',
        loadComponent: () =>
          import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
      },
      {
        path: 'forgot-password',
        canActivate: [guestGuard],
        title: 'Forgot Password — Live Community',
        loadComponent: () =>
          import('./features/auth/forgot-password/forgot-password.component').then(
            (m) => m.ForgotPasswordComponent,
          ),
      },
      {
        path: 'verify-email',
        title: 'Verify Email — Live Community',
        loadComponent: () =>
          import('./features/auth/verify-email/verify-email.component').then(
            (m) => m.VerifyEmailComponent,
          ),
      },
      {
        path: 'reset-password',
        title: 'Reset Password — Live Community',
        loadComponent: () =>
          import('./features/auth/reset-password/reset-password.component').then(
            (m) => m.ResetPasswordComponent,
          ),
      },
    ],
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/main-shell/main-shell.component').then((m) => m.MainShellComponent),
    children: [
      {
        path: 'dashboard',
        title: 'Dashboard — Live Community',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'live-rooms',
        title: 'Live Rooms — Live Community',
        loadComponent: () =>
          import('./features/live-rooms/room-list/room-list.component').then(
            (m) => m.RoomListComponent,
          ),
      },
      {
        path: 'live-room/:id',
        title: 'Live Room — Live Community',
        loadComponent: () =>
          import('./features/live-rooms/room-detail/room-detail.component').then(
            (m) => m.RoomDetailComponent,
          ),
      },
      {
        path: 'chat',
        title: 'Realtime Chat — Live Community',
        loadComponent: () =>
          import('./features/chat/chat.component').then((m) => m.ChatComponent),
      },
      {
        path: 'subscriptions',
        title: 'Subscriptions — Live Community',
        loadComponent: () =>
          import('./features/subscriptions/subscriptions.component').then(
            (m) => m.SubscriptionsComponent,
          ),
      },
      {
        path: 'profile',
        title: 'Profile — Live Community',
        loadComponent: () =>
          import('./features/profile/profile.component').then((m) => m.ProfileComponent),
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        title: 'Admin Console — Live Community',
        loadComponent: () =>
          import('./features/admin/admin.component').then((m) => m.AdminComponent),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
