import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { User } from 'firebase/auth';
import { AuthService } from '../../../core/auth/auth.service';
import { FIRESTORE } from '../../../core/firebase/firebase.providers';
import { createFakeAuthService } from '../../../testing/fake-auth-service';
import {
  createEmulatorUser,
  disposeEmulatorUser,
  isFirestoreEmulatorReachable,
  verifyEmulatorUserEmail,
  type EmulatorUser,
} from '../../../testing/firebase-emulator';
import { directoryKey } from './linked-user.model';
import {
  createFirestoreLinkedUsersBackend,
  LINKED_USERS_BACKEND,
  LinkedUsersBackend,
} from './linked-users.backend';

const emulatorAvailable = await isFirestoreEmulatorReachable();

describe.skipIf(!emulatorAvailable)('Firestore LinkedUsersBackend (emulator)', () => {
  let anna: EmulatorUser;
  let searcher: EmulatorUser;

  beforeAll(async () => {
    anna = await createEmulatorUser(`Anna ${crypto.randomUUID().slice(0, 8)}`);
    searcher = await createEmulatorUser('Searcher');
    await verifyEmulatorUserEmail(anna);
  });

  afterAll(async () => {
    await disposeEmulatorUser(anna);
    await disposeEmulatorUser(searcher);
  });

  // Destroyed after each test so the links listener stops before users sign out.
  let injectors: EnvironmentInjector[] = [];

  afterEach(() => {
    injectors.forEach((injector) => injector.destroy());
    injectors = [];
  });

  function backendAs(user: EmulatorUser): LinkedUsersBackend {
    const auth = createFakeAuthService(user.uid);
    auth.setUser(user.user);
    const injector = createEnvironmentInjector(
      [
        { provide: FIRESTORE, useValue: user.firestore },
        { provide: AuthService, useValue: auth },
        { provide: LINKED_USERS_BACKEND, useFactory: createFirestoreLinkedUsersBackend },
      ],
      TestBed.inject(EnvironmentInjector),
    );
    injectors.push(injector);
    return injector.get(LINKED_USERS_BACKEND);
  }

  it('registers the signed-in account so others find it by e-mail and by name', async () => {
    await backendAs(anna).register(anna.user);
    const search = backendAs(searcher);
    const expected = [{ uid: anna.uid, displayName: anna.user.displayName }];

    expect(await search.findAccounts(directoryKey(anna.user.email!.toUpperCase())!)).toEqual(expected);
    expect(await search.findAccounts(directoryKey(anna.user.displayName!)!)).toEqual(expected);
  });

  it('registers under the names in the ID token even when the profile name is newer', async () => {
    const claims = (await anna.user.getIdTokenResult()).claims;
    const stale = {
      uid: anna.uid,
      email: anna.user.email,
      displayName: 'Renamed Locally',
      getIdTokenResult: () => anna.user.getIdTokenResult(),
    } as unknown as User;

    await backendAs(anna).register(stale);

    const found = await backendAs(searcher).findAccounts(directoryKey(String(claims['name']))!);
    expect(found.map((account) => account.uid)).toEqual([anna.uid]);
  });

  it('writes nothing for an account without a verified e-mail', async () => {
    await expect(backendAs(searcher).register(searcher.user)).resolves.toBeUndefined();

    expect(await backendAs(anna).findAccounts(directoryKey(searcher.user.email!)!)).toEqual([]);
  });

  it('adds a pending link the person can see, accept, and the owner then remove', async () => {
    const owner = backendAs(searcher);
    const invited = backendAs(anna);
    expect(owner.loaded()).toBe(false);
    TestBed.tick();
    await vi.waitFor(() => expect(owner.loaded()).toBe(true));

    await owner.addLink(searcher.uid, 'Searcher', { uid: anna.uid, name: 'Anna', permission: 'read', accepted: false });
    await vi.waitFor(() =>
      expect(owner.links()).toEqual([{ uid: anna.uid, name: 'Anna', permission: 'read', accepted: false }]),
    );
    await vi.waitFor(() =>
      expect(invited.invitations()).toEqual([
        { ownerUid: searcher.uid, ownerName: 'Searcher', permission: 'read', accepted: false },
      ]),
    );

    await invited.acceptInvitation(searcher.uid, anna.uid);
    await vi.waitFor(() => expect(owner.links()[0]?.accepted).toBe(true));

    await owner.removeLink(searcher.uid, anna.uid, []);
    await vi.waitFor(() => expect(owner.links()).toEqual([]));
    await vi.waitFor(() => expect(invited.invitations()).toEqual([]));
  });

  it('lets the invited person decline, which removes the link', async () => {
    const owner = backendAs(searcher);
    const invited = backendAs(anna);
    TestBed.tick();
    await owner.addLink(searcher.uid, 'Searcher', { uid: anna.uid, name: 'Anna', permission: 'edit', accepted: false });

    await invited.declineInvitation(searcher.uid, anna.uid);

    await vi.waitFor(() => expect(owner.links()).toEqual([]));
  });
});
