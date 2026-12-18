import { Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { Track } from 'livekit-client';
import { AvatarModule } from 'primeng/avatar';
import { TagModule } from 'primeng/tag';
import { RoomParticipant } from '../../../core/models';

@Component({
  selector: 'app-media-stream-tile',
  standalone: true,
  imports: [AvatarModule, TagModule],
  template: `
    <div
      class="stage-tile"
      [class.is-featured]="isFeatured()"
      [class.is-speaking]="isSpeaking()"
      [class.has-video]="!!videoTrack()"
    >
      <video
        #videoEl
        class="video-feed"
        autoplay
        playsinline
        [muted]="isLocal()"
        [class.is-hidden]="!videoTrack()"
      ></video>

      <div class="tile-badge">
        <p-tag
          [value]="participant().role.toUpperCase()"
          [severity]="participant().role === 'host' ? 'contrast' : 'info'"
        />
        <span class="media-state">
          <i [class]="participant().isMuted ? 'pi pi-volume-off' : 'pi pi-microphone'"></i>
          {{ videoTrack() ? 'Live Video' : 'Audio' }}
        </span>
      </div>

      @if (!videoTrack()) {
        <div class="avatar-center">
          <p-avatar
            [label]="participant().displayName.slice(0, 2).toUpperCase()"
            [size]="isFeatured() ? 'xlarge' : 'large'"
            shape="circle"
          />
          <strong>{{ participant().displayName }}</strong>
          <span>&#64;{{ participant().username }}</span>
        </div>
      } @else {
        <div class="video-caption">
          <strong>{{ participant().displayName }}</strong>
          <span>&#64;{{ participant().username }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    .stage-tile {
      position: relative;
      min-height: 15.5rem;
      padding: 1rem;
      border-radius: var(--lc-radius-lg, 16px);
      overflow: hidden;
      background:
        radial-gradient(circle at 50% 35%, rgba(99, 102, 241, 0.2), transparent 65%),
        #0e131e;
      border: 1px solid var(--lc-border, rgba(255, 255, 255, 0.08));
      display: flex;
      flex-direction: column;
      justify-content: space-between;

      &.is-featured {
        min-height: 20rem;
      }

      &.is-speaking {
        border-color: rgba(16, 185, 129, 0.72);
        box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.3);
      }
    }

    .video-feed {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      background: #000;

      &.is-hidden {
        display: none;
      }
    }

    .tile-badge,
    .avatar-center,
    .video-caption {
      position: relative;
      z-index: 2;
    }

    .tile-badge {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .media-state {
      font-size: 0.75rem;
      color: var(--lc-text-secondary, #cbd5e1);
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      background: rgba(11, 14, 20, 0.72);
      padding: 0.25rem 0.6rem;
      border-radius: 999px;
      backdrop-filter: blur(8px);
    }

    .avatar-center {
      margin: auto;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.45rem;
      text-align: center;

      strong {
        font-size: 0.98rem;
      }

      span {
        font-size: 0.78rem;
        color: var(--lc-text-secondary, #94a3b8);
      }
    }

    .video-caption {
      align-self: flex-start;
      padding: 0.35rem 0.7rem;
      border-radius: 8px;
      background: rgba(11, 14, 20, 0.75);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      gap: 0.45rem;

      strong {
        font-size: 0.85rem;
      }

      span {
        font-size: 0.75rem;
        color: var(--lc-text-secondary, #94a3b8);
      }
    }
  `,
})
export class MediaStreamTileComponent {
  readonly participant = input.required<RoomParticipant>();
  readonly videoTrack = input<Track | null>(null);
  readonly isFeatured = input(false);
  readonly isSpeaking = input(false);
  readonly isLocal = input(false);

  private readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('videoEl');

  constructor() {
    effect((onCleanup) => {
      const track = this.videoTrack();
      const el = this.videoRef()?.nativeElement;
      if (!track || !el) return;

      track.attach(el);
      onCleanup(() => {
        track.detach(el);
      });
    });
  }
}
