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
});
