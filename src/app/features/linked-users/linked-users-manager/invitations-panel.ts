import { Component, inject } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n.service';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';
import { LinkInvitation } from '../data/linked-user.model';
import { LinkedUsersService } from '../data/linked-users.service';

/** Other people's links to me: accept to get their new lists, or decline / stop. */
@Component({
  selector: 'app-invitations-panel',
  template: `
    @if (invitations().length > 0) {
      <section aria-labelledby="invitations-heading" class="invitations">
        <div class="section-heading">
          <h2 id="invitations-heading">{{ t('people.invitationsHeading') }}</h2>
          <span class="section-rule"></span>
        </div>
        <ul class="list-group invitations__list">
          @for (invitation of invitations(); track invitation.ownerUid) {
            <li class="list-card" [attr.data-invitation-owner]="invitation.ownerUid">
              <p class="list-card__body invitations__text">
                {{
                  t(invitation.accepted ? 'people.invitationAccepted' : 'people.invitationPending', {
                    name: invitation.ownerName,
                    permission: permissionLabel(invitation),
                  })
                }}
              </p>
              <div class="list-card__actions">
                @if (invitation.accepted) {
                  <button
                    type="button"
                    class="btn-outline-pill"
                    (click)="decline(invitation)"
                    [attr.aria-label]="t('people.stopFor', { name: invitation.ownerName })"
                  >
                    {{ t('people.stop') }}
                  </button>
                } @else {
                  <button
                    type="button"
                    class="btn-outline-pill"
                    (click)="decline(invitation)"
                    [attr.aria-label]="t('people.declineFor', { name: invitation.ownerName })"
                  >
                    {{ t('people.decline') }}
                  </button>
                  <button
                    type="button"
                    class="btn-accent-pill-lg"
                    (click)="accept(invitation)"
                    [attr.aria-label]="t('people.acceptFor', { name: invitation.ownerName })"
                  >
                    {{ t('people.accept') }}
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    .invitations__list {
      list-style: none;
      padding: 0;
    }

    .invitations__text {
      margin: 0;
    }

    .list-card__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
})
export class InvitationsPanel {
  private readonly linkedUsersService = inject(LinkedUsersService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  protected readonly t = inject(I18n).t;

  protected readonly invitations = this.linkedUsersService.invitations;

  protected permissionLabel(invitation: LinkInvitation): string {
    return this.t(invitation.permission === 'read' ? 'people.permissionRead' : 'people.permissionEdit');
  }

  protected async accept(invitation: LinkInvitation): Promise<void> {
    await this.linkedUsersService.acceptInvitation(invitation.ownerUid);
  }

  protected async decline(invitation: LinkInvitation): Promise<void> {
    const confirmed = await this.confirmDialogService.confirm({
      title: this.t('people.declineTitle'),
      message: this.t('people.declineMessage', { name: invitation.ownerName }),
      confirmLabel: this.t('people.declineConfirm'),
    });
    if (confirmed) {
      await this.linkedUsersService.declineInvitation(invitation.ownerUid);
    }
  }
}
