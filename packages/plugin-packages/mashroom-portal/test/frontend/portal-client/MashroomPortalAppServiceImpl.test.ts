
import MashroomPortalAppServiceImpl from '../../../src/frontend/portal-client/js/MashroomPortalAppServiceImpl';

describe('MashroomPortalAppServiceImpl', () => {

    const mockRestService: any = {
        withBasePath: () => mockRestService,
    };
    let loadedScripts: Array<string> = [];
    let loadedStyles: Array<string> = [];
    const mockResourceManager: any = {
        loadJs: (js: string) => {
            loadedScripts.push(js);
            return Promise.resolve();
        },
        loadStyle: (style: string) => {
            loadedStyles.push(style);
            return Promise.resolve();
        }
    };
    const mockImportManager: any = {
        addImportMap: jest.fn(),
    };

    beforeEach(() => {
        loadedScripts = [];
        loadedStyles = [];
    });

    it('loads the Portal App resources in the correct order', async () => {
        const portalAppService = new MashroomPortalAppServiceImpl(mockRestService, mockResourceManager, mockImportManager);

        const portalApp = {
            appSetup: {
                sharedResourcesBasePath: 'http://localhost:5050/shared',
                sharedResources: {
                    js: ['shared1.js', 'shared2.js'],
                    css: ['shared-style.css'],
                },
                resourcesBasePath: 'http://localhost:5050/app1',
                resources: {
                    moduleSystem: 'none',
                    js: ['bundle1.js', 'bundle2.js'],
                    css: ['style.css'],
                },
            }
        };

        // @ts-ignore
        await portalAppService._loadResources(portalApp);

        expect(loadedScripts.length).toBe(4);
        expect(loadedScripts).toEqual([
            'http://localhost:5050/shared/js/shared1.js',
            'http://localhost:5050/shared/js/shared2.js',
            'http://localhost:5050/app1/bundle1.js?v=undefined',
            'http://localhost:5050/app1/bundle2.js?v=undefined',
        ]);
        expect(loadedStyles.length).toBe(2);
        expect(loadedStyles).toEqual([
            'http://localhost:5050/shared/css/shared-style.css',
            'http://localhost:5050/app1/style.css?v=undefined',
        ]);
    });

    describe('HTML escaping', () => {
        const evil = '<img src=x onerror="alert(1)">$&';
        const escaped = '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;$&amp;';
        const createElement = (): any => ({
            innerHTML: '',
            style: {},
            classList: {add: () => { /* ignore */ }, remove: () => { /* ignore */ }},
            addEventListener: () => { /* ignore */ },
            appendChild: () => { /* ignore */ },
        });
        const originalDocument = (global as any).document;

        afterEach(() => {
            (global as any).document = originalDocument;
        });

        it('escapes App name and title in templates', () => {
            const service: any = new MashroomPortalAppServiceImpl(mockRestService, mockResourceManager, mockImportManager);
            const template = '<div id="__APP_ID__" data-name="__PLUGIN_NAME__" class="__SAFE_PLUGIN_NAME__">__TITLE__</div>';

            expect(service._processTemplate(template, '1', evil, 'Foo & Bar')).toBe(
                `<div id="1" data-name="${escaped}" class="${escaped.replace(/ /g, '-')}">Foo &amp; Bar</div>`);
            expect(service._processTemplate('__TITLE__', '1', evil, null)).toBe(escaped);
        });

        it('escapes the modal title', () => {
            const service: any = new MashroomPortalAppServiceImpl(mockRestService, mockResourceManager, mockImportManager);
            const elements: Record<string, any> = {};
            (global as any).document = {
                getElementById: (id: string) => elements[id] = elements[id] ?? createElement(),
                addEventListener: () => { /* ignore */ },
            };

            service._showModalOverlay({portalAppWrapperElement: createElement()}, evil);

            expect(elements['mashroom-portal-modal-overlay-title'].innerHTML).toBe(`<span>${escaped}</span>`);
        });

        it('escapes the App infos', () => {
            const service: any = new MashroomPortalAppServiceImpl(mockRestService, mockResourceManager, mockImportManager);
            const infoElement = createElement();
            (global as any).document = {createElement: () => infoElement};
            jest.spyOn(service, 'loadedPortalApps', 'get').mockReturnValue([{pluginName: evil, version: evil, portalAppWrapperElement: createElement()}]);
            jest.spyOn(service, 'getAppStats').mockReturnValue(null);
            jest.spyOn(service, '_fixAppInfoOverlaps').mockReturnValue(undefined);

            service.showAppInfos();

            expect(infoElement.innerHTML).toContain(`<div class="portal-app-name">${escaped}</div>`);
            expect(infoElement.innerHTML).toContain(`v${escaped}`);
        });
    });

});
