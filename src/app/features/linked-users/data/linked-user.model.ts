import { ListPermission } from '../../shopping-lists/data/shopping-list.model';

/** A person whose every new list of mine is shared with them automatically. */
export interface LinkedUser {
  readonly uid: string;
  readonly name: string;
  /** Default permission on lists shared automatically; changeable per list afterwards. */
  readonly permission: ListPermission;
  /** Only people who accepted the link get new lists. */
  readonly accepted: boolean;
}

/** Someone else's link to the signed-in user, waiting for or past acceptance. */
export interface LinkInvitation {
  readonly ownerUid: string;
  readonly ownerName: string;
  readonly permission: ListPermission;
  readonly accepted: boolean;
}

/** An account found in the user directory by exact name or e-mail. */
export interface DirectoryAccount {
  readonly uid: string;
  readonly displayName: string;
}

/**
 * Directory document id for a lookup: e-mails and names live in separate key
 * spaces, matched exactly but case-insensitively. Returns null when nothing
 * usable is left after trimming, or the text can't be a document id.
 */
export function directoryKey(query: string): string | null {
  const text = query.trim().toLowerCase();
  if (!text || text.includes('/')) {
    return null;
  }
  return text.includes('@') ? emailDirectoryKey(text) : nameDirectoryKey(text);
}

export function emailDirectoryKey(email: string): string {
  return `email:${email.toLowerCase()}`;
}

/** Not trimmed: firestore.rules compares it with the auth token's `name` lowercased as-is. */
export function nameDirectoryKey(name: string): string {
  return `name:${name.toLowerCase()}`;
}
