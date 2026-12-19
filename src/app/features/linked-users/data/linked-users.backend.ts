import { effect, inject, InjectionToken, signal, Signal } from '@angular/core';
import {
  arrayRemove,
  collection,
  deleteField,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { AuthService } from '../../../core/auth/auth.service';
import { FIRESTORE } from '../../../core/firebase/firebase.providers';
import { FIRESTORE_ON_SNAPSHOT } from '../../../core/storage/firestore-collection';
import { FirestoreErrorReporter } from '../../../core/storage/firestore-error-reporter';
import type { User } from 'firebase/auth';
import { DirectoryAccount, emailDirectoryKey, LinkedUser, nameDirectoryKey } from './linked-user.model';

/** More than one account is enough to know a name is ambiguous. */
const DIRECTORY_LOOKUP_LIMIT = 5;

/**
 * Storage for linked people and the user directory. Every write shape here
 * is one firestore.rules verifies (see firestore-rules.spec.ts). Writes
 * reject on failure; callers decide how to report.
 */
export interface LinkedUsersBackend {
  /** The signed-in user's linked people, sorted by name. */
  readonly links: Signal<readonly LinkedUser[]>;
  findAccounts(directoryKey: string): Promise<DirectoryAccount[]>;
  addLink(ownerUid: string, user: LinkedUser): Promise<void>;
  /** Drops the link and, in the same batch, the person's membership of `listIds`. */
  removeLink(ownerUid: string, uid: string, listIds: readonly string[]): Promise<void>;
  /** Makes the account findable by its exact e-mail and display name. */
  register(user: DirectoryUser): Promise<void>;
}

export type DirectoryUser = Pick<User, 'uid' | 'email' | 'displayName'>;

export function createFirestoreLinkedUsersBackend(): LinkedUsersBackend {
  const firestore = inject(FIRESTORE);
  const authService = inject(AuthService);
  const errorReporter = inject(FirestoreErrorReporter);
  const subscribe = inject(FIRESTORE_ON_SNAPSHOT);
  const links = signal<readonly LinkedUser[]>([]);
  const linksRef = (ownerUid: string) => doc(firestore, 'userLinks', ownerUid);

  effect((onCleanup) => {
    const uid = authService.uid();
    if (!uid) {
      links.set([]);
      return;
    }
    onCleanup(
      subscribe(
        linksRef(uid),
        (snapshot) => links.set(linksFromFirestore(snapshot.data())),
        (error) => errorReporter.report(error),
      ),
    );
  });

  return {
    links: links.asReadonly(),
    async findAccounts(directoryKey) {
      const snapshot = await getDocs(
        query(collection(firestore, 'userDirectory', directoryKey, 'accounts'), limit(DIRECTORY_LOOKUP_LIMIT)),
      );
      return snapshot.docs.map((d) => ({ uid: d.id, displayName: String(d.data()['displayName'] ?? '') }));
    },
    addLink(ownerUid, { uid, name, permission }) {
      return setDoc(linksRef(ownerUid), { links: { [uid]: { name, permission } } }, { merge: true });
    },
    removeLink(ownerUid, uid, listIds) {
      const batch = writeBatch(firestore);
      batch.update(linksRef(ownerUid), { [`links.${uid}`]: deleteField() });
      for (const listId of listIds) {
        batch.update(doc(firestore, 'shoppingLists', listId), {
          memberIds: arrayRemove(uid),
          [`memberNames.${uid}`]: deleteField(),
          readOnlyIds: arrayRemove(uid),
          autoSharedIds: arrayRemove(uid),
        });
      }
      return batch.commit();
    },
    register({ uid, email, displayName }) {
      const name = displayName?.slice(0, 100);
      const keys = [email && emailDirectoryKey(email), displayName && nameDirectoryKey(displayName)];
      const batch = writeBatch(firestore);
      for (const key of keys) {
        // Document ids can't contain '/'; such names just stay unsearchable.
        if (key && !key.includes('/')) {
          batch.set(doc(firestore, 'userDirectory', key, 'accounts', uid), {
            displayName: name || email,
          });
        }
      }
      return batch.commit();
    },
  };
}

function linksFromFirestore(data: DocumentData | undefined): LinkedUser[] {
  const stored = (data?.['links'] ?? {}) as Record<string, { name?: unknown; permission?: unknown }>;
  return Object.entries(stored)
    .map(([uid, link]) => ({
      uid,
      name: typeof link?.name === 'string' ? link.name : uid,
      permission: link?.permission === 'read' ? ('read' as const) : ('edit' as const),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const LINKED_USERS_BACKEND = new InjectionToken<LinkedUsersBackend>('LINKED_USERS_BACKEND', {
  providedIn: 'root',
  factory: createFirestoreLinkedUsersBackend,
});
