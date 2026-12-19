import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { vi } from 'vitest';
import { AuthService } from '../../../core/auth/auth.service';
import { FIRESTORE } from '../../../core/firebase/firebase.providers';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';
import { createFakeAuthService } from '../../../testing/fake-auth-service';
import {
  createEmulatorUser,
  disposeEmulatorUser,
  errorCode,
  isFirestoreEmulatorReachable,
  shoppingListDoc,
  type EmulatorUser,
} from '../../../testing/firebase-emulator';
import { ShoppingListSharingService } from './shopping-list-sharing.service';

const emulatorAvailable = await isFirestoreEmulatorReachable();

describe.skipIf(!emulatorAvailable)('ShoppingListSharingService (Firestore emulator)', () => {
  let owner: EmulatorUser;
  let member: EmulatorUser;

  beforeAll(async () => {
    owner = await createEmulatorUser('Owner');
    member = await createEmulatorUser('Member');
  });

  afterAll(async () => {
    await disposeEmulatorUser(owner);
    await disposeEmulatorUser(member);
  });

  beforeEach(() => {
    vi.spyOn(TestBed.inject(ConfirmDialogService), 'alert').mockResolvedValue();
  });

  /** A service instance acting as `user` (own Firestore client + auth). */
  function sharingAs(user: EmulatorUser): ShoppingListSharingService {
    const auth = createFakeAuthService(user.uid);
    auth.setUser(user.user);
    const injector = createEnvironmentInjector(
      [
        { provide: FIRESTORE, useValue: user.firestore },
        { provide: AuthService, useValue: auth },
        ShoppingListSharingService,
      ],
      TestBed.inject(EnvironmentInjector),
    );
    return injector.get(ShoppingListSharingService);
  }

  async function createList(): Promise<string> {
    const data = shoppingListDoc(owner);
    await setDoc(doc(owner.firestore, 'shoppingLists', data.id), data);
    return data.id;
  }

  function tokenOf(link: string | null): string {
    return link!.split('/').pop()!;
  }

  it('creates the invite link once and returns the same link afterwards', async () => {
    const listId = await createList();
    const sharing = sharingAs(owner);

    const first = await sharing.getInviteLink(listId);
    const second = await sharing.getInviteLink(listId);

    expect(first).toContain(`/lists/join/${listId}/`);
    expect(second).toBe(first);
  });

  it('joins with a valid link, then reports already-member', async () => {
    const listId = await createList();
    const link = await sharingAs(owner).getInviteLink(listId);
    const memberSharing = sharingAs(member);

    expect(await memberSharing.join(listId, tokenOf(link))).toBe('joined');
    expect(await memberSharing.join(listId, tokenOf(link))).toBe('already-member');
    const list = await getDoc(doc(member.firestore, 'shoppingLists', listId));
    expect(list.data()?.['memberNames'][member.uid]).toBe('Member');
  });

  it('reports already-member when the owner opens their own link', async () => {
    const listId = await createList();
    const sharing = sharingAs(owner);
    const link = await sharing.getInviteLink(listId);

    expect(await sharing.join(listId, tokenOf(link))).toBe('already-member');
  });

  it('reports invalid-link for a wrong token, a regenerated token, and a missing list', async () => {
    const listId = await createList();
    const ownerSharing = sharingAs(owner);
    const oldLink = await ownerSharing.getInviteLink(listId);
    const newLink = await ownerSharing.regenerateInviteLink(listId);
    const memberSharing = sharingAs(member);

    expect(newLink).not.toBe(oldLink);
    expect(await memberSharing.join(listId, 'not-a-real-token-not-a-real-token')).toBe('invalid-link');
    expect(await memberSharing.join(listId, tokenOf(oldLink))).toBe('invalid-link');
    expect(await memberSharing.join(crypto.randomUUID(), tokenOf(newLink))).toBe('invalid-link');
  });

  it('lets a member leave', async () => {
    const listId = await createList();
    const link = await sharingAs(owner).getInviteLink(listId);
    const memberSharing = sharingAs(member);
    await memberSharing.join(listId, tokenOf(link));

    expect(await memberSharing.leave(listId)).toBe(true);
    expect(await errorCode(getDoc(doc(member.firestore, 'shoppingLists', listId)))).toBe('permission-denied');
  });

  it('removes a member; without revoking, the old link still lets them back in', async () => {
    const listId = await createList();
    const ownerSharing = sharingAs(owner);
    const link = await ownerSharing.getInviteLink(listId);
    const memberSharing = sharingAs(member);
    await memberSharing.join(listId, tokenOf(link));

    expect(await ownerSharing.removeMember(listId, member.uid, false)).toBe(true);
    expect(await memberSharing.join(listId, tokenOf(link))).toBe('joined');
  });

  it('removes a member and revokes the link so the old link stops working', async () => {
    const listId = await createList();
    const ownerSharing = sharingAs(owner);
    const link = await ownerSharing.getInviteLink(listId);
    const memberSharing = sharingAs(member);
    await memberSharing.join(listId, tokenOf(link));

    expect(await ownerSharing.removeMember(listId, member.uid, true)).toBe(true);
    expect(await memberSharing.join(listId, tokenOf(link))).toBe('invalid-link');
    expect(await ownerSharing.getInviteLink(listId)).not.toBe(link);
  });

  describe('per-list permission', () => {
    /** A list created by the owner and shared automatically with the linked member. */
    async function autoSharedList(permission: 'edit' | 'read'): Promise<string> {
      await setDoc(doc(owner.firestore, 'userLinks', owner.uid), {
        ownerName: 'Owner',
        links: { [member.uid]: { name: 'Member', permission } },
        linkedIds: [member.uid],
        acceptedIds: [],
      });
      await updateDoc(doc(member.firestore, 'userLinks', owner.uid), { acceptedIds: [member.uid] });
      const data = shoppingListDoc(owner, {
        memberIds: [owner.uid, member.uid],
        memberNames: { [owner.uid]: 'Owner', [member.uid]: 'Member' },
        autoSharedIds: [member.uid],
        readOnlyIds: permission === 'read' ? [member.uid] : [],
      });
      await setDoc(doc(owner.firestore, 'shoppingLists', data.id), data);
      return data.id;
    }

    function memberWritesItem(listId: string): Promise<string | null> {
      return errorCode(
        updateDoc(doc(member.firestore, 'shoppingLists', listId), {
          'items.item-a': {
            id: 'item-a',
            productName: 'Milk',
            unitLabel: 'l',
            categoryName: 'Dairy',
            quantity: 1,
            purchased: false,
          },
        }),
      );
    }

    it('switches a member to view-only and back on one list only', async () => {
      const listId = await autoSharedList('edit');
      const otherListId = await autoSharedList('edit');
      const sharing = sharingAs(owner);

      expect(await sharing.setPermission(listId, member.uid, 'read')).toBe(true);
      expect(await memberWritesItem(listId)).toBe('permission-denied');
      expect(await memberWritesItem(otherListId)).toBeNull();

      expect(await sharing.setPermission(listId, member.uid, 'edit')).toBe(true);
      expect(await memberWritesItem(listId)).toBeNull();
    });

    it('lets a view-only member leave', async () => {
      const listId = await autoSharedList('read');

      expect(await sharingAs(member).leave(listId)).toBe(true);
    });

    it('removes a view-only member together with their permission entries', async () => {
      const listId = await autoSharedList('read');

      expect(await sharingAs(owner).removeMember(listId, member.uid, false)).toBe(true);
      const data = (await getDoc(doc(owner.firestore, 'shoppingLists', listId))).data();
      expect(data?.['readOnlyIds']).toEqual([]);
      expect(data?.['autoSharedIds']).toEqual([]);
    });
  });
});
