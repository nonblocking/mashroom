import type {Request} from 'express';
import type {MashroomLogger} from '@mashroom/mashroom/type-definitions';

// The cookie belongs to the new session, and the CSRF token could be known by an attacker who planted the old session
const SESSION_KEYS_NOT_TO_COPY = ['cookie', '__MASHROOM_CSRF_TOKEN'];

/*
 * Create a new session (with a new ID) to prevent session fixation attacks, but keep the existing data.
 */
export default async (request: Request, logger: MashroomLogger) => {
    const oldSession: Record<string, any> = {...request.session};
    await new Promise<void>((resolve) => request.session.regenerate((err: any) => {
        if (err) {
            // The request has a new session nevertheless, only the old one could not be removed from the store
            logger.warn('Removing old session failed', err);
        }
        resolve();
    }));
    Object.keys(oldSession).forEach((key) => {
        if (!SESSION_KEYS_NOT_TO_COPY.includes(key)) {
            request.session[key] = oldSession[key];
        }
    });
};
