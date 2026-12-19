import {
  computed,
  effect,
  EnvironmentProviders,
  inject,
  provideEnvironmentInitializer,
  untracked,
} from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { LINKED_USERS_BACKEND } from './linked-users.backend';

/**
 * Keeps the signed-in account in the user directory, so other people can
 * link it by name or e-mail. Runs once per account per app start; a failure
 * only means the account isn't findable yet, so it is logged, not alerted.
 */
export function provideUserDirectoryRegistration(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const authService = inject(AuthService);
    const backend = inject(LINKED_USERS_BACKEND);
    const uid = computed(() => authService.uid());
    effect(() => {
      if (!uid()) {
        return;
      }
      const user = untracked(authService.user);
      if (user) {
        backend.register(user).catch((error) => console.error('[UserDirectory]', error));
      }
    });
  });
}
