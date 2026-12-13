
import {loggingUtils} from '@mashroom/mashroom-utils';
import {setPortalPluginConfig} from '../../../src/backend/context/global-portal-context';
import PortalHttpProxyController from '../../../src/backend/controllers/PortalHttpProxyController';
import type {MashroomPortalApp, MashroomPortalAppEnhancement} from '../../../type-definitions';

setPortalPluginConfig({
    path: '/portal',
    adminApp: 'admin-portal-app',
    defaultTheme: 'foo',
    defaultLayout: 'foo',
    authenticationExpiration: {
        warnBeforeExpirationSec: 120,
        autoExtend: false,
        onExpiration: { strategy: 'reload' },
    },
    ignoreMissingAppsOnPages: false,
    versionHashSalt: null,
    resourceFetchConfig: {
        fetchTimeoutMs: 3000,
        httpMaxSocketsPerHost: 10,
        httpRejectUnauthorized: true,
    },
    defaultProxyConfig: {
        sendPermissionsHeader: false,
        restrictToRoles: [],
    },
    ssrConfig: {
        ssrEnable: false,
        renderTimeoutMs: 2000,
        cacheEnable: false,
        cacheTTLSec: 300,
        inlineStyles: true,
    }
});

const httpProxyServiceForwardMock = jest.fn();
const httpProxyServiceForwardWsMock = jest.fn();

const portalApp1: MashroomPortalApp = {
    name: 'Test Portal App 1',
    title: null,
    description: null,
    tags: [],
    version: '1.0',
    homepage: null,
    author: null,
    license: null,
    category: null,
    metaInfo: null,
    lastReloadTs: 222222222,
    packageUrl: new URL(`file://${__dirname}`),
    clientBootstrap: 'foo',
    resourcesRootUrl: `file://${__dirname}`,
    remoteApp: false,
    ssrBootstrap: undefined,
    ssrInitialHtmlUrl: undefined,
    cachingConfig: undefined,
    editorConfig: undefined,
    resources: {
        moduleSystem: 'none',
        js: ['bundle.js'],
        css: [],
    },
    sharedResources: null,
    screenshots: null,
    defaultRestrictViewToRoles: null,
    rolePermissions: null,
    proxies: {
        'my-proxy': {
            targetUri: 'https://www.mashroom-server.com/api',
        },
        'my-ws-proxy': {
            targetUri: 'wss://www.mashroom-server.com/ws',
        },
    },
    defaultAppConfig: {
        hello: 'world',
        foo: 'bar',
    },
};

const portalApp2: MashroomPortalApp = {
    name: 'Test Portal App 2',
    title: null,
    description: null,
    tags: [],
    version: '1.0',
    homepage: null,
    author: null,
    license: null,
    category: null,
    metaInfo: null,
    lastReloadTs: 222222222,
    packageUrl: new URL(`file://${__dirname}`),
    clientBootstrap: 'foo',
    resourcesRootUrl: `file://${__dirname}`,
    remoteApp: false,
    ssrBootstrap: undefined,
    ssrInitialHtmlUrl: undefined,
    cachingConfig: undefined,
    editorConfig: undefined,
    resources: {
        moduleSystem: 'none',
        js: ['bundle.js'],
        css: [],
    },
    sharedResources: null,
    screenshots: null,
    defaultRestrictViewToRoles: null,
    rolePermissions: {
        edit: ['Role2'],
        delete: ['Administrator']
    },
    proxies: {
        'my-proxy': {
            targetUri: 'https://www.mashroom-server.com/api',
            sendPermissionsHeader: true,
        },
    },
    defaultAppConfig: {
        hello: 'world',
        foo: 'bar',
    },
};

const portalApp3: MashroomPortalApp = {
    name: 'Test Portal App 3',
    title: null,
    description: null,
    tags: [],
    version: '1.0',
    homepage: null,
    author: null,
    license: null,
    category: null,
    metaInfo: null,
    lastReloadTs: 222222222,
    packageUrl: new URL(`file://${__dirname}`),
    clientBootstrap: 'foo',
    resourcesRootUrl: `file://${__dirname}`,
    remoteApp: false,
    ssrBootstrap: undefined,
    ssrInitialHtmlUrl: undefined,
    cachingConfig: undefined,
    editorConfig: undefined,
    resources: {
        moduleSystem: 'none',
        js: ['bundle.js'],
        css: [],
    },
    sharedResources: null,
    screenshots: null,
    defaultRestrictViewToRoles: null,
    rolePermissions: {},
    proxies: {
        'my-proxy': {
            targetUri: 'https://www.mashroom-server.com/api',
            restrictToRoles: ['Role5'],
        },
    },
    defaultAppConfig: {},
};

let applyPortalAppConfigToPortalApp: string | undefined;
const portalAppCEnhancement1: MashroomPortalAppEnhancement = {
    name: 'Test Portal App Config',
    description: null,
    order: 1000,
    plugin: {
        applyTo(portalAppName) {
            return portalAppName === applyPortalAppConfigToPortalApp;
        },
        overwriteProxyTargetUrl(portalApp, proxyId) {
            if (proxyId === 'my-proxy') {
                return 'https://www.mashroom-server.com/api22';
            }
        },
        addProxyRequestHeaders(portalApp, proxyId) {
            if (proxyId === 'my-proxy') {
                return {
                    'x-api-key': '123132323',
                };
            }
        }
    },
};

const pluginRegistry: any = {
    portalApps: [portalApp1, portalApp2, portalApp3],
    portalAppEnhancements: [portalAppCEnhancement1],
};

const pluginContext: any = {
    loggerFactory: loggingUtils.dummyLoggerFactory,
    services: {
        storage: {
        },
        security: {
            service: {
                getUser() {
                    return {
                        username: 'john',
                        displayName: 'John Do',
                        email: 'john.do@gmail.com',
                        roles: ['User', 'Role2'],
                    };
                },
                isAdmin() {
                    return true;
                },
                async checkResourcePermission() {
                    return true;
                }
            },
        },
        proxy: {
            service: {
                forward: httpProxyServiceForwardMock,
                forwardWs: httpProxyServiceForwardWsMock,
            },
        },
        portal: {
            service: {
                async findSiteByPath() {
                    return {
                        pages: [{

                        }]
                    };
                },
                async findPageRefByFriendlyUrl() {
                    return {

                    };
                },
                async getPage() {
                    return {
                        portalApps: {
                            area1: [{
                                pluginName: 'Test Portal App 1',
                            }],
                            area2: [{
                                pluginName: 'Test Portal App 2',
                            }]
                        }
                    };
                },
            }
        }
    },
};

describe('PortalPageController', () => {

    beforeEach(() => {
        httpProxyServiceForwardMock.mockReset();
    });

    it('forwards HTTP requests to the targetUri', async () => {

        const req: any = {
            originalUrl: '/portal/web/___/proxy/Test%20Portal%20App%201/my-proxy/foo/bar?x=1',
            params: {
                path: ['Test Portal App 1', 'my-proxy', 'foo', 'bar'],
            },
            connection: {
                remoteAddress: '127.0.0.1'
            },
            headers: {
                'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/73.0.3683.103 Safari/537.36'
            },
            pluginContext,
        };

        let status = null;
        const res: any = {
            sendStatus: (s: number) => status = s,
        };

        const controller = new PortalHttpProxyController(pluginRegistry);

        await controller.forward(req, res);

        expect(status).toBeNull();
        expect(httpProxyServiceForwardMock.mock.calls.length).toBe(1);
        expect(httpProxyServiceForwardMock.mock.calls[0][2]).toBe('https://www.mashroom-server.com/api/foo/bar');
    });

    it('sets the configured headers', async () => {

        const req: any = {
            originalUrl: '/portal/web/___/proxy/Test Portal App 2/my-proxy?x=2&y=aa%2Bbb',
            params: {
                path: ['Test Portal App 2', 'my-proxy'],
            },
            connection: {
                remoteAddress: '127.0.0.1'
            },
            headers: {
                'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/73.0.3683.103 Safari/537.36'
            },
            pluginContext,
        };

        let status = null;
        const res: any = {
            sendStatus: (s: number) => status = s,
        };

        const controller = new PortalHttpProxyController(pluginRegistry);

        await controller.forward(req, res);

        expect(status).toBeNull();
        expect(httpProxyServiceForwardMock.mock.calls.length).toBe(1);
        expect(httpProxyServiceForwardMock.mock.calls[0][2]).toBe('https://www.mashroom-server.com/api');
        expect(httpProxyServiceForwardMock.mock.calls[0][3]).toEqual({
            'X-USER-PERMISSIONS': 'edit',
        });
    });

    it('does not forwards calls if the user has not on of the restrictToRoles', async () => {
        const req: any = {
            params: {
                path: ['Test Portal App 3', 'my-proxy', 'foo'],
            },
            connection: {
                remoteAddress: '127.0.0.1'
            },
            headers: {
                'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/73.0.3683.103 Safari/537.36'
            },
            pluginContext,
        };

        let status = null;
        const res: any = {
            sendStatus: (s: number) => status = s,
        };

        const controller = new PortalHttpProxyController(pluginRegistry);

        await controller.forward(req, res);

        expect(status).toBe(403);
    });

    it('considers Portal App Config plugins when forwarding proxy calls', async () => {
        const req: any = {
            originalUrl: '/portal/web/___/proxy/Test%20Portal%20App%201/my-proxy/foo/bar?x=1',
            params: {
                path: ['Test Portal App 1', 'my-proxy', 'foo', 'bar'],
            },
            connection: {
                remoteAddress: '127.0.0.1'
            },
            headers: {
                'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/73.0.3683.103 Safari/537.36'
            },
            pluginContext,
        };

        let status = null;
        const res: any = {
            sendStatus: (s: number) => status = s,
        };

        applyPortalAppConfigToPortalApp = 'Test Portal App 1';

        const controller = new PortalHttpProxyController(pluginRegistry);

        await controller.forward(req, res);

        expect(status).toBeNull();
        expect(httpProxyServiceForwardMock.mock.calls.length).toBe(1);
        expect(httpProxyServiceForwardMock.mock.calls[0][2]).toBe('https://www.mashroom-server.com/api22/foo/bar');
        expect(httpProxyServiceForwardMock.mock.calls[0][3]).toEqual({
            'x-api-key': '123132323',
        });
    });

});
