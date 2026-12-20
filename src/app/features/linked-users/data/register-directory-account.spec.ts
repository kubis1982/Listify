import type { User } from 'firebase/auth';
import { registerDirectoryAccount } from './linked-users.backend';

function userWith(claims: Record<string, unknown>): Pick<User, 'uid' | 'getIdTokenResult'> {
  return { uid: 'u1', getIdTokenResult: () => Promise.resolve({ claims }) } as unknown as Pick<
    User,
    'uid' | 'getIdTokenResult'
  >;
}

describe('registerDirectoryAccount', () => {
  const claims = { email: 'Anna@Example.com', email_verified: true, name: 'Anna Świątnicka' };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes the e-mail and name keys from the token claims', async () => {
    const write = vi.fn().mockResolvedValue(undefined);

    await registerDirectoryAccount(userWith(claims), write);

    expect(write).toHaveBeenCalledWith('email:anna@example.com', 'Anna Świątnicka');
    expect(write).toHaveBeenCalledWith('name:anna świątnicka', 'Anna Świątnicka');
  });

  it('still succeeds when only the name key is refused', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const write = vi.fn((key: string) =>
      key.startsWith('name:') ? Promise.reject(new Error('permission-denied')) : Promise.resolve(),
    );

    await expect(registerDirectoryAccount(userWith(claims), write)).resolves.toBeUndefined();
  });

  it('fails when the e-mail key is refused', async () => {
    const write = vi.fn((key: string) =>
      key.startsWith('email:') ? Promise.reject(new Error('permission-denied')) : Promise.resolve(),
    );

    await expect(registerDirectoryAccount(userWith(claims), write)).rejects.toThrow('permission-denied');
  });

  it('writes nothing for an account without a verified e-mail', async () => {
    const write = vi.fn();

    await registerDirectoryAccount(userWith({ ...claims, email_verified: false }), write);

    expect(write).not.toHaveBeenCalled();
  });
});
