import { computed, inject, signal, Service } from '@angular/core';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { FIREBASE_AUTH } from '../firebase/firebase.providers';

const FALLBACK_DISPLAY_NAME = 'Listify';

/** The name other members of a shared list see; 1-100 chars as firestore.rules requires. */
export function toDisplayName(user: Pick<User, 'displayName' | 'email'> | null | undefined): string {
  return (user?.displayName || user?.email || FALLBACK_DISPLAY_NAME).slice(0, 100);
}

const USER_CANCELLED_CODES = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

function isUserCancelledSignIn(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && USER_CANCELLED_CODES.includes(code);
}

@Service()
export class AuthService {
  private readonly auth = inject(FIREBASE_AUTH);
  private readonly currentUser = signal<User | null | undefined>(undefined);

  readonly user = this.currentUser.asReadonly();
  readonly uid = computed(() => this.user()?.uid ?? null);
  readonly displayName = computed(() => toDisplayName(this.user()));

  constructor() {
    onAuthStateChanged(this.auth, (user) => this.currentUser.set(user));
  }

  async signInWithGoogle(): Promise<void> {
    try {
      await signInWithPopup(this.auth, new GoogleAuthProvider());
    } catch (error) {
      // User closed the popup — the sign-in screen just stays visible for
      // another attempt. Anything else (e.g. `auth/unauthorized-domain`,
      // `auth/popup-blocked`) is logged so a broken login is diagnosable.
      if (!isUserCancelledSignIn(error)) {
        console.error('[Auth] Sign-in failed', error);
      }
    }
  }

  async signOut(): Promise<void> {
    await signOut(this.auth);
  }
}
