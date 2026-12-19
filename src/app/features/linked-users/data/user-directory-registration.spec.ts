import { TestBed } from '@angular/core/testing';
import type { User } from 'firebase/auth';
import { AuthService } from '../../../core/auth/auth.service';
import { FirestoreErrorReporter } from '../../../core/storage/firestore-error-reporter';
import { createFakeAuthService } from '../../../testing/fake-auth-service';
import { createFakeLinkedUsersBackend } from '../../../testing/fake-linked-users-backend';
import { LINKED_USERS_BACKEND } from './linked-users.backend';
import { provideUserDirectoryRegistration } from './user-directory-registration';

describe('provideUserDirectoryRegistration', () => {
  beforeEach(() => localStorage.clear());

  it('registers each account that signs in, once per account', async () => {
    const auth = createFakeAuthService(null);
    const backend = createFakeLinkedUsersBackend();
    const register = vi.spyOn(backend, 'register');
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LINKED_USERS_BACKEND, useValue: backend },
        provideUserDirectoryRegistration(),
      ],
    });
    TestBed.inject(AuthService);
    TestBed.tick();
    expect(register).not.toHaveBeenCalled();

    const ania = { uid: 'ania-uid', email: 'ania@example.com', displayName: 'Ania' } as User;
    auth.setUser(ania);
    TestBed.tick();
    auth.setUser({ ...ania } as User);
    TestBed.tick();

    await vi.waitFor(() => expect(register).toHaveBeenCalled());
    expect(register).toHaveBeenCalledTimes(1);
    expect(register).toHaveBeenCalledWith(ania);
  });

  it('tells the user when the registration fails', async () => {
    const auth = createFakeAuthService(null);
    const backend = createFakeLinkedUsersBackend();
    vi.spyOn(backend, 'register').mockRejectedValue(new Error('denied'));
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LINKED_USERS_BACKEND, useValue: backend },
        provideUserDirectoryRegistration(),
      ],
    });
    const report = vi.spyOn(TestBed.inject(FirestoreErrorReporter), 'report').mockImplementation(() => undefined);

    auth.setUser({ uid: 'ania-uid' } as User);
    TestBed.tick();

    await vi.waitFor(() => expect(report).toHaveBeenCalled());
  });

  it('skips the write when this account was already registered with the same e-mail and name', async () => {
    const ania = { uid: 'ania-uid', email: 'ania@example.com', displayName: 'Ania' } as User;
    const auth = createFakeAuthService(null);
    const backend = createFakeLinkedUsersBackend();
    const register = vi.spyOn(backend, 'register');
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LINKED_USERS_BACKEND, useValue: backend },
        provideUserDirectoryRegistration(),
      ],
    });
    TestBed.inject(AuthService);

    auth.setUser(ania);
    TestBed.tick();
    await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(localStorage.length).toBe(1));

    auth.setUser(null);
    TestBed.tick();
    auth.setUser({ ...ania } as User);
    TestBed.tick();
    auth.setUser(null);
    TestBed.tick();
    auth.setUser({ ...ania, displayName: 'Ania K.' } as User);
    TestBed.tick();

    await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(2));
    expect(register).toHaveBeenLastCalledWith(expect.objectContaining({ displayName: 'Ania K.' }));
  });
});
