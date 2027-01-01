import addPortalSite from '../../../src/tools/sites/add-portal-site';

const insertPageMock = jest.fn();
const insertSiteMock = jest.fn();

const existingSite = { siteId: '1', path: '/web', title: 'Default Site', pages: [] };

const pluginContext: any = {
    loggerFactory: () => console,
    services: {
        core: {
            pluginService: {
                getPlugins: () => [],
            }
        },
        portal: {
            service: {
                getSite: async (siteId: string) => siteId === existingSite.siteId ? existingSite : null,
                findSiteByPath: async (path: string) => path === existingSite.path ? existingSite : null,
                getThemes: () => [{ name: 'Theme 1' }, { name: 'Theme 2' }],
                getLayouts: () => [
                    { name: 'Plugin A Layout 1', layoutId: 'Layout 1' },
                    { name: 'Plugin A Same', layoutId: 'Same' },
                    { name: 'Plugin B Same', layoutId: 'Same' },
                ],
                insertPage: insertPageMock,
                insertSite: insertSiteMock,
            }
        },
        i18n: {
            service: {
                defaultLanguage: 'en',
                availableLanguages: ['en', 'de'],
            }
        }
    }
};

const req: any = {
    host: 'localhost:1234',
    headers: {},
    pluginContext,
};

describe('add-portal-site', () => {

    beforeEach(() => {
        insertPageMock.mockClear();
        insertSiteMock.mockClear();
    });

    it('adds a site with a home page', async () => {
        const result = await addPortalSite(req)({
            siteId: 'my-site',
            title: 'New Site',
            titleTranslations: {
                de: 'Neue Site',
            },
            path: '/new',
            defaultLayout: 'Layout 1',
            defaultTheme: 'Theme 2',
        });

        expect(insertPageMock).toHaveBeenCalledTimes(1);
        const {pageId} = insertPageMock.mock.calls[0][0];
        expect(pageId).toBeTruthy();

        expect(insertSiteMock).toHaveBeenCalledTimes(1);
        expect(insertSiteMock).toHaveBeenCalledWith({
            siteId: 'my-site',
            title: {
                en: 'New Site',
                de: 'Neue Site',
            },
            path: '/new',
            defaultLayout: 'Plugin A Layout 1',
            defaultTheme: 'Theme 2',
            pages: [{
                pageId,
                title: 'Home',
                friendlyUrl: '/',
            }],
        });

        expect(result.content).toEqual([{
            type: 'text',
            text: `New site created with ID "my-site". Site URL: http://localhost:1234/portal/new. A home page with ID "${pageId}" and route "/" has been created as well.`,
        }]);
    });

    it('generates a site ID if none is given', async () => {
        const result = await addPortalSite(req)({ title: 'New Site', path: '/new' });

        const {siteId} = insertSiteMock.mock.calls[0][0];
        expect(siteId).toMatch(/^[0-9a-f-]{36}$/);
        expect((result.content[0] as any).text).toContain(`New site created with ID "${siteId}"`);
    });

    it.each([
        ['a path without leading slash', { path: 'new' }, 'Error: The Site path must start with a slash'],
        ['a path with multiple slashes', { path: '/new/site' }, 'Error: The Site path must not contain a slash except the one at the beginning'],
        ['an existing path', { path: '/web' }, 'Error: The path "/web" is already used by the site with ID "1".'],
        ['an existing site ID', { siteId: '1' }, 'Error: A site with ID "1" already exists.'],
        ['an unknown layout', { defaultLayout: 'Unknown' }, 'Error: No layout "Unknown" found'],
        ['an ambiguous layout', { defaultLayout: 'Same' }, 'Error: Layout "Same" is ambiguous'],
        ['an unknown theme', { defaultTheme: 'Unknown' }, 'Error: No theme "Unknown" found'],
    ])('rejects %s without changing anything', async (_, input, expectedError) => {
        const result = await addPortalSite(req)({ title: 'New Site', path: '/new', ...input });

        expect((result.content[0] as any).text).toContain(expectedError);
        expect(insertPageMock).not.toHaveBeenCalled();
        expect(insertSiteMock).not.toHaveBeenCalled();
    });
});
