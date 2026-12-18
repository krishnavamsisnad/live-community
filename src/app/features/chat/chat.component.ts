import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AvatarModule } from 'primeng/avatar';
import { TagModule } from 'primeng/tag';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { AuthService } from '../../core/services/auth.service';
import { ChatService } from '../../core/services/chat.service';
import { NotificationService } from '../../core/services/notification.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [
    FormsModule,
    ButtonModule,
    InputTextModule,
    AvatarModule,
    TagModule,
    IconFieldModule,
    InputIconModule,
    PageHeaderComponent,
    EmptyStateComponent,
  ],
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.scss',
})
export class ChatComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  readonly chat = inject(ChatService);
  private readonly notify = inject(NotificationService);

  readonly filterText = signal('');
  readonly messageDraft = signal('');
  readonly selectedPeerId = signal<string | null>(null);
  readonly sending = signal(false);

  readonly filteredThreads = computed(() => {
    const q = this.filterText().trim().toLowerCase();
    const list = this.chat.threads();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.participantName.toLowerCase().includes(q) ||
        t.participantUsername.toLowerCase().includes(q),
    );
  });

  readonly activeThread = computed(
    () => this.chat.threads().find((t) => t.participantId === this.selectedPeerId()) ?? null,
  );

  async ngOnInit(): Promise<void> {
    await this.chat.loadDirectThreads();
    this.chat.subscribeToDirectChat(() => this.selectedPeerId());

    const first = this.chat.threads()[0];
    if (first) {
      await this.selectThread(first.participantId);
    }
  }

  ngOnDestroy(): void {
    this.chat.unsubscribeFromDirectChat();
  }

  async selectThread(peerId: string): Promise<void> {
    this.selectedPeerId.set(peerId);
    this.chat.threads.update((items) =>
      items.map((t) => (t.participantId === peerId ? { ...t, unreadCount: 0 } : t)),
    );
    await this.chat.loadDirectMessages(peerId);
  }

  async sendMessage(): Promise<void> {
    const peerId = this.selectedPeerId();
    const content = this.messageDraft().trim();
    if (!peerId || !content || this.sending()) return;

    this.sending.set(true);
    const { error } = await this.chat.sendDirectMessage(peerId, content);
    this.sending.set(false);

    if (error) {
      this.notify.error('Message Failed', error);
      return;
    }
    this.messageDraft.set('');
  }
}
