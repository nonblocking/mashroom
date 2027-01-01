
import path from 'path';
import {loggingUtils} from '@mashroom/mashroom-utils';
import MashroomLdapSecurityProvider from '../src/MashroomLdapSecurityProvider';

describe('MashroomLdapSecurityProvider', () => {

    it('redirects to the login page if an authentication is requested', async () => {
        let redirectUrl = null;

        const req: any = {
            originalUrl: '/foo/bar'
        };
        const res: any = {
            redirect: (url: string) => redirectUrl = decodeURIComponent(url)
        };

        const ldapClient: any = {};
        const simpleSecurityProvider = new MashroomLdapSecurityProvider('/login', '', '', null, null,
            null, null, ldapClient, '', 1800, loggingUtils.dummyLoggerFactory);

        const result = await simpleSecurityProvider.authenticate(req, res);

        expect(result).toBeTruthy();
        expect(result.status).toBe('deferred');
        expect(redirectUrl).toBe('/login?redirectUrl=%2Ffoo%2Fbar');
    });

    it('cancels the authentication process if the original url is the login page itself', async () => {
        let redirectUrl = null;

        const req: any = {
            originalUrl: '/login?redirectUrl=https://foo.com'
        };
        const res: any = {
            redirect: (url: string) => redirectUrl = url
        };

        const ldapClient: any = {};
        const simpleSecurityProvider = new MashroomLdapSecurityProvider('/login', '', '', null, null,
            null, null, ldapClient, '', 1800, loggingUtils.dummyLoggerFactory);

        const result = await simpleSecurityProvider.authenticate(req, res);

        expect(result).toBeTruthy();
        expect(result.status).toBe('error');
    });

    it('passes the authentication hints to the login page', async () => {
        let redirectUrl = null;

        const req: any = {
            originalUrl: '/foo/bar'
        };
        const res: any = {
            redirect: (url: string) => redirectUrl = decodeURIComponent(url)
        };

        const ldapClient: any = {};
        const simpleSecurityProvider = new MashroomLdapSecurityProvider('/login', '', '', null, null,
            null , null, ldapClient, '', 1800, loggingUtils.dummyLoggerFactory);

        const result = await simpleSecurityProvider.authenticate(req, res, {
            hint1: 'foo',
            hint2: 2,
        });

        expect(result).toBeTruthy();
        expect(result.status).toBe('deferred');
        expect(redirectUrl).toBe('/login?redirectUrl=%2Ffoo%2Fbar&hint1=foo&hint2=2');
    });

    it('processes the login correctly', async () => {
        const userSearchFilter = '(&(objectClass=person)(uid=@username@))';
        const groupSearchFilter = '(objectClass=group)';
        const groupToRoleMappingPath = path.resolve(__dirname, './groupToRoleMapping.json');
        const userToRoleMappingPath = path.resolve(__dirname, './userToRoleMapping.json');
        const serverRootFolder = __dirname;

        const mockLogin = jest.fn((user, password) => {
            if (user.dn === 'uid=user1,ou=users,dc=nonblocking,dc=at' && password === 'passwd') {
                return Promise.resolve();
            } else {
                return Promise.reject();
            }
        });
        const mockSearch = jest.fn((filter, extraAttributes) => {
            if (filter.indexOf('objectClass=person') !== -1 && filter.indexOf('user1') !== -1) {
                return Promise.resolve([{
                    dn: 'uid=user1,ou=users,dc=nonblocking,dc=at',
                    cn: 'user1',
                    sn: 'User',
                    givenName: 'Test',
                    displayName: null,
                    uid: '1111111',
                    mail: 'user@test.com',
                    mobiletelephonenumber: extraAttributes.includes('mobiletelephonenumber') ? '0043123123123' : undefined,
                }]);
            } else if (filter.indexOf('objectClass=group') !== -1 && filter.indexOf('User1') !== 1) {
                return Promise.resolve([{
                    dn: 'cn=group1,ou=users,dc=nonblocking,dc=at',
                    cn: 'GROUP1'
                }]);
            }
            return Promise.resolve([]);
        });

        const ldapClient: any = {
            login: mockLogin,
            searchUser: mockSearch,
            searchGroups: mockSearch,
        };

        const req: any = {
            session: {
                save: (cb: () => void) => cb(),
                cookie: {
                },
            },
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
                services: {
                    security: {
                        service: {
                            addRoleDefinition: () => { /* nothing to do */ },
                            getExistingRoles: () => Promise.resolve([]),

                        }
                    }
                }
            },
        };

        const extraDataMapping = {
            mobile: 'mobiletelephonenumber'
        };
        const secretsMapping = {
            internalUserId: 'uid'
        };
        const provider = new MashroomLdapSecurityProvider('/login', userSearchFilter, groupSearchFilter, extraDataMapping,
            secretsMapping, groupToRoleMappingPath, userToRoleMappingPath, ldapClient, serverRootFolder, 1800, loggingUtils.dummyLoggerFactory);

        const result = await provider.login(req, 'user1', 'passwd');

        expect(result).toBeTruthy();
        expect(result.success).toBeTruthy();

        const user = provider.getUser(req);
        expect(user).toEqual({
            username: 'user1',
            displayName: 'Test User',
            email: 'user@test.com',
            pictureUrl: null,
            extraData: {
                mobile: '0043123123123'
            },
            secrets: {
                internalUserId: '1111111'
            },
            roles: [
                'ROLE1',
                'ROLE2',
                'ROLE5'
            ],
        });
    });

    it('processes a dn with special characters correctly', async () => {
        const userSearchFilter = '(&(objectClass=person)(uid=@username@))';
        const groupSearchFilter = '(objectClass=group)';
        const groupToRoleMappingPath = path.resolve(__dirname, './groupToRoleMapping.json');
        const serverRootFolder = __dirname;

        const mockLogin = jest.fn(() => {
            return Promise.resolve();
        });
        const mockSearch = jest.fn((filter) => {
            if (filter.indexOf('objectClass=person') !== -1 && filter.indexOf('test') !== -1) {
                return Promise.resolve([{
                    dn: 'uid=Mashroom (Server),ou=users,dc=nonblocking,dc=at',
                    cn: 'user1',
                    sn: 'User'
                }]);
            } else if (filter.indexOf('objectClass=group') !== -1 && filter.indexOf('Mashroom \\28Server\\29') !== -1) {
                return Promise.resolve([{
                    dn: 'cn=group1,ou=users,dc=nonblocking,dc=at',
                    cn: 'GROUP1'
                }]);
            }
            return Promise.resolve([]);
        });

        const ldapClient: any = {
            login: mockLogin,
            searchUser: mockSearch,
            searchGroups: mockSearch,
        };

        const req: any = {
            session: {
                save: (cb: () => void) => cb(),
                cookie: {
                },
            },
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
                services: {
                    security: {
                        service: {
                            addRoleDefinition: () => { /* nothing to do */ },
                            getExistingRoles: () => Promise.resolve([]),

                        }
                    }
                }
            },
        };

        const provider = new MashroomLdapSecurityProvider('/login', userSearchFilter, groupSearchFilter, undefined,
            undefined, groupToRoleMappingPath, undefined, ldapClient, serverRootFolder, 1800, loggingUtils.dummyLoggerFactory);

        const result = await provider.login(req, 'test', 'passwd');

        expect(result).toBeTruthy();
        expect(result.success).toBeTruthy();

        const user = provider.getUser(req);
        expect(user).toEqual({
            displayName: 'User',
            extraData: null,
            pictureUrl: null,
            roles: [
                'ROLE1',
                'ROLE2',
            ],
            secrets: null,
            username: 'test'
        });
    });

    it('revokes the authentication after given timeout', () => {
        const ldapClient: any = {
        };
        const req: any = {
            session: {
                ['__MASHROOM_SECURITY_LDAP_AUTH_USER']: { username: 'john' },
                ['__MASHROOM_SECURITY_LDAP_AUTH_EXPIRES']: Date.now() + 2000
            }
        };

        const provider = new MashroomLdapSecurityProvider('/login', '', '', null,  null,
            null, null, ldapClient, '', 1800, loggingUtils.dummyLoggerFactory);

        const user1 = provider.getUser(req);
        expect(user1).toBeTruthy();

        req.session['__MASHROOM_SECURITY_LDAP_AUTH_EXPIRES'] = Date.now() - 1;
        const user2 = provider.getUser(req);
        expect(user2).toBeFalsy();
    });

    it('returns the correct expires time', () => {
        const ldapClient: any = {
        };
        const expiresTime = Date.now() + 2000;
        const req: any = {
            session: {
                ['__MASHROOM_SECURITY_LDAP_AUTH_EXPIRES']: expiresTime
            }
        };

        const provider = new MashroomLdapSecurityProvider('/login', '', '', null, null,
            null, null, ldapClient, '', 1800, loggingUtils.dummyLoggerFactory);

        const authExpiration = provider.getAuthenticationExpiration(req);

        expect(authExpiration).toBeTruthy();
        if (authExpiration) {
            expect(authExpiration).toBe(expiresTime);
        }
    });

    const loginWithUser = async (loginName: string, userSearchFilter: string, userAttributes: any) => {
        const mockSearchUser = jest.fn().mockResolvedValue([{
            dn: 'uid=john,ou=users',
            cn: 'john',
            mail: 'john@test.com',
            ...userAttributes,
        }]);
        const ldapClient: any = {
            login: async () => { /* nothing to do */ },
            searchUser: mockSearchUser,
        };
        const req: any = {
            session: {
                save: (cb: () => void) => cb(),
                cookie: {
                },
            },
            pluginContext: {
                loggerFactory: loggingUtils.dummyLoggerFactory,
                services: {
                    security: {
                        service: {
                            addRoleDefinition: () => { /* nothing to do */ },
                            getExistingRoles: () => Promise.resolve([]),
                        }
                    }
                }
            },
        };
        const provider = new MashroomLdapSecurityProvider('/login', userSearchFilter, '', null, null,
            null, path.resolve(__dirname, './userToRoleMapping.json'), ldapClient, '', 1800, loggingUtils.dummyLoggerFactory);
        await provider.login(req, loginName, 'secret');
        const [filter, extraAttributes] = mockSearchUser.mock.calls[0];
        return {filter, extraAttributes, user: provider.getUser(req)};
    };

    it.each([
        ['$\'', '(&(objectClass=person)(uid=$\'))'],
        ['$`', '(&(objectClass=person)(uid=$`))'],
        ['$&', '(&(objectClass=person)(uid=$&))'],
        ['$$', '(&(objectClass=person)(uid=$$))'],
        ['a*)(uid=\\', '(&(objectClass=person)(uid=a\\2A\\29\\28uid=\\5c))'],
        ['a\0b', '(&(objectClass=person)(uid=a\\00b))'],
    ])('escapes the username %j in the search filter', async (loginName, expectedFilter) => {
        const {filter} = await loginWithUser(loginName, '(&(objectClass=person)(uid=@username@))', {uid: 'john'});
        expect(filter).toBe(expectedFilter);
    });

    it.each([
        ['different case', 'JOHN do', '(uid=@username@)', {uid: 'john do'}, 'john do'],
        ['additional whitespaces', ' john  do ', '(uid=@username@)', {uid: 'john do'}, 'john do'],
        ['a custom attribute', 'JOHN', '(&(objectClass=user)(sAMAccountName=@username@))', {uid: 'other', sAMAccountName: 'John'}, 'John'],
        ['first of multiple attributes', 'JOHN', '(|(uid=@username@)(mail=@username@))', {uid: 'john'}, 'john'],
        ['second of multiple attributes', 'JOHN@test.com', '(|(uid=@username@)(mail=@username@))', {uid: 'john'}, 'john@test.com'],
        ['a different value in the directory', 'john', '(uid=@username@)', {uid: '1111'}, 'john'],
        ['a missing value in the directory', 'john', '(uid=@username@)', {}, 'john'],
        ['an unknown attribute', 'JOHN', '(uid=@username@*)', {uid: 'john'}, 'JOHN'],
    ])('determines the username correctly: %s', async (_, loginName, userSearchFilter, userAttributes, expectedUsername) => {
        const {user} = await loginWithUser(loginName, userSearchFilter, userAttributes);
        expect(user?.username).toBe(expectedUsername);
    });

    it('replaces all username placeholders in the search filter', async () => {
        const {filter, extraAttributes} = await loginWithUser('j*$&', '(|(uid=@username@)(mail=@username@)(sAMAccountName=@username@))', {});
        expect(filter).toBe('(|(uid=j\\2A$&)(mail=j\\2A$&)(sAMAccountName=j\\2A$&))');
        expect(extraAttributes).toEqual(['sAMAccountName']);
    });

    it('requests the attribute with the username from the directory', async () => {
        const {extraAttributes} = await loginWithUser('john', '(sAMAccountName=@username@)', {});
        expect(extraAttributes).toEqual(['sAMAccountName']);
        expect((await loginWithUser('john', '(cn=@username@)', {})).extraAttributes).toEqual([]);
    });

    it('still finds the role mapping if the spelling of the username is different', async () => {
        const {user} = await loginWithUser('USER1', '(uid=@username@)', {uid: 'User1'});
        expect(user?.username).toBe('User1');
        expect(user?.roles).toContain('ROLE5');
    });

});
