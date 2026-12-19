import { signal } from '@angular/core';
import {
  DirectoryAccount,
  LinkedUser,
} from '../features/linked-users/data/linked-user.model';
import { LinkedUsersBackend } from '../features/linked-users/data/linked-users.backend';

export interface FakeLinkedUsersBackend extends LinkedUsersBackend {
  setLinks(links: readonly LinkedUser[]): void;
}

/** In-memory backend: `directory` maps directory keys to the accounts registered under them. */
export function createFakeLinkedUsersBackend(
  directory: Record<string, DirectoryAccount[]> = {},
  initialLinks: readonly LinkedUser[] = [],
): FakeLinkedUsersBackend {
  const links = signal<readonly LinkedUser[]>(initialLinks);
  return {
    links: links.asReadonly(),
    setLinks: (next) => links.set(next),
    findAccounts: (key) => Promise.resolve(directory[key] ?? []),
    addLink: (_owner, user) => {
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
