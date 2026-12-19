import {
  computed,
  effect,
  EnvironmentProviders,
  inject,
  Injector,
  provideEnvironmentInitializer,
  untracked,
} from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { FirestoreErrorReporter } from '../../../core/storage/firestore-error-reporter';

/**
 * Keeps the signed-in account in the user directory, so other people can
 * link it by name or e-mail. Runs once per account per app start; a failure
 * is reported, since otherwise nobody could link this account.
 * The backend is imported lazily to keep Firestore queries out of the
 * initial bundle.
 */
export function provideUserDirectoryRegistration(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const authService = inject(AuthService);
    const injector = inject(Injector);
    const uid = computed(() => authService.uid());
    effect(() => {
      if (!uid()) {
        return;
      }
      const user = untracked(authService.user);
      if (user) {
        import('./linked-users.backend')
          .then(({ LINKED_USERS_BACKEND }) => injector.get(LINKED_USERS_BACKEND).register(user))
          .catch((error) => injector.get(FirestoreErrorReporter).report(error));
      }
    });
  });
}
