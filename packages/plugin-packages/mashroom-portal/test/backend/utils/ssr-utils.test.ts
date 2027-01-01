
import nock from 'nock';
import {loggingUtils} from '@mashroom/mashroom-utils';
import context, {setPortalPluginConfig} from '../../../src/backend/context/global-portal-context';
import {renderServerSide, renderInlineStyleForServerSideRenderedApps} from '../../../src/backend/utils/ssr-utils';

setPortalPluginConfig({
    path: '/portal',
    adminApp: 'admin-portal-app',
    defaultTheme: 'foo',
    defaultLayout: 'foo',
    authenticationExpiration: {
        warnBeforeExpirationSec: 60,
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
        ssrEnable: true,
        renderTimeoutMs: 2000,
        cacheEnable: true,
        cacheTTLSec: 300,
        inlineStyles: true,
    }
});

const portalApps = [
    {
        name: 'Test App 1',
        ssrBootstrap: `${__dirname}/ssr-bootstrap.js`,
        resourcesRootUrl: `file://${__dirname}`,
        resources: {
            js: ['bundle.js'],
            css: ['style.css'],
        },
    },
    {
        name: 'Test App 2',
        ssrBootstrap: null,
    },
    {
        name: 'Test App 3',
        ssrInitialHtmlUrl: 'http://localhost:1234/ssr-test',
    },
    {
        name: 'Test App 4',
        ssrBootstrap: `${__dirname}/ssr-bootstrap2.js`,
    },
    {
        name: 'Test App 5',
        ssrInitialHtmlUrl: 'http://localhost:2345/ssr-test',
    },
    {
        name: 'Test App 6',
        ssrBootstrap: `${__dirname}/ssr-bootstrap3.js`,
    },
    {
        name: 'Shared App',
        ssrBootstrap: `${__dirname}/ssr-bootstrap.js`,
        cachingConfig: {ssrHtml: 'same-config'},
    },
    {
        name: 'Shared Embedding App',
        ssrBootstrap: `${__dirname}/ssr-bootstrap-embedding.js`,
        cachingConfig: {ssrHtml: 'same-config'},
    },
    {
        name: 'Uncached App',
        ssrBootstrap: `${__dirname}/ssr-bootstrap.js`,
        cachingConfig: {ssrHtml: 'never'},
    },
    {
        name: 'Restricted App',
        defaultRestrictViewToRoles: ['Role1'],
        resources: {},
    },
];

portalApps.forEach((app) => context.pluginRegistry.registerPortalApp(app as any));

const pluginContext: any = {
    loggerFactory: loggingUtils.dummyLoggerFactory,
    serverInfo: {
        devMode: false,
    },
    services: {
        portal: {
            service: {
                getPortalApps() {
                    return portalApps;
                }
            },
        },
        security: {
            service: {
                getUser() {
                    return {
                        username: 'test',
                        displayName: 'Test User',
                        email: 'test@test.com',
                        roles: ['Role1'],
                    };
                },
                isAdmin() {
                    return false;
                }
            },
        },
        i18n: {
            service: {
                getLanguage: () => 'en',
                availableLanguages: ['en', 'fr', 'de'],
            }
        },
        memorycache: {
            service: {
                get: (region: string, key: string) => {
                    if (key === '926b08bb6908f3b6ae95ec083d5c2b9c3d15d33f28ecb4fbd0f1d43d13b043c2') {
                        return 'content from cache';
                    }

                    return null;
                },
                set: () => { /* nothing to do */ },
            }
        }
    }
};

const pluginRegistry: any = {
    portalAppEnhancements: [{
        name: 'Test App 5 Config',
        plugin: {
            applyTo: (name: string) => name === 'Test App 5',
            addSSRRouteRequestHeaders: () => ({
               'x-api-key': '2sfsdfdsf',
            }),
        }
    }],
};

const noopRenderEmbeddedPortalAppsFn = async () => { throw new Error('Not implemented'); };

describe('ssr-utils', () => {


    it('returns null if the App has no SSR bootstrap', async () => {
        const portalAppSetup: any = {};
        const req: any  = {
            pluginContext,
        };
        const logger = loggingUtils.dummyLoggerFactory();
        const html = await renderServerSide('Test App 2', portalAppSetup, noopRenderEmbeddedPortalAppsFn, pluginRegistry, req, logger);
        expect(html).toBeFalsy();
    });

    it('returns the HTML from a local SSR bootstrap', async () => {
        const portalAppSetup: any = {};
        const req: any  = {
            pluginContext,
        };
        const logger = loggingUtils.dummyLoggerFactory();

        const html = await renderServerSide('Test App 1', portalAppSetup, noopRenderEmbeddedPortalAppsFn, pluginRegistry, req, logger);

        expect(html).toBeTruthy();
        expect(html).toEqual({
            html: 'this is a test',
            injectHeadScript: [],
            embeddedPortalPageApps: {},
        });
    });

    it('returns a render result from a local SSR bootstrap', async () => {
        const portalAppSetup: any = {};
        const req: any  = {
            pluginContext,
        };
        const logger = loggingUtils.dummyLoggerFactory();

        const renderResult = await renderServerSide('Test App 4', portalAppSetup, noopRenderEmbeddedPortalAppsFn, pluginRegistry, req, logger);

        expect(renderResult).toBeTruthy();
        expect(renderResult).toEqual({
            html: '<p>server side rendered html</p>',
            injectHeadScript: ['alert("foo")'],
            embeddedPortalPageApps: {},
        });
    });

    it('escapes script tags in injectHeadScript', async () => {
        const portalAppSetup: any = {};
        const req: any  = {
            pluginContext,
        };
        const logger = loggingUtils.dummyLoggerFactory();

        const renderResult = await renderServerSide('Test App 6', portalAppSetup, noopRenderEmbeddedPortalAppsFn, pluginRegistry, req, logger);

        expect(renderResult).toBeTruthy();
        expect(renderResult).toEqual({
            html: '<p>server side rendered html</p>',
            injectHeadScript: ['window.server_side_state = { "foo": 2, "username": "\\u003c/script>\\u003cscript>alert(\\"XSS!\\");\\u003c/script>" }'],
            embeddedPortalPageApps: {},
        });
    });

    it('returns the HTML from a remote SSR route', async () => {
        let body;

        nock('http://localhost:1234')
            .post('/ssr-test', (b) => { body = b; return true; })
            .reply(200, 'this is a remote test');

        const portalAppSetup: any = {
            theSetup: 1,
        };
        const req: any  = {
            path: '/the-path',
            query: {
                q: 'foo'
            },
            pluginContext,
        };
        const logger = loggingUtils.dummyLoggerFactory();

        const html = await renderServerSide('Test App 3', portalAppSetup, noopRenderEmbeddedPortalAppsFn, pluginRegistry, req, logger);

        expect(body).toMatchObject({
            originalRequest: {
                path: '/the-path',
                queryParameters: {
                    q: 'foo'
                }
            },
            portalAppSetup: {
                theSetup: 1,
            }
        });
        expect(html).toBeTruthy();
        expect(html).toEqual({
            html: 'this is a remote test',
            injectHeadScript: [],
            embeddedPortalPageApps: {},
        });
    });

    it('considers enhancement plugins when fetching the initial SSR HTML', async () => {
        let headers;

        nock('http://localhost:2345')
            .post('/ssr-test')
            .reply(function () {
                headers = this.req.headers;
                return [200, 'this is a remote test'];
            });

        const portalAppSetup: any = {
            theSetup: 1,
        };
        const req: any  = {
            path: '/the-path',
            query: {
                q: 'foo'
            },
            pluginContext,
        };
        const logger = loggingUtils.dummyLoggerFactory();

        const html = await renderServerSide('Test App 5', portalAppSetup, noopRenderEmbeddedPortalAppsFn, pluginRegistry, req, logger);

        expect(headers).toEqual({
            'content-type': 'application/json',
            host: 'localhost:2345',
            'x-api-key': '2sfsdfdsf'
        });
        expect(html).toBeTruthy();
    });

    it('returns the HTML a SSR bootstrap that embeds other Apps', async () => {
        nock('http://localhost:1234')
            .post('/ssr-test')
            .reply(200, {
                html: '<div><h1>Test Composite App</h1><div id="embedded-app-host"></div></div>',
                embeddedApps: [
                    {
                        pluginName: 'Test App 1',
                        appConfig: {},
                        appAreaId: 'embedded-app-host',
                    }
                ]
            }, { 'Content-Type': 'application/json'});

        const portalAppSetup: any = {};
        const req: any  = {
            pluginContext,
            params: {
                sitePath: 'foo',
            }
        };
        const logger = loggingUtils.dummyLoggerFactory();

        let hostHtml;
        let portalPageApps;
        const embeddedPortalAppsRenderer = async (html: string, apps: any) => {
            hostHtml = html;
            portalPageApps = apps;
            return {
                resultHtml: `<div>wooohooo</div>`,
                serverSideRenderingInjectHeadScript: ['alert("foo")'],
                serverSideRenderedApps: [],
                embeddedPortalPageApps: {},
            };
        };

        const ssrRenderResult = await renderServerSide('Test App 3', portalAppSetup, embeddedPortalAppsRenderer, pluginRegistry, req, logger);

        expect(ssrRenderResult).toBeTruthy();
        expect(ssrRenderResult!.injectHeadScript.length).toBe(1);
        expect(hostHtml).toBe('<div><h1>Test Composite App</h1><div id="embedded-app-host"></div></div>');
        expect(portalPageApps).toBeTruthy();
        expect(portalPageApps!['embedded-app-host'].length).toBe(1);
        expect(portalPageApps!['embedded-app-host'][0].instanceId).toContain('__ssr_embedded___');
    });

    it('returns null if the rendering takes too long', async () => {
        nock('http://localhost:1234')
            .post('/ssr-test')
            .delay(2500)
            .reply(200, 'this is a remote test');

        const portalAppSetup: any = {};
        const req: any  = {
            pluginContext,
        };
        const logger = loggingUtils.dummyLoggerFactory();
        const html = await renderServerSide('Test App 3', portalAppSetup, noopRenderEmbeddedPortalAppsFn, pluginRegistry, req, logger);
        expect(html).toBeFalsy();
    });

    it('returns the HTML from cache', async () => {
        const portalAppSetup1: any = {
            lang: 'en',
            appConfig: {
                cacheTest: 1,
            }
        };
        const portalAppSetup2: any = {
            lang: 'de',
            appConfig: {
                cacheTest: 1,
            }
        };
        const req: any  = {
            pluginContext,
        };
        const logger = loggingUtils.dummyLoggerFactory();

        const html1 = await renderServerSide('Test App 3', portalAppSetup1, noopRenderEmbeddedPortalAppsFn, pluginRegistry, req, logger);
        const html2 = await renderServerSide('Test App 3', portalAppSetup2, noopRenderEmbeddedPortalAppsFn, pluginRegistry, req, logger);

        expect(html1).toBeTruthy();
        expect(html1).toEqual('content from cache');
        // Different language
        expect(html2).toBeFalsy();
    });

    describe('cache', () => {
        const user1 = {username: 'user1', email: 'user1@test.com', roles: ['Role1', 'Role2']};
        const user2 = {username: 'user2', email: 'user2@test.com', roles: []};

        let cache: Map<string, any>;
        beforeEach(() => {
            cache = new Map();
        });

        const render = async (pluginName: string, user: any) => {
            const req: any = {
                params: {sitePath: 'web'},
                pluginContext: {
                    ...pluginContext,
                    services: {
                        ...pluginContext.services,
                        security: {service: {getUser: () => user, isAdmin: () => false}},
                        memorycache: {service: {
                            get: async (region: string, key: string) => cache.get(key),
                            set: async (region: string, key: string, value: any) => { cache.set(key, value); },
                        }},
                    },
                },
            };
            const renderEmbeddedApps = async (html: string) => ({
                resultHtml: html, serverSideRenderingInjectHeadScript: [], serverSideRenderedApps: [], embeddedPortalPageApps: {},
            });
            const setup: any = {appId: '1', lang: 'en', appConfig: {}};
            return renderServerSide(pluginName, setup, renderEmbeddedApps, pluginRegistry, req, loggingUtils.dummyLoggerFactory());
        };

        it('shares results between users with policy same-config', async () => {
            const result = await render('Shared App', user1);

            expect(await render('Shared App', user2)).toBe(result);
            expect(cache.size).toBe(1);
        });

        it('never shares results with embedded Apps between users', async () => {
            const result1 = await render('Shared Embedding App', user1);
            const result2 = await render('Shared Embedding App', user2);

            expect(result1!.embeddedPortalPageApps['embedded-app-host'][0].appSetup.user.email).toBe('user1@test.com');
            expect(result2!.embeddedPortalPageApps).toEqual({});
            // Still cached per user
            expect(await render('Shared Embedding App', user1)).toBe(result1);
        });

        it('does not use cached results if the roles of the user changed', async () => {
            const result = await render('Test App 1', user1);

            expect(await render('Test App 1', {...user1, roles: ['Role2', 'Role1']})).toBe(result);
            expect(await render('Test App 1', {...user1, roles: ['Role1']})).not.toBe(result);
        });

        it('distinguishes between guests and a user with name anonymous', async () => {
            const result = await render('Test App 1', null);

            expect(await render('Test App 1', null)).toBe(result);
            expect(await render('Test App 1', {username: 'anonymous', roles: []})).not.toBe(result);
        });

        it('does not cache results with policy never', async () => {
            await render('Uncached App', user1);

            expect(cache.size).toBe(0);
        });
    });

    it('renders the inline CSS styles', async () => {
        const req: any  = {
            pluginContext,
        };
        const logger = loggingUtils.dummyLoggerFactory();
        const result = await renderInlineStyleForServerSideRenderedApps(['Test App 1', 'Test App 3'], req, logger);
        expect(result).toBeTruthy();
        expect(result.headerContent).toBeTruthy();
        expect(result.headerContent).toContain('color: red;');
        expect(result.includedAppStyles).toEqual(['Test App 1']);
    });
});
