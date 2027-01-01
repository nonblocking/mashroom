
import {loggingUtils} from '@mashroom/mashroom-utils';
import MashroomOpenIDConnectSecurityProvider from '../../src/security-provider/MashroomOpenIDConnectSecurityProvider';
import {OICD_AUTH_DATA_SESSION_KEY, OICD_REQUEST_DATA_SESSION_KEY_PREFIX, OICD_USER_SESSION_KEY} from '../../src/constants';

const mockRefreshTokenGrant = jest.fn();
const mockFetchUserInfo = jest.fn();
let mockConfiguration: any;

jest.mock('openid-client', () => ({
    buildAuthorizationUrl: (config: any, params: any) => new URL(`https://idp/auth?${new URLSearchParams(params)}`),
    buildEndSessionUrl: () => new URL('https://idp/logout'),
    calculatePKCECodeChallenge: async (verifier: string) => `${verifier}-challenge`,
    randomPKCECodeVerifier: () => 'verifier1',
    randomState: () => 'state1',
    randomNonce: () => 'nonce1',
    refreshTokenGrant: (...args: any) => mockRefreshTokenGrant(...args),
    fetchUserInfo: (...args: any) => mockFetchUserInfo(...args),
    skipSubjectCheck: 'SKIP_SUBJECT_CHECK',
}));
jest.mock('../../src/determine-configuration', () => ({
    __esModule: true,
    default: async () => mockConfiguration,
}));

const createIdToken = (sub: string) => `xxx.${Buffer.from(JSON.stringify({sub})).toString('base64url')}.xxx`;

describe('MashroomOpenIDConnectSecurityProvider flows', () => {

    let serverMetadata: any;

    beforeEach(() => {
        serverMetadata = {};
        mockConfiguration = {serverMetadata: () => serverMetadata};
        mockRefreshTokenGrant.mockReset();
        mockFetchUserInfo.mockReset();
    });

    const createRequest = (session: any = {}): any => ({
        originalUrl: '/foo',
        session: {
            save: (cb: () => void) => cb(),
            ...session,
        },
        pluginContext: {
            loggerFactory: loggingUtils.dummyLoggerFactory,
            serverInfo: {
                devMode: false,
            },
        },
    });

    describe('authenticate', () => {

        const authenticate = async (clientConfiguration: any, scope: string, extraAuthParams: any = {}) => {
            const provider = new MashroomOpenIDConnectSecurityProvider({redirectUrl: 'https://server/cb', ...clientConfiguration}, scope, extraAuthParams);
            const req = createRequest();
            const redirect = jest.fn();
            await provider.authenticate(req, {redirect} as any);
            return {
                params: new URL(redirect.mock.calls[0][0]).searchParams,
                requestData: req.session[`${OICD_REQUEST_DATA_SESSION_KEY_PREFIX}state1`],
            };
        };

        it('sends a nonce and the PKCE code challenge', async () => {
            const {params, requestData} = await authenticate({mode: 'OIDC', usePKCE: true}, 'openid email', {nonce: 'fixed'});

            expect(params.get('nonce')).toBe('nonce1');
            expect(params.get('code_challenge')).toBe('verifier1-challenge');
            expect(requestData).toEqual({state: 'state1', nonce: 'nonce1', codeVerifier: 'verifier1', backUrl: '/foo'});
        });

        it.each([
            ['OAuth2', 'openid'],
            ['OIDC', 'email'],
        ])('sends no nonce if no ID token is expected (mode: %s, scope: %s)', async (mode, scope) => {
            const {params, requestData} = await authenticate({mode}, scope);

            expect(params.has('nonce')).toBe(false);
            expect(requestData.nonce).toBeUndefined();
        });

        it('has PKCE enabled by default', () => {
            const pluginDefinition = require('../../mashroom.json').plugins[0];
            expect(pluginDefinition.defaultConfig.usePKCE).toBe(true);
        });

    });

    describe('checkAuthentication', () => {

        const refresh = async (refreshResponse: any, callbackConfiguration: any = {}) => {
            mockRefreshTokenGrant.mockResolvedValue({access_token: 'new', expires_in: 60, claims: () => undefined, ...refreshResponse});
            const provider = new MashroomOpenIDConnectSecurityProvider({} as any, 'openid', {}, {
                rolesClaimName: 'roles',
                adminRoles: ['admin'],
                extraDataMapping: null,
                ...callbackConfiguration,
            });
            const req = createRequest({
                [OICD_USER_SESSION_KEY]: {username: 'john', roles: ['admin', 'Administrator']},
                [OICD_AUTH_DATA_SESSION_KEY]: {
                    lastTokenCheck: Date.now() - 50000,
                    tokenSet: {
                        access_token: 'old',
                        refresh_token: 'refresh',
                        id_token: createIdToken('john'),
                        expires_at: Date.now() / 1000 + 10,
                    },
                },
            });
            await provider.checkAuthentication(req);
            expect(mockRefreshTokenGrant).toHaveBeenCalledTimes(1);
            return {user: provider.getUser(req), req};
        };

        it('updates the roles from the ID token', async () => {
            const {user} = await refresh({id_token: createIdToken('john'), claims: () => ({sub: 'john', roles: ['user']})});
            expect(user?.username).toBe('john');
            expect(user?.roles).toEqual(['user']);
            expect(user?.secrets?.accessToken).toBe('new');
        });

        it('removes all roles if the claim is missing in the ID token', async () => {
            const {user} = await refresh({claims: () => ({sub: 'john'})});
            expect(user?.roles).toEqual([]);
        });

        it('updates the roles from the user info if no ID token is returned', async () => {
            serverMetadata = {userinfo_endpoint: 'https://idp/userinfo'};
            mockFetchUserInfo.mockResolvedValue({sub: 'john', roles: ['user']});
            const {user, req} = await refresh({});
            expect(mockFetchUserInfo.mock.calls[0].slice(1)).toEqual(['new', 'john']);
            expect(user?.roles).toEqual(['user']);
            expect(req.session[OICD_AUTH_DATA_SESSION_KEY].tokenSet.id_token).toBe(createIdToken('john'));
        });

        it('keeps the roles if they are unknown', async () => {
            const {user} = await refresh({});
            expect(user?.roles).toEqual(['admin', 'Administrator']);
        });

        it('keeps the roles and the authentication if the user info is temporarily not available', async () => {
            serverMetadata = {userinfo_endpoint: 'https://idp/userinfo'};
            mockFetchUserInfo.mockRejectedValue(new Error('timeout'));
            const {user} = await refresh({claims: () => ({sub: 'john'})});
            expect(user?.roles).toEqual(['admin', 'Administrator']);
        });

        it('signs the user out if the subject changes', async () => {
            const {user} = await refresh({claims: () => ({sub: 'jane', roles: ['admin']})});
            expect(user).toBeNull();
        });

    });

    describe('revokeAuthentication', () => {

        it('signs the user out locally if the identity provider is not available', async () => {
            mockConfiguration = null;
            const provider = new MashroomOpenIDConnectSecurityProvider({} as any, 'openid');
            const req = createRequest({
                [OICD_USER_SESSION_KEY]: {username: 'john', roles: []},
                [OICD_AUTH_DATA_SESSION_KEY]: {tokenSet: {expires_at: Date.now() / 1000 + 100}},
            });
            expect(provider.getUser(req)).toBeTruthy();

            await provider.revokeAuthentication(req);

            expect(provider.getUser(req)).toBeNull();
            expect(req.session[OICD_USER_SESSION_KEY]).toBeUndefined();
            expect(req.session[OICD_AUTH_DATA_SESSION_KEY]).toBeUndefined();
        });

    });

});
