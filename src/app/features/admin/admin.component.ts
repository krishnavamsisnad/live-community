import { Component, OnInit, computed, inject } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ModerationReport, UserProfile } from '../../core/models';
import { AdminService } from '../../core/services/admin.service';
import { NotificationService } from '../../core/services/notification.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [ButtonModule, TabsModule, TableModule, TagModule, PageHeaderComponent, EmptyStateComponent],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.scss',
})
export class AdminComponent implements OnInit {
  readonly admin = inject(AdminService);
  private readonly notify = inject(NotificationService);

  readonly openReportCount = computed(
    () => this.admin.reports().filter((r) => r.status === 'open' || r.status === 'reviewing').length,
  );
  readonly activeSubscriptionCount = computed(
    () => this.admin.subscriptions().filter((s) => s.status === 'active').length,
  );

  ngOnInit(): void {
    void this.admin.loadAll();
  }

  async toggleUserSuspension(user: UserProfile): Promise<void> {
    const { error } = await this.admin.toggleSuspension(user);
    if (error) {
      this.notify.error('Moderation Failed', error);
      return;
    }
    this.notify.warn(
      'User Status Updated',
      `${user.displayName} is now ${user.isSuspended ? 'active' : 'suspended'}.`,
    );
  }

  async resolveReport(report: ModerationReport): Promise<void> {
    const { error } = await this.admin.updateReportStatus(report.id, 'resolved');
    if (error) {
      this.notify.error('Update Failed', error);
      return;
    }
    this.notify.success('Report Resolved', 'Moderation report marked as resolved.');
  }

  async endRoom(roomId: string): Promise<void> {
    const { error } = await this.admin.endLiveRoom(roomId);
    if (error) {
      this.notify.error('Action Failed', error);
      return;
    }
    this.notify.info('Room Closed', 'The live room has been ended.');
  }
}
