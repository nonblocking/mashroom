
import path from 'path';
import {loggingUtils} from '@mashroom/mashroom-utils';
import {setPortalPluginConfig} from '../../../src/backend/context/global-portal-context';
import PortalPageController from '../../../src/backend/controllers/PortalPageController';
import type {MashroomPortalTheme, MashroomPortalLayout} from '../../../type-definitions';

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
    defaultProxyConfig: {},
    ssrConfig: {
        ssrEnable: false,
        renderTimeoutMs: 2000,
        cacheEnable: false,
        cacheTTLSec: 300,
        inlineStyles: true,
    }
});

const theme: MashroomPortalTheme = {
    name: 'my-theme',
    description: null,
    version: '1.0.0',
    lastReloadTs: Date.now(),
    engineName: 'fooEngine',
    requireEngine: () => { return {} as any; },
    resourcesRootPath: './public',
    viewsPath: './views',
};

const layout: MashroomPortalLayout = {
    name: 'my-layout',
    description: null,
    lastReloadTs: Date.now(),
    layoutId: 'test',
    layoutPath: path.resolve(__dirname, './test-layout.html'),
};

const pluginRegistry2: any = {
    themes: [theme],
    layouts: [layout],
    portalApps: [{
        name: 'Mashroom Welcome Portal App',
        defaultAppConfig: {
            firstName: 'John',
        },
    }, {
        name: 'Mashroom Welcome Portal App 2',
        defaultAppConfig: {
            firstName: 'Foo',
        },
    }],
};

const site: any = {
    siteId: 'default',
    title: 'Default Site',
    path: '/web',
    pages: [
        {
            pageId: 'test-page',
            title: 'Test Page',
            friendlyUrl: '/bar',
            subPages: [],
        },
    ],
};

const page1: any = {
    pageId: 'test-page',
    theme: 'my-theme',
    layout: 'my-layout',
    portalApps: {
        'app-area1': [{
            pluginName: 'Mashroom Welcome Portal App',
            instanceId: 'ABCDEF',
        }],
        'app-area2': [{
            pluginName: 'Portal App 2',
            instanceId: '2',
        }, {
            pluginName: 'Portal App 3',
            instanceId: '3',
        }],
    },
};

const portalAppInstance1: any = {
    pluginName: 'Mashroom Welcome Portal App',
    instanceId: 'ABCDEF',
    appConfig: {},
};

const pluginContext: any = {
    serverConfig: {
        name: 'Server',
        portal: {
            adminApp: 'admin-portal-app',
        },
    },
    loggerFactory: loggingUtils.dummyLoggerFactory,
    services: {
        portal: {
            service: {
                findSiteByPath() {
                    return site;
                },
                findPageRefByFriendlyUrl() {
                    return site.pages[0];
                },
                findPageRefByPageId(site: any, pageId: string) {
                    return pageId !== 'page-of-other-site' ? {pageId} : null;
                },
                getPage() {
                    return page1;
                },
                updatePage() { /* nothing to do */ },
                getPortalAppInstance() {
                    return portalAppInstance1;
                },
                updatePortalAppInstance() { /* nothing to do */ },
                insertPortalAppInstance() { /* nothing to do */ },
                deletePortalAppInstance() { /* nothing to do */ }
            },
        },
        security: {
            service: {
                async getUser() {
                    return {
                        username: 'admin',
                        roles: ['Administrator'],
                    };
                },
                isInRole() {
                    return true;
                },
                isAdmin() {
                    return true;
                },
                async checkResourcePermission() {
                    return true;
                }
            },
        },
        i18n: {
            service: {
                getLanguage: () => 'en',
                translate: (req: any, str: string) => str
            },
        },
    },
};

describe('PortalPageController', () => {

    it('returns all app instances on the page', (done) => {

        const req: any = {
            pluginContext,
            params: {
                pageId: 'foo',
            },
        };

        const res: any = {
            json(data: any) {
                expect(data).toEqual([
                    {
                        pluginName: 'Mashroom Welcome Portal App',
                        instanceId: 'ABCDEF',
                        areaId: 'app-area1',
                        position: 0,
                    },
                    {
                        pluginName: 'Portal App 2',
                        instanceId: '2',
                        areaId: 'app-area2',
                        position: 0,
                    }, {
                        pluginName: 'Portal App 3',
                        instanceId: '3',
                        areaId: 'app-area2',
                        position: 1,
                    },
                ]);
                done();
            },
        };

        const controller = new PortalPageController(pluginRegistry2);
        controller.getPortalAppInstances(req, res);
    });

    it.each([
        ['Site', 403, undefined],
        ['Page', 403, undefined],
        ['Portal-App', undefined, [{pluginName: 'Portal App 3', instanceId: '3', areaId: 'app-area2', position: 1}]],
    ])('considers the %s permission when returning app instances', async (restrictedType, expectedStatus, expectedInstances) => {
        const req: any = {
            pluginContext: {
                ...pluginContext,
                services: {
                    ...pluginContext.services,
                    portal: {service: {...pluginContext.services.portal.service, findSiteByPath: async () => ({siteId: 'web'})}},
                    security: {
                        service: {
                            getUser: () => null,
                            isAdmin: () => false,
                            checkResourcePermission: async (req: any, type: string, key: string) => type !== restrictedType || key === 'Portal App 3_3',
                        },
                    },
                },
            },
            params: {
                sitePath: 'web',
                pageId: 'foo',
            },
        };
        const res: any = {json: jest.fn(), sendStatus: jest.fn()};

        await new PortalPageController(pluginRegistry2).getPortalAppInstances(req, res);

        expect(res.sendStatus.mock.calls[0]?.[0]).toBe(expectedStatus);
        expect(res.json.mock.calls[0]?.[0]).toEqual(expectedInstances);
    });

    it('does not return app instances if the page is not part of the site', async () => {
        const req: any = {
            pluginContext,
            params: {
                sitePath: 'web',
                pageId: 'page-of-other-site',
            },
        };
        const res: any = {json: jest.fn(), sendStatus: jest.fn()};

        await new PortalPageController(pluginRegistry2).getPortalAppInstances(req, res);

        expect(res.sendStatus).toHaveBeenCalledWith(404);
        expect(res.json).not.toHaveBeenCalled();
    });

    it('adds a new app instances to an app area on the page', (done) => {

        const req: any = {
            pluginContext,
            params: {
                pageId: 'foo',
            },
            body: {
                pluginName: 'Mashroom Welcome Portal App 2',
                areaId: 'app-area1',
                appConfig: {
                    foo: 'bar',
                },
            },
        };

        const res: any = {
            json(data: any) {
                expect(data.pluginName).toBe('Mashroom Welcome Portal App 2');
                expect(data.position).toBe(1);
                done();
            },
        };

        const controller = new PortalPageController(pluginRegistry2);
        controller.addPortalApp(req, res);
    });

    it('adds a new app instances to an app area at a given position on the page', (done) => {

        const req: any = {
            pluginContext,
            params: {
                pageId: 'foo',
            },
            body: {
                pluginName: 'Mashroom Welcome Portal App 2',
                areaId: 'app-area1',
                position: 0,
                appConfig: {
                    foo: 'bar',
                },
            },
        };

        const res: any = {
            json(data: any) {
                expect(data.pluginName).toBe('Mashroom Welcome Portal App 2');
                expect(data.position).toBe(0);
                done();
            },
        };

        const controller = new PortalPageController(pluginRegistry2);
        controller.addPortalApp(req, res);
    });

    it('updates an app instance', (done) => {

        const webApp: any = {
        };

        const req: any = {
            pluginContext,
            params: {
                pageId: 'foo',
                pluginName: 'Mashroom Welcome Portal App',
                portalAppInstanceId: 'ABCDEF',
            },
            body: {
                areaId: 'app-area2',
                position: 1,
                appConfig: {
                    foo: 'm',
                },
            },
        };

        const res: any = {
            end() {
                done();
            },
        };

        const controller = new PortalPageController(pluginRegistry2);
        controller.updatePortalApp(req, res);
    });

    it('removes an app instance', (done) => {

        const req: any = {
            pluginContext,
            params: {
                pageId: 'foo',
                pluginName: 'Portal App 2',
                portalAppInstanceId: '2',
            },
        };

        const res: any = {
            end() {
                done();
            },
        };

        const controller = new PortalPageController(pluginRegistry2);
        controller.removePortalApp(req, res);
    });
});
