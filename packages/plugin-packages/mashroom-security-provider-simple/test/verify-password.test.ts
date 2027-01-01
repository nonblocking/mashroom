
import {createHash, randomBytes, scryptSync} from 'crypto';
import verifyPassword from '../src/verify-password';

describe('verify-password', () => {

    const createScryptHash = (password: string, N = 16384, r = 8, p = 5, length = 32) => {
        const salt = randomBytes(16);
        return ['scrypt', N, r, p, salt.toString('base64'), scryptSync(password, salt, length, {N, r, p, maxmem: 256 * N * r}).toString('base64')].join(':');
    };

    it('verifies scrypt hashes', async () => {
        const hash = createScryptHash('pässword');
        expect(await verifyPassword('pässword', hash)).toBe(true);
        expect(await verifyPassword('password', hash)).toBe(false);
    });

    it('supports parameters that need more memory than the default limit', async () => {
        const hash = createScryptHash('password', 65536, 8, 1);
        expect(await verifyPassword('password', hash)).toBe(true);
    });

    it('verifies legacy SHA256 hashes', async () => {
        const hash = createHash('sha256').update('password').digest('hex');
        expect(await verifyPassword('password', hash)).toBe(true);
        expect(await verifyPassword('foo', hash)).toBe(false);
        expect(await verifyPassword('password', 'foo')).toBe(false);
    });

    it.each([
        'scrypt:',
        'scrypt:16384:8:5:c2FsdA==',
        'scrypt:16384:8:5:c2FsdA==:',
        createScryptHash('password', 1024, 8, 1, 4),
    ])('rejects the invalid scrypt hash %s', async (hash) => {
        await expect(verifyPassword('password', hash)).rejects.toThrow('Invalid scrypt password hash');
    });

});
