import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConnectionState } from 'livekit-client';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { AvatarModule } from 'primeng/avatar';
import { TabsModule } from 'primeng/tabs';
import { MessageModule } from 'primeng/message';
import { LiveRoom, ParticipantRole, RoomParticipant } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { ChatService } from '../../../core/services/chat.service';
import { LiveKitService } from '../../../core/services/livekit.service';
import { LiveRoomsService } from '../../../core/services/live-rooms.service';
import { NotificationService } from '../../../core/services/notification.service';
import { LiveBadgeComponent } from '../../../shared/components/live-badge/live-badge.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { SkeletonCardComponent } from '../../../shared/components/skeleton-card/skeleton-card.component';
import { MediaStreamTileComponent } from '../media-stream-tile/media-stream-tile.component';

@Component({
  selector: 'app-room-detail',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    TagModule,
    AvatarModule,
    TabsModule,
    MessageModule,
    LiveBadgeComponent,
    EmptyStateComponent,
    SkeletonCardComponent,
    MediaStreamTileComponent,
  ],
  templateUrl: './room-detail.component.html',
  styleUrl: './room-detail.component.scss',
})
export class RoomDetailComponent implements OnInit, OnDestroy {
  readonly id = input.required<string>();

  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  private readonly roomsService = inject(LiveRoomsService);
  readonly chatService = inject(ChatService);
  readonly livekit = inject(LiveKitService);
  private readonly notify = inject(NotificationService);

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly room = signal<LiveRoom | null>(null);
  readonly participants = signal<RoomParticipant[]>([]);
  readonly chatDraft = signal('');
  readonly sendingMessage = signal(false);

  private joinedRoomId: string | null = null;
  readonly ConnectionState = ConnectionState;

  readonly isHost = computed(() => {
    const r = this.room();
    const uid = this.auth.user()?.id;
    return Boolean(r && uid && r.hostId === uid);
  });

  readonly myParticipant = computed(() => {
    const uid = this.auth.user()?.id;
    return this.participants().find((p) => p.userId === uid) ?? null;
  });

  readonly stageParticipants = computed(() =>
    this.participants().filter((p) => p.role === 'host' || p.role === 'speaker'),
  );

  async ngOnInit(): Promise<void> {
    await this.enterRoom(this.id());
  }

  ngOnDestroy(): void {
    this.cleanupSubscriptions();
    void this.livekit.disconnect();
    if (this.joinedRoomId) {
      void this.roomsService.leaveRoom(this.joinedRoomId);
    }
  }

  async enterRoom(roomId: string): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);

    const { room, error } = await this.roomsService.fetchRoomById(roomId);
    if (error || !room) {
      this.loadError.set(error ?? 'Room not found.');
      this.loading.set(false);
      return;
    }

    if (room.status === 'ended') {
      this.room.set(room);
      this.loadError.set('This live room session has ended.');
      this.loading.set(false);
      return;
    }

    const amHost = room.hostId === this.auth.user()?.id;
    const joinRes = await this.roomsService.joinRoom(roomId, amHost);
    if (joinRes.error) {
      this.loadError.set(
        joinRes.error.includes('row-level security')
          ? 'This room requires an active subscription or 30-minute free trial.'
          : joinRes.error,
      );
      this.loading.set(false);
      return;
    }

    this.joinedRoomId = roomId;
    this.room.set(room);

    await Promise.all([
      this.reloadParticipants(roomId),
      this.chatService.loadRoomMessages(roomId),
      this.livekit.connect(roomId),
    ]);

    this.roomsService.subscribeToRoomParticipants(roomId, () => {
      void this.reloadParticipants(roomId);
      void this.refreshRoomStatus(roomId);
    });
    this.chatService.subscribeToRoomChat(roomId);
    this.loading.set(false);
  }

  private async reloadParticipants(roomId: string): Promise<void> {
    const list = await this.roomsService.fetchRoomParticipants(roomId);
    this.participants.set(list);

    const me = list.find((p) => p.userId === this.auth.user()?.id);
    const shouldPublish = me?.role === 'host' || me?.role === 'speaker';
    if (
      me &&
      this.livekit.connectionState() === ConnectionState.Connected &&
      shouldPublish !== this.livekit.canPublish()
    ) {
      await this.livekit.connect(roomId);
    }
  }

  private async refreshRoomStatus(roomId: string): Promise<void> {
    const { room } = await this.roomsService.fetchRoomById(roomId);
    if (room) {
      this.room.set(room);
      if (room.status === 'ended') {
        this.notify.info('Room Ended', 'The host has ended this live session.');
        await this.livekit.disconnect();
      }
    }
  }

  async toggleMic(): Promise<void> {
    const roomId = this.room()?.id;
    if (!roomId) return;

    const next = !this.livekit.isMicEnabled();
    const ok = await this.livekit.setMicrophone(next);
    if (ok) {
      await this.roomsService.updateMyMediaState(roomId, { isMuted: !next });
    }
  }

  async toggleCamera(): Promise<void> {
    const roomId = this.room()?.id;
    if (!roomId) return;

    const next = !this.livekit.isCameraEnabled();
    const ok = await this.livekit.setCamera(next);
    if (ok) {
      await this.roomsService.updateMyMediaState(roomId, { isCameraOn: next });
    }
  }

  async toggleScreenShare(): Promise<void> {
    const next = !this.livekit.isScreenShareEnabled();
    await this.livekit.setScreenShare(next);
  }

  async retryMediaConnection(): Promise<void> {
    const roomId = this.room()?.id;
    if (!roomId) return;
    await this.livekit.connect(roomId);
  }

  async setParticipantRole(participant: RoomParticipant, role: ParticipantRole): Promise<void> {
    const roomId = this.room()?.id;
    if (!roomId) return;

    const { error } = await this.roomsService.updateParticipantRole(roomId, participant.userId, role);
    if (error) {
      this.notify.error('Role Update Failed', error);
      return;
    }
    this.notify.success('Role Updated', `${participant.displayName} is now a ${role}.`);
    await this.reloadParticipants(roomId);
  }

  async sendMessage(): Promise<void> {
    const roomId = this.room()?.id;
    const text = this.chatDraft().trim();
    if (!roomId || !text || this.sendingMessage()) return;

    this.sendingMessage.set(true);
    const { error } = await this.chatService.sendRoomMessage(roomId, text);
    this.sendingMessage.set(false);

    if (error) {
      this.notify.error('Message Blocked', error);
      return;
    }
    this.chatDraft.set('');
  }

  async reportCurrentRoom(): Promise<void> {
    const current = this.room();
    if (!current) return;

    const { error } = await this.roomsService.submitReport({
      targetType: 'room',
      targetId: current.id,
      targetLabel: current.title,
      reason: 'Community Guidelines Review',
    });

    if (error) {
      this.notify.error('Report Failed', error);
      return;
    }
    this.notify.success('Report Submitted', 'Moderators have been notified.');
  }

  async endRoom(): Promise<void> {
    const roomId = this.room()?.id;
    if (!roomId) return;

    const { error } = await this.roomsService.endRoom(roomId);
    if (error) {
      this.notify.error('Could Not End Room', error);
      return;
    }
    this.notify.info('Room Ended', 'The live session has been closed.');
    await this.leaveRoom();
  }

  async leaveRoom(): Promise<void> {
    this.cleanupSubscriptions();
    await this.livekit.disconnect();
    if (this.joinedRoomId) {
      await this.roomsService.leaveRoom(this.joinedRoomId);
      this.joinedRoomId = null;
    }
    await this.router.navigate(['/live-rooms']);
  }

  private cleanupSubscriptions(): void {
    this.roomsService.unsubscribeFromRoomParticipants();
    this.chatService.unsubscribeFromRoomChat();
  }
}
