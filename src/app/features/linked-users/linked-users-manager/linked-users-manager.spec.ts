import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';
import { createFakeAuthService } from '../../../testing/fake-auth-service';
import {
  createFakeLinkedUsersBackend,
  FakeLinkedUsersBackend,
} from '../../../testing/fake-linked-users-backend';
import { provideFakeShoppingListsStore } from '../../../testing/in-memory-shopping-lists-store';
import { LINKED_USERS_BACKEND } from '../data/linked-users.backend';
import { LinkedUsersService } from '../data/linked-users.service';
import { LinkedUsersManager } from './linked-users-manager';

describe('LinkedUsersManager', () => {
  let backend: FakeLinkedUsersBackend;

  beforeEach(() => {
    backend = createFakeLinkedUsersBackend({
      'email:ania@example.com': [{ uid: 'ania-uid', displayName: 'Ania' }],
    });
    TestBed.configureTestingModule({
      imports: [LinkedUsersManager],
      providers: [
        provideFakeShoppingListsStore(),
        { provide: AuthService, useValue: createFakeAuthService() },
        { provide: LINKED_USERS_BACKEND, useValue: backend },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  async function render() {
    const fixture = TestBed.createComponent(LinkedUsersManager);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  async function submit(root: HTMLElement, query: string, permissionLabel?: string): Promise<void> {
    const input = root.querySelector<HTMLInputElement>('#linked-person-query')!;
    input.value = query;
    input.dispatchEvent(new Event('input'));
    if (permissionLabel) {
      const radio = Array.from(root.querySelectorAll<HTMLLabelElement>('fieldset label')).find(
        (label) => label.textContent?.trim() === permissionLabel,
      )!;
      radio.querySelector('input')!.click();
    }
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('shows an empty state when nobody is linked', async () => {
    const root = await render();

    expect(root.textContent).toContain('No linked people yet');
  });

  it('links a person by e-mail with edit access by default and lists them', async () => {
    const link = vi.spyOn(TestBed.inject(LinkedUsersService), 'link');
    const root = await render();

    await submit(root, 'ania@example.com');

    expect(link).toHaveBeenCalledWith('ania@example.com', 'edit');
    expect(root.querySelector('[role="status"]')!.textContent).toContain('Ania');
    const row = root.querySelector('.list-card')!;
    expect(row.textContent).toContain('Ania');
    expect(row.textContent).toContain('Can edit');
    expect(row.textContent).toContain('Waiting for acceptance');
    expect(root.querySelector<HTMLInputElement>('#linked-person-query')!.value).toBe('');
  });

  it('links with view-only access when chosen', async () => {
    const root = await render();

    await submit(root, 'ania@example.com', 'View only');

    expect(backend.links()).toEqual([{ uid: 'ania-uid', name: 'Ania', permission: 'read', accepted: false }]);
    expect(root.querySelector('.list-card')!.textContent).toContain('View only');
  });

  it('says the person was not found and links nobody', async () => {
    const root = await render();

    await submit(root, 'nobody@example.com');

    expect(root.querySelector('[role="alert"]')!.textContent).toContain('No one with this name or e-mail');
    expect(backend.links()).toEqual([]);
  });

  it('asks for a name or e-mail when the field is empty', async () => {
    const link = vi.spyOn(TestBed.inject(LinkedUsersService), 'link');
    const root = await render();

    await submit(root, '  ');

    expect(link).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Enter a name or e-mail.');
  });

  it('removes a link after confirmation', async () => {
    backend.setLinks([{ uid: 'ania-uid', name: 'Ania', permission: 'edit', accepted: true }]);
    vi.spyOn(TestBed.inject(ConfirmDialogService), 'confirm').mockResolvedValue(true);
    const unlink = vi.spyOn(TestBed.inject(LinkedUsersService), 'unlink');
    const root = await render();

    root.querySelector<HTMLButtonElement>('button[aria-label="Remove link with Ania"]')!.click();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(unlink).toHaveBeenCalledWith('ania-uid');
    expect(root.querySelector('.list-card')).toBeNull();
  });

  describe('invitations from other people', () => {
    beforeEach(() => {
      backend.setInvitations([{ ownerUid: 'jan-uid', ownerName: 'Jan', permission: 'read', accepted: false }]);
    });

    function invitation(root: HTMLElement): HTMLElement {
      return root.querySelector<HTMLElement>('[data-invitation-owner="jan-uid"]')!;
    }

    it('shows who invites me and with which access', async () => {
      const root = await render();

      expect(invitation(root).textContent).toContain('Jan');
      expect(invitation(root).textContent).toContain('View only');
    });

    it('accepts an invitation', async () => {
      const root = await render();

      invitation(root).querySelector<HTMLButtonElement>('button[aria-label="Accept invitation from Jan"]')!.click();
      await TestBed.inject(ApplicationRef).whenStable();

      expect(backend.invitations()[0].accepted).toBe(true);
      expect(invitation(root).textContent).toContain('You get new lists from Jan');
    });

    it('declines an invitation after confirmation', async () => {
      vi.spyOn(TestBed.inject(ConfirmDialogService), 'confirm').mockResolvedValue(true);
      const root = await render();

      invitation(root).querySelector<HTMLButtonElement>('button[aria-label="Decline invitation from Jan"]')!.click();
      await TestBed.inject(ApplicationRef).whenStable();

      expect(backend.invitations()).toEqual([]);
      expect(invitation(root)).toBeNull();
    });
  });
});
