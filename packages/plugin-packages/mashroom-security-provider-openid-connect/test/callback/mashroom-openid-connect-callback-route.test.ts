
import {loggingUtils} from '@mashroom/mashroom-utils';
import callbackRoute, {setCallbackConfiguration, setClientConfiguration} from '../../src/callback/mashroom-openid-connect-callback-route';
import {OICD_AUTH_DATA_SESSION_KEY, OICD_REQUEST_DATA_SESSION_KEY_PREFIX, OICD_USER_SESSION_KEY} from '../../src/constants';

jest.mock('openid-client', () => ({
    authorizationCodeGrant: async () => ({
        access_token: 'access-token',
        expires_in: 60,
        claims: () => ({sub: 'john'}),
    }),
    fetchUserInfo: async () => {
        throw new Error('No userinfo endpoint');
    },
}));
jest.mock('../../src/determine-configuration', () => ({
    __esModule: true,
    default: async () => ({}),
}));

describe('mashroom-openid-connect-callback-route', () => {

    beforeAll(() => {
        setCallbackConfiguration({rolesClaimName: null, adminRoles: [], extraDataMapping: null});
        setClientConfiguration({redirectUrl: 'http://localhost:5050/openid-connect-cb'} as any);
    });

    const createRequest = (backUrl: string, regenerateError: Error | null = null) => {
        // Like in express-session the id and the methods are not enumerable
        const createSession = (id: string, data: any = {}) => Object.defineProperties({cookie: {sessionId: id}, ...data}, {
            id: {value: id},
            regenerate: {
                value: (cb: (err: Error | null) => void) => {
                    req.session = createSession('new');
                    cb(regenerateError);
                },
            },
            save: {
                value: (cb: () => void) => cb(),
            },
        });
        const req: any = {
            url: '/?state=state1&code=1',
            query: {
                state: 'state1',
                code: '1',
            },
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
                serverInfo: {
                    devMode: false,
                },
            },
        };
        req.session = createSession('old', {
            lang: 'de',
            other: 'foo',
            __MASHROOM_CSRF_TOKEN: 'known-by-attacker',
            [`${OICD_REQUEST_DATA_SESSION_KEY_PREFIX}state1`]: {state: 'state1', backUrl},
            [`${OICD_REQUEST_DATA_SESSION_KEY_PREFIX}state2`]: {state: 'state2', backUrl},
        });
        return req;
    };

    it.each([null, new Error('Destroy failed')])('stores the user in a new session to prevent session fixation (regenerate error: %s)', async (error) => {
        const req = createRequest('/foo?x=1', error);
        const oldSession = req.session;
        const res: any = {redirect: jest.fn()};

        await callbackRoute('/default')(req, res);

        expect(oldSession[OICD_USER_SESSION_KEY]).toBeUndefined();
        expect(oldSession[OICD_AUTH_DATA_SESSION_KEY]).toBeUndefined();
        expect(req.session.id).toBe('new');
        expect(req.session[OICD_USER_SESSION_KEY].username).toBe('john');
        expect(req.session[OICD_AUTH_DATA_SESSION_KEY].tokenSet.access_token).toBe('access-token');
        expect(req.session.lang).toBe('de');
        expect(req.session.other).toBe('foo');
        expect(req.session.cookie).toEqual({sessionId: 'new'});
        expect(req.session.__MASHROOM_CSRF_TOKEN).toBeUndefined();
        // The current request must not be replayed, but others could still be ongoing
        expect(req.session[`${OICD_REQUEST_DATA_SESSION_KEY_PREFIX}state1`]).toBeUndefined();
        expect(req.session[`${OICD_REQUEST_DATA_SESSION_KEY_PREFIX}state2`]).toBeTruthy();
        expect(res.redirect).toHaveBeenCalledWith('/foo?x=1');
    });

    it.each(['//example.com/foo', '/\\example.com'])('does not redirect to %j', async (backUrl) => {
        const res: any = {redirect: jest.fn()};

        await callbackRoute('/default')(createRequest(backUrl), res);

        expect(res.redirect).toHaveBeenCalledTimes(1);
        expect(res.redirect).toHaveBeenCalledWith('/default');
    });

});
