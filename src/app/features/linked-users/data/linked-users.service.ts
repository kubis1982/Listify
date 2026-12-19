import { inject, Service } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { FirestoreErrorReporter } from '../../../core/storage/firestore-error-reporter';
import { ListPermission } from '../../shopping-lists/data/shopping-list.model';
import { SHOPPING_LISTS_STORE } from '../../shopping-lists/data/shopping-lists.store';
import { directoryKey, LinkedUser } from './linked-user.model';
import { LINKED_USERS_BACKEND } from './linked-users.backend';

/** A list holds at most 20 members (firestore.rules), the owner included. */
export const MAX_LINKED_USERS = 19;

export type LinkResult =
  | 'linked'
  | 'not-found'
  | 'ambiguous'
  | 'self'
  | 'already-linked'
  | 'limit-reached'
  | 'failed';

export interface LinkOutcome {
  readonly status: LinkResult;
  /** Set when `status` is 'linked'. */
  readonly person?: LinkedUser;
}

/** Links people to the signed-in account so they get access to its new lists automatically. */
@Service()
export class LinkedUsersService {
  private readonly backend = inject(LINKED_USERS_BACKEND);
  private readonly listsStore = inject(SHOPPING_LISTS_STORE);
  private readonly authService = inject(AuthService);
  private readonly errorReporter = inject(FirestoreErrorReporter);

  readonly links = this.backend.links;
  readonly invitations = this.backend.invitations;

  /** Finds the account by exact name or e-mail (case-insensitive) and links it. */
  async link(nameOrEmail: string, permission: ListPermission): Promise<LinkOutcome> {
    const status = await this.linkAccount(nameOrEmail, permission);
    return typeof status === 'string' ? { status } : { status: 'linked', person: status };
  }

  private async linkAccount(nameOrEmail: string, permission: ListPermission): Promise<LinkResult | LinkedUser> {
    const ownerUid = this.authService.uid();
    const key = directoryKey(nameOrEmail);
    if (!ownerUid) {
      return 'failed';
    }
    if (!key) {
      return 'not-found';
    }
    try {
      const accounts = await this.backend.findAccounts(key);
      if (accounts.length === 0) {
        return 'not-found';
      }
      if (accounts.length > 1) {
        return 'ambiguous';
      }
      const [account] = accounts;
      if (account.uid === ownerUid) {
        return 'self';
      }
      if (this.links().some((link) => link.uid === account.uid)) {
        return 'already-linked';
      }
      if (this.links().length >= MAX_LINKED_USERS) {
        return 'limit-reached';
      }
      const person: LinkedUser = {
        uid: account.uid,
        name: account.displayName.slice(0, 100) || account.uid,
        permission,
        accepted: false,
      };
      await this.backend.addLink(ownerUid, this.authService.displayName(), person);
      return person;
    } catch (error) {
      this.errorReporter.report(error);
      return 'failed';
    }
  }

  /** Starts receiving the owner's new lists. */
  acceptInvitation(ownerUid: string): Promise<boolean> {
    return this.answerInvitation(ownerUid, (uid) => this.backend.acceptInvitation(ownerUid, uid));
  }

  /** Stops receiving the owner's new lists (pending or accepted); lists already shared stay. */
  declineInvitation(ownerUid: string): Promise<boolean> {
    return this.answerInvitation(ownerUid, (uid) => this.backend.declineInvitation(ownerUid, uid));
  }

  private async answerInvitation(ownerUid: string, write: (uid: string) => Promise<void>): Promise<boolean> {
    const uid = this.authService.uid();
    if (!uid || uid === ownerUid) {
      return false;
    }
    try {
      await write(uid);
      return true;
    } catch (error) {
      this.errorReporter.report(error);
      return false;
    }
  }

  /** Removes the link and the person's access to my lists that were shared with them automatically. */
  async unlink(uid: string): Promise<boolean> {
    const ownerUid = this.authService.uid();
    if (!ownerUid) {
      return false;
    }
    const listIds = this.listsStore
      .lists()
      .filter((list) => list.ownerId === ownerUid && list.autoSharedIds.includes(uid))
      .map((list) => list.id);
    try {
      await this.backend.removeLink(ownerUid, uid, listIds);
      return true;
    } catch (error) {
      this.errorReporter.report(error);
      return false;
    }
  }
}
