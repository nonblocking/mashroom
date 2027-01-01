
import {loggingUtils} from '@mashroom/mashroom-utils';
import MashroomSecurityACLChecker from '../src/acl/MashroomSecurityACLChecker';
import type {MashroomSecurityUser} from '../type-definitions';

describe('MashroomSecurityACLChecker', () => {

    it('allows no anonymous access to a protected path', async () => {
        const aclPath = './test-acl.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);
        const user: MashroomSecurityUser | null = null;

        const req: any = {
            path: '/portal',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req, user)).toBeFalsy();

        const req2: any = {
            path: '/portal/foo/bar',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req2, user)).toBeFalsy();

        const req3: any = {
            path: '/portal2',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req3, user)).toBeFalsy();

        const req4: any = {
            path: '/portal2/',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req4, user)).toBeFalsy();

        const req5: any = {
            path: '/a/b/bit/more/complicated',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req5, user)).toBeFalsy();
    });

    it('allows anonymous access when allowed for all', async () => {
        const aclPath = './test-acl.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);

        const req: any = {
            path: '/portal/public-site/foo',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };

        expect(await aclChecker.allowed(req, null)).toBeTruthy();
    });

    it('allows anonymous access to an unprotected path', async () => {
        const aclPath = './test-acl.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);
        const user: MashroomSecurityUser | null = null;

        const req: any = {
            path: '/help/foo/bar',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };

        expect(await aclChecker.allowed(req, user)).toBeTruthy();

        const req2: any = {
            path: '/a/bit/more/complicated',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req2, user)).toBeTruthy();

        const req3: any = {
            path: '/portal2/foo',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req3, user)).toBeTruthy();


        const req4: any = {
            path: '/portal3',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req4, user)).toBeTruthy();
    });

    it('allows a user with the required role access to a protected path', async () => {
        const aclPath = './test-acl.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);

        const req: any = {
            path: '/portal/foo/bar',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            }
        };

        const user: MashroomSecurityUser = {
            username: 'test',
            displayName: 'Test',
            email: null,
            pictureUrl: null,
            roles: ['User'],
            secrets: null,
            extraData: null,
        };

        const allowed = await aclChecker.allowed(req, user);

        expect(allowed).toBeTruthy();
    });

    it('allows no http method when denied for all', async () => {
        const aclPath = './test-acl.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);

        const req: any = {
            path: '/portal/foo/bar',
            method: 'DELETE',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };

        const user: MashroomSecurityUser = {
            username: 'test',
            displayName: 'Test',
            email: null,
            pictureUrl: null,
            roles: ['User'],
            secrets: null,
            extraData: null,
        };

        const allowed = await aclChecker.allowed(req, user);

        expect(allowed).toBeFalsy();
    });

    it('allow no access with a denied role even if the user has an allowed role', async () => {
        const aclPath = './test-acl.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);

        const req: any = {
            path: '/foo/x/bar',
            method: 'GET',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };

        const user: MashroomSecurityUser = {
            username: 'test',
            displayName: 'Test',
            email: null,
            pictureUrl: null,
            roles: ['User', 'Manager'],
            secrets: null,
            extraData: null,
        };

        const allowed = await aclChecker.allowed(req, user);

        expect(allowed).toBeFalsy();
    });

    it('works with a complex rules', async () => {
        const aclPath = './test-acl-new.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);
        const user: MashroomSecurityUser | null = null;


        const req: any = {
            path: '/portal',
            method: 'GET',
            ip: '5.5.5.5',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req, user)).toBeFalsy();

        const req2: any = {
            path: '/portal/foo/bar',
            method: 'GET',
            ip: '5.5.5.5',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };
        expect(await aclChecker.allowed(req2, user)).toBeFalsy();
    });

    it('allows anonymous users if the IP address is permitted', async () => {
        const aclPath = './test-acl-new.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);

        const req: any = {
            path: '/portal/foo/bar',
            method: 'GET',
            ip: '10.5.5.5',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            }
        };

        expect(await aclChecker.allowed(req, null)).toBeTruthy();
    });

    it('allows access when no roles but IP address matches', async () => {
        const aclPath = './test-acl-new.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);

        const user: MashroomSecurityUser = {
            username: 'test',
            displayName: 'Test',
            email: null,
            pictureUrl: null,
            roles: [],
            secrets: null,
            extraData: null,
        };
        const req: any = {
            path: '/portal/foo/bar',
            method: 'GET',
            ip: '10.3.3.4',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };

        expect(await aclChecker.allowed(req, user)).toBeTruthy();

    });

    it('allows access when a role matches but IP address doesnt', async () => {
        const aclPath = './test-acl-new.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);

        const user: MashroomSecurityUser = {
            username: 'test',
            displayName: 'Test',
            email: null,
            pictureUrl: null,
            roles: ['User'],
            secrets: null,
            extraData: null,
        };
        const req: any = {
            path: '/portal/foo/bar',
            method: 'GET',
            ip: '5.5.5.5',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            }
        };

        expect(await aclChecker.allowed(req, user)).toBeTruthy();
    });

    it('denies access when a roles matches but IP address is denied', async () => {
        const aclPath = './test-acl-new.json';
        const aclChecker = new MashroomSecurityACLChecker(aclPath, __dirname, loggingUtils.dummyLoggerFactory);

        const user: MashroomSecurityUser = {
            username: 'test',
            displayName: 'Test',
            email: null,
            pictureUrl: null,
            roles: ['User'],
            secrets: null,
            extraData: null,
        };
        const req: any = {
            path: '/foo/x/bar',
            method: 'GET',
            ip: '1.2.3.4',
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            }
        };

        expect(await aclChecker.allowed(req, user)).toBeFalsy();
    });

    it('ignores IP addresses from untrusted headers', async () => {
        const aclChecker = new MashroomSecurityACLChecker('./test-acl-new.json', __dirname, loggingUtils.dummyLoggerFactory);

        const req: any = {
            path: '/portal/foo/bar',
            method: 'GET',
            ip: '5.5.5.5',
            headers: {
                'x-client-ip': '10.5.5.5',
                'x-forwarded-for': '10.5.5.5',
            },
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
            },
        };

        expect(await aclChecker.allowed(req, null)).toBe(false);
    });

    describe('path matching', () => {

        const isAnonymousAllowed = (path: string) => {
            const aclChecker = new MashroomSecurityACLChecker('./test-acl-paths.json', __dirname, loggingUtils.dummyLoggerFactory);
            const req: any = {
                path,
                method: 'GET',
                pluginContext: {
                    loggerFactory: loggingUtils.dummyLoggerFactory,
                },
            };
            return aclChecker.allowed(req, null);
        };

        it.each([
            ['plain path', '/secret/a'],
            ['different case', '/SECRET/a'],
            ['encoded characters', '/%73ecret/a'],
            ['encoded slash', '/secret%2Fa'],
            ['encoded line break', '/secret/%0Aa'],
            ['leading double slash', '//secret/a'],
            ['multiple trailing slashes', '/exact//'],
            ['multiple single segment wildcards', '/a/1/b/2'],
            ['encoded slash in a single segment wildcard', '/a/1%2F2/b/3'],
            ['multiple multi segment wildcards', '/c/1/2/d/3/4'],
            ['multi segment wildcards without segments', '/c/d'],
            ['encoded pattern', '/my%20path'],
            ['special characters in pattern', '/v1.0+(x)'],
            ['trailing slash in pattern', '/trailing'],
            ['encoded slash leaving a public path', '/secret/public%2F..%2Fa'],
            ['dot segments leaving a public path', '/secret/public/../a'],
            ['encoded dot segments leaving a public path', '/secret/public/%2e%2e/a'],
            ['malformed encoding', '/foo/%zz'],
        ])('denies access: %s', async (_, path) => {
            expect(await isAnonymousAllowed(path)).toBe(false);
        });

        it.each([
            ['unprotected path', '/foo'],
            ['unprotected path with encoded characters', '/foo/%C3%A4%2Fb'],
            ['public sub path', '/secret/public/a%20b'],
            ['same prefix', '/secret2'],
            ['more segments than single segment wildcards', '/a/1/b/2/3'],
            ['dot is not a wildcard', '/v1x0+(x)'],
            ['dots in file names', '/foo/..a/b..js'],
        ])('allows access: %s', async (_, path) => {
            expect(await isAnonymousAllowed(path)).toBe(true);
        });

    });

});
