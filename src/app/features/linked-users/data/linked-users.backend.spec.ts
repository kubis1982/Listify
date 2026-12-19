import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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

  it('adds and removes a link', async () => {
    const backend = backendAs(searcher);
    TestBed.tick();

    await backend.addLink(searcher.uid, { uid: anna.uid, name: 'Anna', permission: 'read' });
    await vi.waitFor(() => expect(backend.links()).toEqual([{ uid: anna.uid, name: 'Anna', permission: 'read' }]));

    await backend.removeLink(searcher.uid, anna.uid, []);
    await vi.waitFor(() => expect(backend.links()).toEqual([]));
  });
});
