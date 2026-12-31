import {resolve} from 'path';
import {loggingUtils} from '@mashroom/mashroom-utils';
import nock from 'nock';
import MashroomOpenMicrofrontendsPluginPackageDefinitionBuilder from '../../src/def-builder/MashroomOpenMicrofrontendsPluginPackageDefinitionBuilder';
import type {MashroomPluginScannerHints} from '@mashroom/mashroom/type-definitions';

describe('MashroomOpenMicrofrontendsPluginPackageDefinitionBuilder', () => {

    it('builds an definition for a OpenMicrofrontends descriptor', async () => {
        nock('http://localhost:3333')
            .get('/microfrontends.yaml')
            .replyWithFile(200, resolve(__dirname, '../mock/description.yaml'));

        const scannerHints: MashroomPluginScannerHints = {
            packageName: 'my-omf-microfrontend',
            packageVersion: '1.0.1',
        };

        const builder = new MashroomOpenMicrofrontendsPluginPackageDefinitionBuilder(loggingUtils.dummyLoggerFactory);

        const definitions = await builder.buildDefinition(new URL('http://localhost:3333'), scannerHints);

        expect(definitions).toBeTruthy();
        expect(definitions?.length).toBe(1);

        const definition = definitions![0];

        expect(definition).toBeTruthy();
        expect(definition.packageUrl.toString()).toBe('http://localhost:3333/');
        expect(definition.meta).toEqual({
            author: 'OpenMicrofrontends',
            description: 'Example definition of microfrontends for testing',
            homepage: null,
            license: null,
            name: 'my-omf-microfrontend',
            version: '1.0.1'
        });
        expect(definition.definition).toEqual({
            buildManifestPath: '/build.yaml',
            plugins: [
                {
                    name: 'My First Microfrontend',
                    type: 'portal-app2',
                    clientBootstrap: 'startMyFirstMicrofrontend',
                    remote: {
                        resourcesRoot: '/',
                        ssrInitialHtmlPath: '/ssr'
                    },
                    resources: {
                        moduleSystem: 'ESM',
                        importMap: {
                            imports: {
                                externalModule1: 'https://ga.jspm.io/npm:externalModule1@1.2.2/index.js',
                                externalModule2: 'https://ga.jspm.io/npm:externalModule2@5.1.8/index.js'
                            }
                        },
                        js: [
                            'Microfrontend.js'
                        ],
                        css: [
                            'styles.css'
                        ],
                    },
                    defaultConfig: {
                        title: {
                            de: 'Mein erstes Microfrontend',
                            en: 'My First Microfrontend'
                        },
                        description: 'An example microfrontend that shows all the features of the OpenMicrofrontends schema',
                        defaultRestrictViewToRoles: [
                            'role3'
                        ],
                        rolePermissions: {
                            deleteCustomer: [
                                'role1',
                                'role2'
                            ]
                        },
                        metaInfo: {
                            openMicrofrontends: true,
                            myCustomProperty: 'myCustomValue',
                        },
                        proxies: {
                            proxy1: {
                                restrictToRoles: [
                                    'role4',
                                    'role5'
                                ],
                                targetPath: '/api'
                            },
                            proxy2: {
                                targetUri: 'https://localhost:1234/api'
                            }
                        },
                        appConfig: {
                            customerId: '1000'
                        },
                    },
                }
            ]
        });
    });

    describe('open-microfrontends.org/description-path hint', () => {
        const remoteHost = 'http://localhost:3333';
        const descriptionFile = resolve(__dirname, '../mock/description.yaml');
        const logger: any = {
            debug: jest.fn(),
            info: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
        };

        // The mapping of the mock description logs warnings as well
        const getPathWarnings = () => logger.warn.mock.calls.map(([message]: [string]) => message)
            .filter((message: string) => message.includes('configured path'));

        const buildDefinition = (descriptionPath: string) =>
            new MashroomOpenMicrofrontendsPluginPackageDefinitionBuilder((() => logger) as any).buildDefinition(new URL(remoteHost), {
                packageName: 'my-omf-microfrontend',
                packageVersion: '1.0.1',
                'open-microfrontends.org/description-path': descriptionPath,
            });

        beforeEach(() => {
            nock.cleanAll();
            jest.clearAllMocks();
        });

        afterAll(() => {
            nock.cleanAll();
        });

        it('has precedence over the default paths', async () => {
            const customPath = nock(remoteHost).get('/custom/my-description.yaml').replyWithFile(200, descriptionFile);
            const defaultPath = nock(remoteHost).get('/microfrontends.yaml').replyWithFile(200, descriptionFile);

            const definitions = await buildDefinition('/custom/my-description.yaml');

            expect(definitions?.length).toBe(1);
            expect(definitions![0].definition.plugins[0].name).toBe('My First Microfrontend');
            expect(customPath.isDone()).toBe(true);
            expect(defaultPath.isDone()).toBe(false);
            expect(getPathWarnings()).toEqual([]);
        });

        it('falls back to the default paths if no description exists there', async () => {
            const customPath = nock(remoteHost).get('/wrong.yaml').reply(404);
            nock(remoteHost).get('/microfrontends.yaml').replyWithFile(200, descriptionFile);

            const definitions = await buildDefinition('/wrong.yaml');

            expect(definitions?.length).toBe(1);
            expect(customPath.isDone()).toBe(true);
            expect(getPathWarnings().length).toBe(1);
            expect(getPathWarnings()[0]).toContain('/wrong.yaml');
        });

        it('falls back to the default paths if it is invalid', async () => {
            nock(remoteHost).get('/microfrontends.yaml').replyWithFile(200, descriptionFile);

            const definitions = await buildDefinition('http://');

            expect(definitions?.length).toBe(1);
            expect(logger.error).toHaveBeenCalledTimes(1);
            expect(getPathWarnings().length).toBe(1);
        });

        it('requests a default path only once if it is configured explicitly', async () => {
            let requests = 0;
            nock(remoteHost).get('/microfrontends.yaml').times(2).reply(() => {
                requests ++;
                return [404];
            });
            nock(remoteHost).get('/microfrontends.json').reply(404);

            const definitions = await buildDefinition('/microfrontends.yaml');

            expect(definitions).toBeNull();
            expect(requests).toBe(1);
            expect(getPathWarnings().length).toBe(1);
        });
    });

});
