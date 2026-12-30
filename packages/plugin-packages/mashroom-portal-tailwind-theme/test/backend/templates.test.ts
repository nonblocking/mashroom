import {resolve} from 'path';
import express from 'express';
import mashroomBootstrap from '../../src/backend/mashroom-bootstrap';

import type {
    MashroomPortalAppErrorRenderModel,
    MashroomPortalAppWrapperRenderModel,
    MashroomPortalPageRenderModel
} from '@mashroom/mashroom-portal/type-definitions';

describe('Theme templates', () => {

    const pluginContext: any = {
        loggerFactory: () => console,
        serverConfig: {},
        serverInfo: {
            version: '5.5.5',
        }
    };
    const pluginContextHolder = {
        getPluginContext: () => pluginContext,
    };
    const pluginConfig = {
        logoImageUrl: '/test-logo.svg',
        styleFile: resolve(__dirname, 'extra-style.css'),
        showPortalAppHeaders: true,
        showEnvAndVersions: true,
    };

    const app = express();

    const renderTemplate = (templateName: string, model: any) =>
        new Promise<string>((resolve, reject) => {
            app.render(templateName, model, (err, html) =>
                err ? reject(err) : resolve(html)
            );
        });

    const setupTheme = async (extraConfig: Record<string, unknown>) => {
        const {engineFactory, engineName} = await mashroomBootstrap('test', {...pluginConfig, ...extraConfig}, pluginContextHolder);
        app.engine('handlebars', engineFactory());
        app.set('view engine', engineName);
        app.set('views', resolve(__dirname, '../../views'));
    };

    // The theme params are global, so reset them before every test
    beforeEach(() => setupTheme({spaMode: false}));

    // Collapses whitespace, so the assertions don't depend on the template formatting
    const normalizeHtml = (html: string) => html.replace(/\s+/g, ' ').replace(/> /g, '>').replace(/ </g, '<');

    const portalPageRenderModel: MashroomPortalPageRenderModel = {
        portalName: 'Test Portal',
        siteBasePath: '/portal/web',
        apiBasePath: '/portal/web/___/api',
        resourcesBasePath: '/portal/web/___/theme/test',
        adminApp: null,
        lang: 'en',
        availableLanguages: ['en', 'de'],
        messages: (key: string) => key,
        user: {
            guest: false,
            admin: false,
            username: 'ada',
            displayName: 'Ada Lovelace',
            roles: [],
        },
        csrfToken: 'test-csrf-token',
        lastThemeReloadTs: 0,
        themeVersionHash: 'abcdef',
        site: {
            siteId: 'test-site',
            title: 'Test Site',
            path: '/web',
            pages: [
                {
                    pageId: 'home',
                    title: 'Home',
                    friendlyUrl: '/',
                    subPages: [],
                },
                {
                    pageId: 'products',
                    title: 'Products',
                    friendlyUrl: '/products',
                    subPages: [
                        {
                            pageId: 'product-a',
                            title: 'Product A',
                            friendlyUrl: '/products/a',
                        },
                    ],
                },
                {
                    pageId: 'secret',
                    title: 'Secret Page',
                    friendlyUrl: '/secret',
                    hidden: true,
                },
            ],
        },
        page: {
            pageId: 'home',
            title: 'Home',
            friendlyUrl: '/',
        },
        portalResourcesHeader: '',
        portalResourcesFooter: '',
        pageContent: '<div class="row"><div class="mashroom-portal-app-area col-md-12" id="app-area1"></div></div>',
        userAgent: {
            browser: {
                name: 'Firefox',
                version: '140',
            },
            os: {
                name: undefined,
            },
        },
    };

    it('renders the portal template', async () => {
        const html = normalizeHtml(await renderTemplate('portal', portalPageRenderModel));

        expect(html).toContain('<title>Test Site - Home</title>');
        expect(html).toContain('<h1>Test Site</h1>');
        expect(html).toContain('<div class="user-name">Ada Lovelace</div>');

        // Navigation: active page, nested sub page, no hidden page
        expect(html).toContain(
            '<nav id="navigation"><ul class="nav flex-column">' +
                '<li class="nav-item"><a class="nav-link active" href="" onclick="return false">Home</a></li>' +
                '<li class="nav-item"><a class="nav-link" href="/portal/web/products">Products</a>' +
                    '<ul class="nav flex-column">' +
                        '<li class="nav-item"><a class="nav-link" href="/portal/web/products/a">Product A</a></li>' +
                    '</ul>' +
                '</li>' +
            '</ul></nav>'
        );
        expect(html).not.toContain('Secret Page');

        // Theme config: custom logo and extra style
        expect(html).toContain('<div class="logo"><img src="/test-logo.svg" alt="Logo"/></div>');
        expect(html).toMatch(/<head>.*<style>\s*body \{ color: red; }\s*<\/style>.*<\/head>/);

        expect(html).toContain(
            `<div id="portal-page-content" class="mashroom-portal-apps-container container-fluid">${portalPageRenderModel.pageContent}</div>`
        );
    });

    it('renders the navigation for dynamic page loading if spaMode is true', async () => {
        await setupTheme({spaMode: true});

        const html = normalizeHtml(await renderTemplate('portal', portalPageRenderModel));

        // All links, including the active one, must replace the page content and have the real URL as fallback
        const link = (cssClass: string, pageId: string, url: string, title: string) =>
            `<a class="${cssClass}" href="${url}" onclick="return replacePageContent('${pageId}', '${url}')" data-mr-page-id="${pageId}">${title}</a>`;

        expect(html).toContain(
            '<nav id="navigation"><ul class="nav flex-column">' +
            `<li class="nav-item">${link('nav-link active', 'home', '/portal/web/', 'Home')}</li>` +
            `<li class="nav-item">${link('nav-link', 'products', '/portal/web/products', 'Products')}` +
            '<ul class="nav flex-column">' +
            `<li class="nav-item">${link('nav-link', 'product-a', '/portal/web/products/a', 'Product A')}</li>` +
            '</ul>' +
            '</li>' +
            '</ul></nav>'
        );
        expect(html).not.toContain('Secret Page');
    });

    it('renders the appWrapper template', async () => {
        const model: MashroomPortalAppWrapperRenderModel = {
            appId: 'app-1',
            pluginName: 'Test App',
            safePluginName: 'test-app',
            title: 'My Test App',
            appSSRHtml: null,
            messages: (key: string) => key,
        };

        const html = normalizeHtml(await renderTemplate('appWrapper', model));

        expect(html).toContain('<div data-mr-app-id="app-1" data-mr-app-name="Test App" class="mashroom-portal-app-wrapper portal-app-test-app">');
        expect(html).toContain('<div data-mr-app-content="title" class="mashroom-portal-app-header-title">My Test App</div>');
        expect(html).toContain('<div data-mr-app-content="app" class="mashroom-portal-app-host"><div class="mashroom-portal-app-loading"><span/></div></div>');
    });

    it('renders the appWrapper template server-side', async () => {
        const model: MashroomPortalAppWrapperRenderModel = {
            appId: 'app-1',
            pluginName: 'Test App',
            safePluginName: 'test-app',
            title: 'My Test App',
            appSSRHtml: '<div class="ssr">Hello from the server</div>',
            messages: (key: string) => key,
        };

        const html = normalizeHtml(await renderTemplate('appWrapper', model));

        expect(html).toContain('<div data-mr-app-content="title" class="mashroom-portal-app-header-title">My Test App</div>');
        // The SSR html must not be escaped and replaces the loading placeholder
        expect(html).toContain(`<div data-mr-app-content="app" class="mashroom-portal-app-host">${model.appSSRHtml}</div>`);
        expect(html).not.toContain('mashroom-portal-app-loading');
    });

    it('renders the appError template', async () => {
        const model: MashroomPortalAppErrorRenderModel = {
            appId: 'app-1',
            pluginName: 'Test App',
            safePluginName: 'test-app',
            title: 'My Test App',
            errorMessage: 'Something went wrong',
            messages: (key: string) => key === 'portalAppLoadingFailed' ? 'Loading ${name} failed' : key,
        };

        const html = normalizeHtml(await renderTemplate('appError', model));

        expect(html).toContain('<div class="mashroom-portal-app-loading-error">Something went wrong</div>');
        expect(html).not.toContain('Loading My Test App failed');
    });

    it('renders the appError template no message', async () => {
        const model: MashroomPortalAppErrorRenderModel = {
            appId: 'app-1',
            pluginName: 'Test App',
            safePluginName: 'test-app',
            title: 'My Test App',
            errorMessage: null,
            messages: (key: string) => key === 'portalAppLoadingFailed' ? 'Loading ${name} failed' : key,
        };

        const html = normalizeHtml(await renderTemplate('appError', model));

        expect(html).toContain('<div class="mashroom-portal-app-loading-error">Loading My Test App failed</div>');
    });

});
