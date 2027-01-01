import {createHash, scrypt, timingSafeEqual} from 'crypto';

import type {ScryptOptions} from 'crypto';

const SCRYPT_PREFIX = 'scrypt:';
// scrypt:<N>:<r>:<p>:<salt base64>:<hash base64>
const SCRYPT_HASH_PATTERN = /^scrypt:(\d+):(\d+):(\d+):([A-Za-z0-9+/]+=*):([A-Za-z0-9+/]+=*)$/;
const SCRYPT_MIN_HASH_LENGTH = 16;

const scryptAsync = (password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> => {
    return new Promise((resolve, reject) => {
        scrypt(password, salt, keyLength, options, (error, key) => error ? reject(error) : resolve(key));
    });
};

export const isScryptHash = (passwordHash: string | undefined): boolean => !!passwordHash?.startsWith(SCRYPT_PREFIX);

export default async (password: string, passwordHash: string): Promise<boolean> => {
    if (isScryptHash(passwordHash)) {
        const match = passwordHash.match(SCRYPT_HASH_PATTERN);
        const expectedHash = match && Buffer.from(match[5], 'base64');
        if (!expectedHash || expectedHash.length < SCRYPT_MIN_HASH_LENGTH) {
            throw new Error('Invalid scrypt password hash, expected format: scrypt:<N>:<r>:<p>:<salt base64>:<hash base64>');
        }
        const [N, r, p] = match.slice(1, 4).map(Number);
        const hash = await scryptAsync(password, Buffer.from(match[4], 'base64'), expectedHash.length, {
            N, r, p,
            // The required memory is approximately 128 * N * r
            maxmem: 256 * N * r + 256 * r * p,
        });
        return timingSafeEqual(hash, expectedHash);
    }

    // Legacy: unsalted SHA256
    const hash = Buffer.from(createHash('sha256').update(password).digest('hex'));
    const expectedHash = Buffer.from(passwordHash);
    return hash.length === expectedHash.length && timingSafeEqual(hash, expectedHash);
};
