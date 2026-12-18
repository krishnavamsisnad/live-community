import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TagModule } from 'primeng/tag';
import { AvatarModule } from 'primeng/avatar';
import { LayoutService } from '../../../core/services/layout.service';
import { LiveRoomsService } from '../../../core/services/live-rooms.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { LiveBadgeComponent } from '../../../shared/components/live-badge/live-badge.component';
import { SkeletonCardComponent } from '../../../shared/components/skeleton-card/skeleton-card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';

@Component({
  selector: 'app-room-list',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    DialogModule,
    InputTextModule,
    TextareaModule,
    SelectModule,
    ToggleSwitchModule,
    TagModule,
    AvatarModule,
    PageHeaderComponent,
    LiveBadgeComponent,
    SkeletonCardComponent,
    EmptyStateComponent,
  ],
  templateUrl: './room-list.component.html',
  styleUrl: './room-list.component.scss',
})
export class RoomListComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly layout = inject(LayoutService);
  readonly roomsService = inject(LiveRoomsService);
  private readonly notify = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly categories = ['All', 'Design & UX', 'Engineering', 'Music & Focus', 'Townhall', 'Creative'];
  readonly selectedCategory = signal('All');
  readonly createModalVisible = signal(false);
  readonly creating = signal(false);

  readonly categoryOptions = this.categories
    .filter((c) => c !== 'All')
    .map((c) => ({ label: c, value: c }));

  readonly filteredRooms = computed(() => {
    const cat = this.selectedCategory();
    const query = this.layout.searchQuery().trim().toLowerCase();
    return this.roomsService.rooms().filter((room) => {
      const matchesCat = cat === 'All' || room.category === cat;
      const matchesQuery =
        !query ||
        room.title.toLowerCase().includes(query) ||
        room.description.toLowerCase().includes(query) ||
        room.hostName.toLowerCase().includes(query);
      return matchesCat && matchesQuery;
    });
  });

  readonly createForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(4), Validators.maxLength(120)]],
    category: ['Engineering', Validators.required],
    description: ['', [Validators.required, Validators.minLength(10)]],
    maxParticipants: [100, [Validators.required, Validators.min(2), Validators.max(500)]],
    isSubscriberOnly: [false],
  });

  ngOnInit(): void {
    void this.roomsService.fetchRooms();
    this.roomsService.subscribeToRoomDirectory();

    if (this.route.snapshot.queryParamMap.get('create') === '1') {
      this.createModalVisible.set(true);
    }
  }

  ngOnDestroy(): void {
    this.roomsService.unsubscribeFromRoomDirectory();
  }

  selectCategory(cat: string): void {
    this.selectedCategory.set(cat);
  }

  openCreateModal(): void {
    this.createModalVisible.set(true);
  }

  reload(): void {
    void this.roomsService.fetchRooms();
  }

  async submitCreateRoom(): Promise<void> {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      this.notify.warn('Check Room Details', 'Enter a title (4+ chars) and description (10+ chars).');
      return;
    }

    const val = this.createForm.getRawValue();
    this.creating.set(true);
    const { room, error } = await this.roomsService.createRoom({
      title: val.title,
      category: val.category,
      description: val.description,
      maxParticipants: Number(val.maxParticipants),
      isSubscriberOnly: val.isSubscriberOnly,
      status: 'live',
    });
    this.creating.set(false);

    if (error || !room) {
      this.notify.error('Could Not Create Room', error ?? 'Unknown error');
      return;
    }

    this.createModalVisible.set(false);
    this.createForm.reset({
      title: '',
      category: 'Engineering',
      description: '',
      maxParticipants: 100,
      isSubscriberOnly: false,
    });
    this.notify.success('Live Room Created', `Joining "${room.title}"...`);
    await this.router.navigate(['/live-room', room.id]);
  }
}
