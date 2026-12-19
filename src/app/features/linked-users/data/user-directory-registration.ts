import {
  effect,
  EnvironmentProviders,
  inject,
  Injector,
  provideEnvironmentInitializer,
  untracked,
} from '@angular/core';
import type { User } from 'firebase/auth';
import { AuthService } from '../../../core/auth/auth.service';

const REGISTERED_KEY = 'listify.directoryRegistration';

/**
 * Keeps the signed-in account in the user directory, so other people can
 * link it by name or e-mail. Writes only when this device hasn't registered
 * the same uid, e-mail and name yet; a failure is reported, since otherwise
 * nobody could link this account. The backend and the error alert are
 * imported lazily to keep Firestore queries and dialogs out of the initial
 * bundle.
 */
export function provideUserDirectoryRegistration(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const authService = inject(AuthService);
    const injector = inject(Injector);
    effect(() => {
      if (!authService.uid()) {
        return;
      }
      const user = untracked(authService.user);
      if (!user) {
        return;
      }
      const fingerprint = registrationFingerprint(user);
      if (readRegistered() === fingerprint) {
        return;
      }
      import('./linked-users.backend')
        .then(({ LINKED_USERS_BACKEND }) => injector.get(LINKED_USERS_BACKEND).register(user))
        .then(() => writeRegistered(fingerprint))
        .catch((error) =>
          import('../../../core/storage/firestore-error-reporter').then(({ FirestoreErrorReporter }) =>
            injector.get(FirestoreErrorReporter).report(error),
          ),
        );
    });
  });
}

function registrationFingerprint(user: Pick<User, 'uid' | 'email' | 'displayName'>): string {
  return JSON.stringify([user.uid, user.email ?? '', user.displayName ?? '']);
}

function readRegistered(): string | null {
  try {
    return localStorage.getItem(REGISTERED_KEY);
  } catch {
    return null;
  }
}

function writeRegistered(fingerprint: string): void {
  try {
    localStorage.setItem(REGISTERED_KEY, fingerprint);
  } catch {
    // Storage unavailable: the account is just registered again next time.
  }
}
