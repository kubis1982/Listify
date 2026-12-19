import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/auth/auth.service';
import { createFakeAuthService } from '../../../testing/fake-auth-service';
import {
  createFakeLinkedUsersBackend,
  FakeLinkedUsersBackend,
} from '../../../testing/fake-linked-users-backend';
import { buildShoppingList, provideFakeShoppingListsStore } from '../../../testing/in-memory-shopping-lists-store';
import { LINKED_USERS_BACKEND } from './linked-users.backend';
import { LinkedUsersService, MAX_LINKED_USERS } from './linked-users.service';

describe('LinkedUsersService', () => {
  let backend: FakeLinkedUsersBackend;

  function setup(lists = [buildShoppingList()]): LinkedUsersService {
    backend = createFakeLinkedUsersBackend({
      'email:ania@example.com': [{ uid: 'ania-uid', displayName: 'Ania' }],
      'name:ania': [{ uid: 'ania-uid', displayName: 'Ania' }],
      'name:jan': [
        { uid: 'jan-1', displayName: 'Jan' },
        { uid: 'jan-2', displayName: 'Jan' },
      ],
      'name:test user': [{ uid: 'test-uid', displayName: 'Test User' }],
    });
    TestBed.configureTestingModule({
      providers: [
        provideFakeShoppingListsStore(lists),
        { provide: AuthService, useValue: createFakeAuthService() },
        { provide: LINKED_USERS_BACKEND, useValue: backend },
      ],
    });
    return TestBed.inject(LinkedUsersService);
  }

  it('links a person found by e-mail with the chosen default permission', async () => {
    const service = setup();

    expect(await service.link('  Ania@Example.com ', 'read')).toEqual({
      status: 'linked',
      person: { uid: 'ania-uid', name: 'Ania', permission: 'read', accepted: false },
    });

    expect(service.links()).toEqual([{ uid: 'ania-uid', name: 'Ania', permission: 'read', accepted: false }]);
  });

  it('links a person found by display name, ignoring case', async () => {
    const service = setup();

    expect((await service.link('ANIA', 'edit')).status).toBe('linked');

    expect(service.links()).toEqual([{ uid: 'ania-uid', name: 'Ania', permission: 'edit', accepted: false }]);
  });

  it('reports an unknown name or e-mail and creates no link', async () => {
    const service = setup();

    expect((await service.link('nobody@example.com', 'edit')).status).toBe('not-found');
    expect((await service.link('Nobody', 'edit')).status).toBe('not-found');

    expect(service.links()).toEqual([]);
  });

  it('treats an empty query as not found without asking the backend', async () => {
    const service = setup();
    const find = vi.spyOn(backend, 'findAccounts');

    expect((await service.link('   ', 'edit')).status).toBe('not-found');
    expect(find).not.toHaveBeenCalled();
  });

  it('asks for the e-mail when several people share the name', async () => {
    const service = setup();

    expect((await service.link('Jan', 'edit')).status).toBe('ambiguous');
    expect(service.links()).toEqual([]);
  });

  it('refuses to link the signed-in user', async () => {
    const service = setup();

    expect((await service.link('Test User', 'edit')).status).toBe('self');
  });

  it('reports a person who is already linked', async () => {
    const service = setup();
    await service.link('ania', 'edit');

    expect((await service.link('ania@example.com', 'read')).status).toBe('already-linked');
    expect(service.links()[0].permission).toBe('edit');
  });

  it('stops at the member limit of a list', async () => {
    const service = setup();
    for (let i = 0; i < MAX_LINKED_USERS; i++) {
      backend.setLinks([...backend.links(), { uid: `u${i}`, name: `U${i}`, permission: 'edit', accepted: false }]);
    }

    expect((await service.link('ania', 'edit')).status).toBe('limit-reached');
  });

  it('reports a failed lookup', async () => {
    const service = setup();
    vi.spyOn(backend, 'findAccounts').mockRejectedValue(new Error('offline'));

    expect((await service.link('ania', 'edit')).status).toBe('failed');
  });

  it('unlinking also removes the person from my lists they got automatically, only those', async () => {
    const auto = buildShoppingList({
      id: 'auto',
      memberIds: ['test-uid', 'ania-uid'],
      autoSharedIds: ['ania-uid'],
    });
    const manual = buildShoppingList({ id: 'manual', memberIds: ['test-uid', 'ania-uid'] });
    const theirs = buildShoppingList({
      id: 'theirs',
      ownerId: 'ania-uid',
      memberIds: ['ania-uid', 'test-uid'],
      autoSharedIds: ['test-uid'],
    });
    const service = setup([auto, manual, theirs]);
    backend.setLinks([{ uid: 'ania-uid', name: 'Ania', permission: 'edit', accepted: true }]);
    const removeLink = vi.spyOn(backend, 'removeLink');

    expect(await service.unlink('ania-uid')).toBe(true);

    expect(removeLink).toHaveBeenCalledWith('test-uid', 'ania-uid', ['auto']);
    expect(service.links()).toEqual([]);
  });

  it('sends my name with a new link so the person knows who invites them', async () => {
    const service = setup();
    const addLink = vi.spyOn(backend, 'addLink');

    await service.link('ania', 'edit');

    expect(addLink).toHaveBeenCalledWith('test-uid', 'Test User', {
      uid: 'ania-uid',
      name: 'Ania',
      permission: 'edit',
      accepted: false,
    });
  });

  it('accepts and declines invitations from other people', async () => {
    const service = setup();
    backend.setInvitations([
      { ownerUid: 'jan-1', ownerName: 'Jan', permission: 'read', accepted: false },
      { ownerUid: 'ola-uid', ownerName: 'Ola', permission: 'edit', accepted: false },
    ]);

    expect(await service.acceptInvitation('jan-1')).toBe(true);
    expect(await service.declineInvitation('ola-uid')).toBe(true);

    expect(service.invitations()).toEqual([
      { ownerUid: 'jan-1', ownerName: 'Jan', permission: 'read', accepted: true },
    ]);
  });

  it('reports a failed acceptance', async () => {
    const service = setup();
    vi.spyOn(backend, 'acceptInvitation').mockRejectedValue(new Error('offline'));

    expect(await service.acceptInvitation('jan-1')).toBe(false);
  });
});
