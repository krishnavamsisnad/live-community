import { Injectable, inject, signal } from '@angular/core';
import {
  ConnectionState,
  LocalTrackPublication,
  Participant,
  RemoteParticipant,
  RemoteTrack,
  RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
} from 'livekit-client';
import { SupabaseService } from './supabase.service';

interface LiveKitTokenResponse {
  token: string;
  wsUrl: string;
  roomName: string;
  role: 'host' | 'speaker' | 'listener';
  canPublish: boolean;
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class LiveKitService {
  private readonly supabase = inject(SupabaseService);

  readonly connectionState = signal<ConnectionState>(ConnectionState.Disconnected);
  readonly canPublish = signal(false);
  readonly isMicEnabled = signal(false);
  readonly isCameraEnabled = signal(false);
  readonly isScreenShareEnabled = signal(false);
  readonly activeSpeakers = signal<Set<string>>(new Set());
  readonly videoTracksByIdentity = signal<Map<string, Track>>(new Map());
  readonly connectionError = signal<string | null>(null);

  private room: Room | null = null;
  private attachedAudioElements = new Map<string, HTMLMediaElement>();

  async connect(roomId: string): Promise<{ ok: boolean; error: string | null }> {
    await this.disconnect();
    this.connectionError.set(null);
    this.connectionState.set(ConnectionState.Connecting);

    const { data, error } = await this.supabase.functions.invoke<LiveKitTokenResponse>(
      'livekit-token',
      { body: { roomId } },
    );

    if (error || !data || data.error || !data.token || !data.wsUrl) {
      const msg =
        data?.error ||
        error?.message ||
        'LiveKit token Edge Function is unavailable. Deploy `livekit-token` and set LiveKit secrets.';
      this.connectionState.set(ConnectionState.Disconnected);
      this.connectionError.set(msg);
      return { ok: false, error: msg };
    }

    const lkRoom = new Room({
      adaptiveStream: true,
      dynacast: true,
    });

    this.room = lkRoom;
    this.canPublish.set(data.canPublish);
    this.registerEvents(lkRoom);

    try {
      await lkRoom.connect(data.wsUrl, data.token);
      this.connectionState.set(lkRoom.state);

      if (data.canPublish) {
        await lkRoom.localParticipant.setMicrophoneEnabled(true);
        this.isMicEnabled.set(true);
      }

      return { ok: true, error: null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to connect to LiveKit Cloud.';
      this.connectionError.set(msg);
      await this.disconnect();
      return { ok: false, error: msg };
    }
  }

  async setMicrophone(enabled: boolean): Promise<boolean> {
    if (!this.room || !this.canPublish()) return false;
    try {
      await this.room.localParticipant.setMicrophoneEnabled(enabled);
      this.isMicEnabled.set(enabled);
      return true;
    } catch (err) {
      this.connectionError.set(err instanceof Error ? err.message : 'Microphone toggle failed.');
      return false;
    }
  }

  async setCamera(enabled: boolean): Promise<boolean> {
    if (!this.room || !this.canPublish()) return false;
    try {
      await this.room.localParticipant.setCameraEnabled(enabled);
      this.isCameraEnabled.set(enabled);
      this.syncLocalVideoTrack();
      return true;
    } catch (err) {
      this.connectionError.set(err instanceof Error ? err.message : 'Camera toggle failed.');
      return false;
    }
  }

  async setScreenShare(enabled: boolean): Promise<boolean> {
    if (!this.room || !this.canPublish()) return false;
    try {
      await this.room.localParticipant.setScreenShareEnabled(enabled);
      this.isScreenShareEnabled.set(enabled);
      this.syncLocalVideoTrack();
      return true;
    } catch (err) {
      this.connectionError.set(err instanceof Error ? err.message : 'Screen share failed.');
      return false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.room) {
      this.room.removeAllListeners();
      await this.room.disconnect();
      this.room = null;
    }

    for (const el of this.attachedAudioElements.values()) {
      el.remove();
    }
    this.attachedAudioElements.clear();

    this.videoTracksByIdentity.set(new Map());
    this.activeSpeakers.set(new Set());
    this.canPublish.set(false);
    this.isMicEnabled.set(false);
    this.isCameraEnabled.set(false);
    this.isScreenShareEnabled.set(false);
    this.connectionState.set(ConnectionState.Disconnected);
  }

  private registerEvents(lkRoom: Room): void {
    lkRoom
      .on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
        this.connectionState.set(state);
      })
      .on(
        RoomEvent.TrackSubscribed,
        (
          track: RemoteTrack,
          _pub: RemoteTrackPublication,
          participant: RemoteParticipant,
        ) => {
          if (track.kind === Track.Kind.Video) {
            this.setVideoTrack(participant.identity, track);
          } else if (track.kind === Track.Kind.Audio) {
            const el = track.attach();
            el.style.display = 'none';
            document.body.appendChild(el);
            this.attachedAudioElements.set(track.sid ?? `${participant.identity}-audio`, el);
          }
        },
      )
      .on(
        RoomEvent.TrackUnsubscribed,
        (
          track: RemoteTrack,
          _pub: RemoteTrackPublication,
          participant: RemoteParticipant,
        ) => {
          if (track.kind === Track.Kind.Video) {
            this.removeVideoTrack(participant.identity);
          } else if (track.kind === Track.Kind.Audio) {
            track.detach();
            const key = track.sid ?? `${participant.identity}-audio`;
            this.attachedAudioElements.get(key)?.remove();
            this.attachedAudioElements.delete(key);
          }
        },
      )
      .on(RoomEvent.LocalTrackPublished, (_pub: LocalTrackPublication) => {
        this.syncLocalVideoTrack();
      })
      .on(RoomEvent.LocalTrackUnpublished, (_pub: LocalTrackPublication) => {
        this.syncLocalVideoTrack();
      })
      .on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
        this.activeSpeakers.set(new Set(speakers.map((s) => s.identity)));
      })
      .on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
        this.removeVideoTrack(participant.identity);
      })
      .on(RoomEvent.Disconnected, () => {
        this.connectionState.set(ConnectionState.Disconnected);
      });
  }

  private syncLocalVideoTrack(): void {
    if (!this.room) return;
    const local = this.room.localParticipant;
    const screenPub = local.getTrackPublication(Track.Source.ScreenShare);
    const camPub = local.getTrackPublication(Track.Source.Camera);
    const activeTrack = screenPub?.track ?? camPub?.track ?? null;

    if (activeTrack) {
      this.setVideoTrack(local.identity, activeTrack);
    } else {
      this.removeVideoTrack(local.identity);
    }
  }

  private setVideoTrack(identity: string, track: Track): void {
    this.videoTracksByIdentity.update((map) => {
      const next = new Map(map);
      next.set(identity, track);
      return next;
    });
  }

  private removeVideoTrack(identity: string): void {
    this.videoTracksByIdentity.update((map) => {
      if (!map.has(identity)) return map;
      const next = new Map(map);
      next.delete(identity);
      return next;
    });
  }
}
