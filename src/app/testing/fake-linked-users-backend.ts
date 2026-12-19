import { signal } from '@angular/core';
import {
  DirectoryAccount,
  LinkedUser,
  LinkInvitation,
} from '../features/linked-users/data/linked-user.model';
import { LinkedUsersBackend } from '../features/linked-users/data/linked-users.backend';

export interface FakeLinkedUsersBackend extends LinkedUsersBackend {
  setLinks(links: readonly LinkedUser[]): void;
  setLoaded(loaded: boolean): void;
  setInvitations(invitations: readonly LinkInvitation[]): void;
}

/** In-memory backend: `directory` maps directory keys to the accounts registered under them. */
export function createFakeLinkedUsersBackend(
  directory: Record<string, DirectoryAccount[]> = {},
  initialLinks: readonly LinkedUser[] = [],
): FakeLinkedUsersBackend {
  const links = signal<readonly LinkedUser[]>(initialLinks);
  const loaded = signal(true);
  const invitations = signal<readonly LinkInvitation[]>([]);
  return {
    invitations: invitations.asReadonly(),
    setInvitations: (next) => invitations.set(next),
    acceptInvitation: (ownerUid) => {
      invitations.update((all) =>
        all.map((invitation) => (invitation.ownerUid === ownerUid ? { ...invitation, accepted: true } : invitation)),
      );
      return Promise.resolve();
    },
    declineInvitation: (ownerUid) => {
      invitations.update((all) => all.filter((invitation) => invitation.ownerUid !== ownerUid));
      return Promise.resolve();
    },
    links: links.asReadonly(),
    loaded: loaded.asReadonly(),
    setLoaded: (value) => loaded.set(value),
    setLinks: (next) => links.set(next),
    findAccounts: (key) => Promise.resolve(directory[key] ?? []),
    addLink: (_owner, _ownerName, user) => {
      links.update((all) => [...all.filter((link) => link.uid !== user.uid), user]);
      return Promise.resolve();
    },
    register: () => Promise.resolve(),
    removeLink: (_owner, uid) => {
      links.update((all) => all.filter((link) => link.uid !== uid));
      return Promise.resolve();
    },
  };
}
