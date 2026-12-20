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
  arrayUnion,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { AuthService } from '../../../core/auth/auth.service';
import { FIRESTORE } from '../../../core/firebase/firebase.providers';
import { FIRESTORE_ON_SNAPSHOT } from '../../../core/storage/firestore-collection';
import { FirestoreErrorReporter } from '../../../core/storage/firestore-error-reporter';
import { ListPermission } from '../../shopping-lists/data/shopping-list.model';
import type { User } from 'firebase/auth';
import {
  DirectoryAccount,
  emailDirectoryKey,
  LinkedUser,
  LinkInvitation,
  nameDirectoryKey,
} from './linked-user.model';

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
  /** False until the signed-in user's links have been read (or failed to). */
  readonly loaded: Signal<boolean>;
  /** Other people's links to the signed-in user. */
  readonly invitations: Signal<readonly LinkInvitation[]>;
  findAccounts(directoryKey: string): Promise<DirectoryAccount[]>;
  /** Adds a pending link; `ownerName` is what the invited person sees. */
  addLink(ownerUid: string, ownerName: string, user: LinkedUser): Promise<void>;
  /** Drops the link and, in the same batch, the person's membership of `listIds`. */
  removeLink(ownerUid: string, uid: string, listIds: readonly string[]): Promise<void>;
  acceptInvitation(ownerUid: string, uid: string): Promise<void>;
  /** Removes the signed-in user from the owner's links. */
  declineInvitation(ownerUid: string, uid: string): Promise<void>;
  /**
   * Makes the account findable by the verified e-mail and name in its ID
   * token. Each key is written separately; rejects if any write failed.
   */
  register(user: DirectoryUser): Promise<void>;
}

export type DirectoryUser = Pick<User, 'uid' | 'getIdTokenResult'>;

export function createFirestoreLinkedUsersBackend(): LinkedUsersBackend {
  const firestore = inject(FIRESTORE);
  const authService = inject(AuthService);
  const errorReporter = inject(FirestoreErrorReporter);
  const subscribe = inject(FIRESTORE_ON_SNAPSHOT);
  const links = signal<readonly LinkedUser[]>([]);
  const loaded = signal(false);
  const invitations = signal<readonly LinkInvitation[]>([]);
  const linksRef = (ownerUid: string) => doc(firestore, 'userLinks', ownerUid);

  effect((onCleanup) => {
    const uid = authService.uid();
    links.set([]);
    loaded.set(false);
    if (!uid) {
      return;
    }
    onCleanup(
      subscribe(
        linksRef(uid),
        (snapshot) => {
          links.set(linksFromFirestore(snapshot.data()));
          loaded.set(true);
        },
        (error) => {
          // Creating lists shouldn't stay blocked; the alert tells the user why.
          loaded.set(true);
          errorReporter.report(error);
        },
      ),
    );
  });

  effect((onCleanup) => {
    const uid = authService.uid();
    invitations.set([]);
    if (!uid) {
      return;
    }
    onCleanup(
      subscribe(
        query(collection(firestore, 'userLinks'), where('linkedIds', 'array-contains', uid)),
        (snapshot) => invitations.set(snapshot.docs.map((d) => invitationFromFirestore(d.id, d.data(), uid))),
        (error) => errorReporter.report(error),
      ),
    );
  });

  return {
    links: links.asReadonly(),
    loaded: loaded.asReadonly(),
    invitations: invitations.asReadonly(),
    async findAccounts(directoryKey) {
      const snapshot = await getDocs(
        query(collection(firestore, 'userDirectory', directoryKey, 'accounts'), limit(DIRECTORY_LOOKUP_LIMIT)),
      );
      return snapshot.docs.map((d) => ({ uid: d.id, displayName: String(d.data()['displayName'] ?? '') }));
    },
    addLink(ownerUid, ownerName, { uid, name, permission }) {
      return setDoc(
        linksRef(ownerUid),
        { ownerName: ownerName.slice(0, 100), links: { [uid]: { name, permission } }, linkedIds: arrayUnion(uid) },
        { merge: true },
      );
    },
    acceptInvitation(ownerUid, uid) {
      return updateDoc(linksRef(ownerUid), { acceptedIds: arrayUnion(uid) });
    },
    declineInvitation(ownerUid, uid) {
      return updateDoc(linksRef(ownerUid), {
        [`links.${uid}`]: deleteField(),
        linkedIds: arrayRemove(uid),
        acceptedIds: arrayRemove(uid),
      });
    },
    removeLink(ownerUid, uid, listIds) {
      const batch = writeBatch(firestore);
      batch.update(linksRef(ownerUid), {
        [`links.${uid}`]: deleteField(),
        linkedIds: arrayRemove(uid),
        acceptedIds: arrayRemove(uid),
      });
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
    register: (user) =>
      registerDirectoryAccount(user, (key, displayName) =>
        setDoc(doc(firestore, 'userDirectory', key, 'accounts', user.uid), { displayName }),
      ),
  };
}

/**
 * Writes the account under its verified e-mail and, best effort, its name.
 * The e-mail key is what linking needs; the name key can be refused by the
 * rules (they lowercase the token's name server-side, which may differ from
 * `toLowerCase()` for non-ASCII names), and that must not fail registration.
 */
export async function registerDirectoryAccount(
  user: DirectoryUser,
  write: (key: string, displayName: string) => Promise<unknown>,
): Promise<void> {
  // Keys come from the token claims the rules compare against, not from
  // the (possibly newer) profile, so they always match.
  const { claims } = await user.getIdTokenResult();
  const email = typeof claims['email'] === 'string' ? claims['email'] : '';
  const name = typeof claims['name'] === 'string' ? claims['name'] : '';
  if (claims['email_verified'] !== true || !email) {
    return;
  }
  const displayName = (name || email).slice(0, 100);
  const nameKey = name ? nameDirectoryKey(name) : '';
  const [emailWrite, nameWrite] = await Promise.allSettled([
    write(emailDirectoryKey(email), displayName),
    // Document ids can't contain '/'; such names just stay unsearchable.
    nameKey && !nameKey.includes('/') ? write(nameKey, displayName) : Promise.resolve(),
  ]);
  if (emailWrite.status === 'rejected') {
    throw emailWrite.reason;
  }
  if (nameWrite.status === 'rejected') {
    console.warn('[Directory] Could not register the account under its name', nameWrite.reason);
  }
}

type StoredLink = { name?: unknown; permission?: unknown } | undefined;

function permissionOf(link: StoredLink): ListPermission {
  return link?.permission === 'read' ? 'read' : 'edit';
}

function acceptedIdsOf(data: DocumentData | undefined): string[] {
  const ids = data?.['acceptedIds'];
  return Array.isArray(ids) ? ids : [];
}

function invitationFromFirestore(ownerUid: string, data: DocumentData, uid: string): LinkInvitation {
  const link = (data['links'] ?? {})[uid] as StoredLink;
  return {
    ownerUid,
    ownerName: typeof data['ownerName'] === 'string' ? data['ownerName'] : ownerUid,
    permission: permissionOf(link),
    accepted: acceptedIdsOf(data).includes(uid),
  };
}

function linksFromFirestore(data: DocumentData | undefined): LinkedUser[] {
  const stored = (data?.['links'] ?? {}) as Record<string, StoredLink>;
  const accepted = acceptedIdsOf(data);
  return Object.entries(stored)
    .map(([uid, link]) => ({
      uid,
      name: typeof link?.name === 'string' ? link.name : uid,
      permission: permissionOf(link),
      accepted: accepted.includes(uid),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const LINKED_USERS_BACKEND = new InjectionToken<LinkedUsersBackend>('LINKED_USERS_BACKEND', {
  providedIn: 'root',
  factory: createFirestoreLinkedUsersBackend,
});
