import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import createMcpServer from '../src/mcp-server';

describe('mcp-server', () => {

    it('passes clientSideRouting to add-portal-page', async () => {
        const updateSite = jest.fn();
        const req: any = {
            host: 'localhost:1234',
            headers: {},
            pluginContext: {
                loggerFactory: () => console,
                services: {
                    core: {
                        pluginService: {
                            getPlugins: () => [],
                        }
                    },
                    portal: {
                        service: {
                            getSite: async () => ({ siteId: '1', path: '/web', title: 'Site', pages: [] }),
                            insertPage: jest.fn(),
                            updateSite,
                        }
                    },
                    i18n: {
                        service: {
                            defaultLanguage: 'en',
                        }
                    }
                }
            }
        };

        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        const server = createMcpServer(req);
        const client = new Client({ name: 'test', version: '1.0.0' });
        await server.connect(serverTransport);
        await client.connect(clientTransport);

        await client.callTool({
            name: 'add-portal-page',
            arguments: { siteId: '1', title: 'Test', route: '/test', clientSideRouting: true },
        });
        await client.close();

        expect(updateSite).toHaveBeenCalledTimes(1);
        expect(updateSite.mock.calls[0][0].pages[0].clientSideRouting).toBe(true);
    });

    it('passes waitFor to register-remote-portal-app', async () => {
        const req: any = {
            host: 'localhost:1234',
            headers: {},
            pluginContext: {
                loggerFactory: () => console,
                services: {
                    core: {
                        pluginService: {
                            getPlugins: () => [],
                            getPotentialPluginPackages: () => [],
                        }
                    },
                    remotePackageScanner: {
                        service: {
                            addOrUpdatePackageUrl: jest.fn(),
                        }
                    }
                }
            }
        };

        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        const server = createMcpServer(req);
        const client = new Client({ name: 'test', version: '1.0.0' });
        await server.connect(serverTransport);
        await client.connect(clientTransport);

        const result = await client.callTool({
            name: 'register-remote-portal-app',
            arguments: { url: 'http://foo.bar:1234/', waitFor: 1 },
        });
        await client.close();

        expect(result.content).toEqual([{
            type: 'text',
            text: 'Error: No new Apps registered on URL http://foo.bar:1234/ after 1 seconds!',
        }]);
    });

    it('passes all arguments to add-portal-site and delete-portal-site', async () => {
        const insertSite = jest.fn();
        const deleteSite = jest.fn();
        const req: any = {
            host: 'localhost:1234',
            headers: {},
            pluginContext: {
                loggerFactory: () => console,
                services: {
                    core: {
                        pluginService: {
                            getPlugins: () => [],
                        }
                    },
                    portal: {
                        service: {
                            getSite: async (siteId: string) => siteId === 'existing' ? { siteId } : null,
                            findSiteByPath: async () => null,
                            insertPage: jest.fn(),
                            insertSite,
                            deleteSite,
                        }
                    },
                    i18n: {
                        service: {
                            defaultLanguage: 'en',
                        }
                    }
                }
            }
        };

        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        const server = createMcpServer(req);
        const client = new Client({ name: 'test', version: '1.0.0' });
        await server.connect(serverTransport);
        await client.connect(clientTransport);

        await client.callTool({
            name: 'add-portal-site',
            arguments: { siteId: 'new', title: 'Test', titleTranslations: { de: 'Test DE' }, path: '/test' },
        });
        await client.callTool({
            name: 'delete-portal-site',
            arguments: { siteId: 'existing' },
        });
        await client.close();

        expect(insertSite).toHaveBeenCalledTimes(1);
        expect(insertSite.mock.calls[0][0]).toMatchObject({
            siteId: 'new',
            path: '/test',
            title: { en: 'Test', de: 'Test DE' },
        });
        expect(deleteSite).toHaveBeenCalledWith(req, 'existing');
    });

    it.each([
        ['update-portal-site', { siteId: '1', newTitle: 'Test', newTitleTranslations: { de: 'Test DE' } }, (site: any) => site.title],
        ['add-portal-page', { siteId: '1', title: 'Test', titleTranslations: { de: 'Test DE' }, route: '/test' }, (site: any) => site.pages[0].title],
        ['update-portal-page', { pageId: 'page1', newTitle: 'Test', newTitleTranslations: { de: 'Test DE' } }, (site: any) => site.pages[0].title],
    ])('passes title translations to %s', async (name, args, getTitle) => {
        const site = { siteId: '1', path: '/web', title: 'Site', pages: [{ pageId: 'page1', title: 'Page 1', friendlyUrl: '/page1' }] };
        const updateSite = jest.fn();
        const req: any = {
            host: 'localhost:1234',
            headers: {},
            pluginContext: {
                loggerFactory: () => console,
                services: {
                    core: {
                        pluginService: {
                            getPlugins: () => [],
                        }
                    },
                    portal: {
                        service: {
                            getSites: async () => [site],
                            getSite: async () => site,
                            getPage: async () => ({ pageId: 'page1' }),
                            insertPage: jest.fn(),
                            updatePage: jest.fn(),
                            updateSite,
                        }
                    },
                    i18n: {
                        service: {
                            defaultLanguage: 'en',
                        }
                    }
                }
            }
        };

        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        const server = createMcpServer(req);
        const client = new Client({ name: 'test', version: '1.0.0' });
        await server.connect(serverTransport);
        await client.connect(clientTransport);

        await client.callTool({ name, arguments: args });
        await client.close();

        expect(updateSite).toHaveBeenCalledTimes(1);
        expect(getTitle(updateSite.mock.calls[0][0])).toEqual({ en: 'Test', de: 'Test DE' });
    });
});
