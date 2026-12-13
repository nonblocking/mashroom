
import {getRandomValues} from 'crypto';

function generateId(length = 8) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const bytes = getRandomValues(new Uint8Array(length));
    let id = '';
    for (let i = 0; i < length; i++) {
        id += chars[bytes[i] % chars.length];
    }
    return id;
}

// eslint-disable-next-line import/prefer-default-export
export const createRandomAppInstanceId = (): string => generateId(8);
