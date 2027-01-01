import {resolve} from 'path';
import {pathToFileURL, URL} from 'url';
import {loggingUtils} from '@mashroom/mashroom-utils';
import MashroomPluginManager from '../../src/plugins/MashroomPluginManager';
import type {MashroomPluginScannerCallback} from '../../type-definitions';

const testPackageJson1 = {
    name: 'test1',
    description: 'description test3',
    version: '1.1.3',
    license: 'BSD-3-Clause',
    author: 'Jürgen Kofler <juergen.kofler@nonblocking.at>',
    mashroom: {
        devModeBuildScript: 'builddd',
        plugins: [
            {
                name: 'Plugin 1',
                type: 'web-app',
                bootstrap: './dist/mashroom-bootstrap1.js',
                defaultConfig: {
                    foo: 'bar',
                },
            },
            {
                name: 'Plugin 2',
                type: 'plugin-loader',
                bootstrap: './dist/mashroom-bootstrap22.js',
                dependencies: ['foo-services'],
            },
            {
                name: 'Plugin 3',
                type: 'foo',
                bootstrap: 'foo',
            },
        ],
    },
};

const testPackageJson2 = {
    name: 'test2',
    version: '1.1.3',
    mashroom: {
        plugins: [
            {
                name: 'Plugin 1',
                type: 'web-app',
                bootstrap: './dist/mashroom-bootstrap1.js',
                defaultConfig: {
                    foo: 'bar',
                },
            },
            {
                name: 'Plugin 2',
                type: 'foo',
                bootstrap: './dist/mashroom-bootstrap2.js'
            },
        ],
    },
};

const testPackageJson3 = {
    name: 'test3',
    version: '1.1.3',
    mashroom: {
        plugins: [
            {
                name: 'Plugin 3',
                type: 'web-app',
                bootstrap: './dist/mashroom-bootstrap.js',
                requires: ['Plugin 2']
            },
        ],
    },
};

const testPackageJson4 = {
    name: 'test4',
    version: '1.1.3',
    mashroom: {
        plugins: [
            {
                name: 'Plugin 8',
                type: 'web-app',
                bootstrap: './dist/mashroom-bootstrap.js'
            },
        ],
    },
};

const testPackageJson5 = {
    name: 'test5',
    version: '1.1.3',
    mashroom: {
        plugins: [
            {
                name: 'Plugin 8',
                type: 'web-app2',
                bootstrap: './dist/mashroom-bootstrap.js'
            },
        ],
    },
};

const testPackageJson6 = {
    name: 'test1',
    description: 'description test3',
    version: '1.1.3',
    license: 'BSD-3-Clause',
    author: 'Jürgen Kofler <juergen.kofler@nonblocking.at>',
    mashroom: {
        devModeBuildScript: 'builddd',
        plugins: [
            {
                name: 'Plugin 1',
                type: 'web-app',
                bootstrap: './dist/mashroom-bootstrap.js',
                defaultConfig: {
                    foo: 'bar',
                },
            },
            {
                name: 'Plugin 2',
                type: 'plugin-loader',
                bootstrap: './dist/mashroom-bootstrap2.js',
                dependencies: ['foo-services'],
            },
            {
                name: 'Plugin 3',
                type: 'foo',
                bootstrap: 'foo',
            },
            {
                name: 'Plugin 4',
                description: 'Invalid',
            },
            {
                name: 'Plugin 5/6',
                description: 'Invalid',
                type: 'plugin-loader',
                bootstrap: './dist/mashroom-bootstrap2.js',
            },
            {
                description: 'Invalid',
            },
        ],
    },
};

const testPackageJsonDefinitionBuilder1 = {
    name: 'Definition Builder 1',
    buildDefinition: async (packageUrl: URL) => {
        return [{
            packageUrl,
            definition: testPackageJson1.mashroom as any,
            meta: testPackageJson1 as any,
        }];
    }
};

const testPackageJsonDefinitionBuilder1FirstPluginRemoved = {
    name: 'Definition Builder 1',
    buildDefinition: async (packageUrl: URL) => {
        return [{
            packageUrl,
            definition: {
                plugins: [
                    testPackageJson1.mashroom.plugins[1],
                    testPackageJson1.mashroom.plugins[2],
                ],
            },
            meta: testPackageJson1 as any,
        }];
    }
};

const testPackageJsonDefinitionBuilder1WithPluginAdded = {
    name: 'Definition Builder 1',
    buildDefinition: async (packageUrl: URL) => {
        return [{
            packageUrl,
            definition: {
                plugins: [
                    ...testPackageJson1.mashroom.plugins,
                    {
                        name: 'Plugin 1111',
                        type: 'web-app',
                        bootstrap: './dist/mashroom-bootstrap1111.js',
                        defaultConfig: {
                        },
                    },
                ],
            },
            meta: testPackageJson1 as any,
        }];
    }
};

const testPackageJsonDefinitionBuilder2 = {
    name: 'Definition Builder 2',
    buildDefinition: async (packageUrl: URL) => {
        if (packageUrl.toString().includes('test2')) {
            return [{
                packageUrl,
                definition: testPackageJson2.mashroom as any,
                meta: testPackageJson2 as any,
            }];
        }
        if (packageUrl.toString().includes('test3')) {
            return [{
                packageUrl,
                definition: testPackageJson3.mashroom as any,
                meta: testPackageJson3 as any,
            }];
        }
        return null;
    }
};

let testPackageJsonDefinitionBuilder3Calls = 0;
const testPackageJsonDefinitionBuilder3 = {
    name: 'Definition Builder 3',
    buildDefinition: async (packageUrl: URL) => {
        if (testPackageJsonDefinitionBuilder3Calls === 0) {
            testPackageJsonDefinitionBuilder3Calls ++ ;
            return [{
                packageUrl,
                definition: testPackageJson4.mashroom as any,
                meta: testPackageJson4 as any,
            }];
        }
        return [{
            packageUrl,
            definition: testPackageJson5.mashroom as any,
            meta: testPackageJson5 as any,
        }];
    }
};

const testPackageJsonDefinitionBuilder4 = {
    name: 'Definition Builder 4',
    buildDefinition: async (packageUrl: URL) => {
        return [{
            packageUrl,
            definition: testPackageJson6.mashroom as any,
            meta: testPackageJson6 as any,
        }];
    }
};

const testPackageJsonDefinitionBuilder5 = {
    name: 'Definition Builder 5',
    buildDefinition: async (packageUrl: URL) => {
        return [{
            packageUrl: new URL('http://foo.bar/1'),
            definition: testPackageJson4.mashroom as any,
            meta: testPackageJson4 as any,
        }, {
            packageUrl: new URL('http://foo.bar/2'),
            definition: {
                plugins: [{
                    name: 'Plugin 9',
                    type: 'web-app2',
                    bootstrap: './dist/mashroom-bootstrap.js',
                }],
            },
            meta: testPackageJson5 as any,
        }];
    }
};

const builderOnMock = jest.fn();
const builderAddToBuildQueueMock = jest.fn();
const BuilderMock: any = jest.fn(() => ({
    on: builderOnMock,
    addToBuildQueue: builderAddToBuildQueueMock,
}));

const mockPluginContext: any = {
    serverConfig: {
        ignorePlugins: [],
        pluginPackageFolders: [{
            path: resolve('/foo'),
            devMode: true,
        }],
    }
};
const mockPluginContextHolder = {
    getPluginContext: () => mockPluginContext,
};

const mockPluginContext2: any = {
    serverConfig: {
        ignorePlugins: ['Plugin 1'],
        pluginPackageFolders: [{
            path: resolve('/foo'),
            devMode: false,
        }],
    }
};
const mockPluginContextHolder2 = {
    getPluginContext: () => mockPluginContext2,
};

let scannerCallback: MashroomPluginScannerCallback | undefined;
const mockScanner = {
    name: 'Scanner 1',
    setCallback: (callback: MashroomPluginScannerCallback) => {
        scannerCallback = callback;
    },
    start: async () => {},
    stop: async () => {},
};

const mockPluginLoad = jest.fn();
const mockPluginUnload = jest.fn();
const mockPluginLoader: any = {
    generateMinimumConfig: () => ({}),
    load: mockPluginLoad,
    unload: mockPluginUnload,
};

describe('MashroomPluginManager', () => {

    beforeEach(() => {
        builderOnMock.mockReset();
        builderAddToBuildQueueMock.mockReset();
        mockPluginLoad.mockReset();
        mockPluginUnload.mockReset();
        scannerCallback = undefined;
        testPackageJsonDefinitionBuilder3Calls = 0;
    });

    it('reads a new package builds it and loads the plugins', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);
        let buildFinishedCallback: any = null;

        builderOnMock.mockImplementation((event, callback) => {
            if (event === 'build-finished') {
                buildFinishedCallback = callback;
            }
        });

        builderAddToBuildQueueMock.mockImplementation((pluginPackageName, _pluginPackagePath, buildScript) => {
            expect(pluginPackageName).toBe('test1');
            expect(_pluginPackagePath).toBe(pluginPackagePath);
            expect(buildScript).toBe('builddd');
            setTimeout(() => {
                if (buildFinishedCallback) {
                    // Other build
                    buildFinishedCallback({
                        pluginPackageName: 'foooo',
                        pluginPackagePath,
                        success: false,
                    });
                    buildFinishedCallback({
                        pluginPackageName: 'test1',
                        pluginPackagePath,
                        success: true,
                    });
                }
            }, 200);
        });

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, new BuilderMock());

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();
        expect(buildFinishedCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        const potentialPluginPackages = pluginManager.potentialPluginPackages;
        expect(potentialPluginPackages.length).toBe(1);
        expect(potentialPluginPackages[0].status).toBe('processed');
        expect(potentialPluginPackages[0].processedOnce).toBeTruthy();
        expect(potentialPluginPackages[0].lastUpdate).toBeTruthy();
        expect(potentialPluginPackages[0].updateErrors).toBeFalsy();
        expect(potentialPluginPackages[0].scannerName).toBe('Scanner 1');
        expect(potentialPluginPackages[0].definitionBuilderName).toBe('Definition Builder 1');

        const pluginPackages = pluginManager.pluginPackages;
        expect(pluginPackages.length).toBe(1);
        expect(pluginPackages[0].name).toBe('test1');
        expect(pluginPackages[0].description).toBe('description test3');
        expect(pluginPackages[0].version).toBe('1.1.3');
        expect(pluginPackages[0].license).toBe('BSD-3-Clause');
        expect(pluginPackages[0].author).toBe('Jürgen Kofler <juergen.kofler@nonblocking.at>');
        expect(pluginPackages[0].status).toBe('ready');

        const plugins = pluginManager.plugins;
        expect(plugins.length).toBe(3);

        expect(plugins[0].name).toBe('Plugin 1');
        expect(plugins[0].type).toBe('web-app');
        expect(plugins[0].status).toBe('loaded');
        expect(plugins[0].lastReloadTs).toBeTruthy();

        expect(plugins[1].name).toBe('Plugin 2');
        expect(plugins[1].type).toBe('plugin-loader');
        expect(plugins[1].status).toBe('error');
        expect(plugins[1].errorMessage).toBe('No loader found for type: plugin-loader');

        expect(plugins[2].name).toBe('Plugin 3');
        expect(plugins[2].type).toBe('foo');
        expect(plugins[2].status).toBe('error');
        expect(plugins[2].errorMessage).toBe('No loader found for type: foo');

        expect(mockPluginLoad).toHaveBeenCalledTimes(1);
        expect(mockPluginUnload).toHaveBeenCalledTimes(0);
    });

    it('does not load any plugins if a package build error occurs', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);
        let buildFinishedCallback: any = null;

        builderOnMock.mockImplementation((event, callback) => {
            if (event === 'build-finished') {
                buildFinishedCallback = callback;
            }
        });

        builderAddToBuildQueueMock.mockImplementation((pluginPackageName, _pluginPackagePath, buildScript) => {
            setTimeout(() => {
                if (buildFinishedCallback) {
                    buildFinishedCallback({
                        pluginPackageName: 'test1',
                        pluginPackagePath,
                        success: false,
                        errorMessage: 'build errror!',
                    });
                }
            }, 200);
        });

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, new BuilderMock());

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();
        expect(buildFinishedCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        const potentialPluginPackages = pluginManager.potentialPluginPackages;
        expect(potentialPluginPackages.length).toBe(1);
        expect(potentialPluginPackages[0].status).toBe('processed');

        const pluginPackages = pluginManager.pluginPackages;
        expect(pluginPackages[0].status).toBe('error');
        expect(pluginPackages[0].errorMessage).toBe('build errror!');

        const plugins = pluginManager.plugins;
        expect(plugins.length).toBe(0);
    });

    it('respects the plugin ignore list', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder2, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        const potentialPluginPackages = pluginManager.potentialPluginPackages;
        expect(potentialPluginPackages.length).toBe(1);
        expect(potentialPluginPackages[0].status).toBe('processed');

        const pluginPackages = pluginManager.pluginPackages;
        expect(pluginPackages.length).toBe(1);
        expect(pluginPackages[0].name).toBe('test1');
        expect(pluginPackages[0].description).toBe('description test3');
        expect(pluginPackages[0].version).toBe('1.1.3');
        expect(pluginPackages[0].license).toBe('BSD-3-Clause');
        expect(pluginPackages[0].author).toBe('Jürgen Kofler <juergen.kofler@nonblocking.at>');
        expect(pluginPackages[0].status).toBe('ready');

        const plugins = pluginManager.plugins;
        expect(plugins.length).toBe(2);
        expect(plugins[0].name).toBe('Plugin 2');
        expect(plugins[1].name).toBe('Plugin 3');
    });

    it('respects the build definition builder order', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        let lowPriorityDefinitionBuilderCalled = false;
        pluginManager.registerPluginDefinitionBuilder(11, /* dummy */ {
            name: 'dummx',
            async buildDefinition(url: URL) {
                lowPriorityDefinitionBuilderCalled = true;
                return null;
            }
        });
        pluginManager.registerPluginDefinitionBuilder(10, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(lowPriorityDefinitionBuilderCalled).toBeFalsy();
        expect(pluginManager.pluginPackages.length).toBe(1);
        expect(pluginManager.plugins.length).toBe(3);
    });

    it('reloads plugins if the package gets updated', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        let loadEvents = 0;
        let unloadEvents = 0;
        pluginManager.on('loaded', () => loadEvents ++);
        pluginManager.on('unloaded', () => unloadEvents ++);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        // Update
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        const potentialPluginPackages = pluginManager.potentialPluginPackages;
        expect(potentialPluginPackages.length).toBe(1);
        expect(potentialPluginPackages[0].status).toBe('processed');

        expect(pluginManager.pluginPackages.length).toBe(1);
        expect(pluginManager.plugins.length).toBe(3);

        expect(mockPluginLoad).toHaveBeenCalledTimes(2);
        expect(mockPluginUnload).toHaveBeenCalledTimes(1);
        expect(loadEvents).toBe(2);
        expect(unloadEvents).toBe(1);
    });

    it('loads a plugin in error state if the package gets updated', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        let loadEvents = 0;
        let unloadEvents = 0;
        pluginManager.on('loaded', () => loadEvents ++);
        pluginManager.on('unloaded', () => unloadEvents ++);

        expect(scannerCallback).toBeTruthy();

        // Start
        mockPluginLoad.mockImplementation(() => { throw new Error('Booom'); });

        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.plugins[0].name).toBe('Plugin 1');
        expect(pluginManager.plugins[0].status).toBe('error');
        expect(mockPluginLoad).toHaveBeenCalledTimes(1);
        expect(mockPluginUnload).toHaveBeenCalledTimes(0);

        // Update
        mockPluginLoad.mockImplementation(() => ({ }));

        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.plugins[0].name).toBe('Plugin 1');
        expect(pluginManager.plugins[0].status).toBe('loaded');
        expect(mockPluginLoad).toHaveBeenCalledTimes(2);
        expect(mockPluginUnload).toHaveBeenCalledTimes(0);
    });

    it('reloads plugins if the loader gets updated', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        // Update the loader
        pluginManager.registerPluginLoader('web-app', mockPluginLoader);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.pluginPackages.length).toBe(1);
        expect(pluginManager.plugins.length).toBe(3);

        expect(mockPluginLoad).toHaveBeenCalledTimes(2);
        expect(mockPluginUnload).toHaveBeenCalledTimes(1);
    });

    it('plugins are unloaded if package is removed', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        // Remove the package
        scannerCallback!.removePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.pluginPackages.length).toBe(0);
        expect(pluginManager.plugins.length).toBe(0);

        expect(mockPluginLoad).toHaveBeenCalledTimes(1);
        expect(mockPluginUnload).toHaveBeenCalledTimes(1);
    });

    it('plugins are unloaded if package definition is removed', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        // Remove the definition builder and update
        pluginManager.unregisterPluginDefinitionBuilder(testPackageJsonDefinitionBuilder1);
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.potentialPluginPackages.length).toBe(1);
        expect(pluginManager.pluginPackages.length).toBe(0);
        expect(pluginManager.plugins.length).toBe(0);

        expect(mockPluginLoad).toHaveBeenCalledTimes(1);
        expect(mockPluginUnload).toHaveBeenCalledTimes(1);
    });

    it('plugins are unloaded if removed from the package definition', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        pluginManager.unregisterPluginDefinitionBuilder(testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1FirstPluginRemoved);

        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.potentialPluginPackages.length).toBe(1);
        expect(pluginManager.plugins.length).toBe(2);

        expect(mockPluginLoad).toHaveBeenCalledTimes(1);
        expect(mockPluginUnload).toHaveBeenCalledTimes(1);
    });

    it('plugins are loaded if added to the package definition', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        pluginManager.unregisterPluginDefinitionBuilder(testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1WithPluginAdded);

        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.potentialPluginPackages.length).toBe(1);
        expect(pluginManager.plugins.length).toBe(4);

        expect(mockPluginLoad).toHaveBeenCalledTimes(3);
        expect(mockPluginUnload).toHaveBeenCalledTimes(1);
    });

    it('loads pending plugins if the correct load is registered and re-evaluates all plugins with missing requirements', async () => {
        const pluginPackage2Url = pathToFileURL('/foo/test2');
        const pluginPackage3Url = pathToFileURL('/foo/test3');

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder2);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackage2Url);

        await new Promise((resolve) => setTimeout(resolve, 500));

        const pluginPackages = pluginManager.pluginPackages;
        expect(pluginPackages.length).toBe(1);

        const plugins = pluginManager.plugins;
        expect(plugins.length).toBe(2);
        expect(plugins[0].name).toBe('Plugin 1');
        expect(plugins[0].status).toBe('loaded');
        expect(plugins[1].name).toBe('Plugin 2');
        expect(plugins[1].status).toBe('error');
        expect(plugins[1].errorMessage).toBe('No loader found for type: foo');

        expect(mockPluginLoad).toHaveBeenCalledTimes(1);

        // Add a second package
        scannerCallback!.addOrUpdatePackageUrl(pluginPackage3Url);

        await new Promise((resolve) => setTimeout(resolve, 500));

        const plugins2 = pluginManager.plugins;
        expect(plugins2.length).toBe(3);
        expect(plugins2[0].name).toBe('Plugin 1');
        expect(plugins2[0].status).toBe('loaded');
        expect(plugins2[1].name).toBe('Plugin 2');
        expect(plugins2[1].status).toBe('error');
        expect(plugins2[1].errorMessage).toBe('No loader found for type: foo');
        expect(plugins2[2].name).toBe('Plugin 3');
        expect(plugins2[2].status).toBe('error');
        expect(plugins2[2].errorMessage).toBe('Missing required plugins: Plugin 2');

        expect(mockPluginLoad).toHaveBeenCalledTimes(1);

        // Now, add the missing loader for Plugin 2
        pluginManager.registerPluginLoader('foo', mockPluginLoader);

        await new Promise((resolve) => setTimeout(resolve, 500));

        const plugins3 = pluginManager.plugins;
        expect(plugins3.length).toBe(3);
        expect(plugins3[0].name).toBe('Plugin 1');
        expect(plugins3[0].status).toBe('loaded');
        expect(plugins3[1].name).toBe('Plugin 2');
        expect(plugins3[1].status).toBe('loaded');
        expect(plugins3[2].name).toBe('Plugin 3');
        expect(plugins3[2].status).toBe('loaded');

        expect(mockPluginLoad).toHaveBeenCalledTimes(3);
        expect(mockPluginUnload).toHaveBeenCalledTimes(0);
    });

    it('handles package updates where the plugin type changes', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginLoader('web-app2', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder3);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        const plugins = pluginManager.plugins;
        expect(plugins.length).toBe(1);
        expect(plugins[0].name).toBe('Plugin 8');
        expect(plugins[0].type).toBe('web-app');

        // Update
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        const plugins2 = pluginManager.plugins;
        expect(plugins2.length).toBe(1);
        expect(plugins2[0].name).toBe('Plugin 8');
        expect(plugins2[0].type).toBe('web-app2');

        expect(mockPluginLoad).toHaveBeenCalledTimes(2);
        expect(mockPluginUnload).toHaveBeenCalledTimes(1);
    });

    it('ignores potential packages without an definition', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, {
            name: 'dummy',
            async buildDefinition(url: URL) {
                return null;
            }
        });
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.pluginPackages.length).toBe(0);
    });

    it('fails with invalid plugin package definitions', async () => {
        const pluginPackagePath = '/foo/bar';
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder4);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.pluginPackages.length).toBe(1);
        expect(pluginManager.pluginPackages[0].status).toBe('error');
        expect(pluginManager.pluginPackages[0].errorMessage).toBe('Plugin \'Plugin 4\' has no type property!');
    });

    it('handles multiple package definition for a potential package', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder5);
        pluginManager.registerPluginScanner(mockScanner);

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.pluginPackages.length).toBe(2);
        expect(pluginManager.pluginPackages[0].pluginPackageUrl.toString()).toBe('http://foo.bar/1');
        expect(pluginManager.pluginPackages[0].status).toBe('ready');
        expect(pluginManager.pluginPackages[1].pluginPackageUrl.toString()).toBe('http://foo.bar/2');
        expect(pluginManager.pluginPackages[1].status).toBe('ready');

        const getPlugins = () => pluginManager.plugins.map(({name, status, pluginPackage}) => [name, status, pluginPackage.name]);
        expect(getPlugins()).toEqual([['Plugin 8', 'loaded', 'test4'], ['Plugin 9', 'error', 'test5']]);
        expect(pluginManager.plugins[1].errorMessage).toBe('No loader found for type: web-app2');

        // Add the missing loader
        pluginManager.registerPluginLoader('web-app2', mockPluginLoader);
        await new Promise((resolve) => setTimeout(resolve, 50));

        // Update, no version change
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);
        await new Promise((resolve) => setTimeout(resolve, 50));

        expect(getPlugins()).toEqual([['Plugin 8', 'loaded', 'test4'], ['Plugin 9', 'loaded', 'test5']]);
        expect(mockPluginLoad).toHaveBeenCalledTimes(2);
        expect(mockPluginUnload).toHaveBeenCalledTimes(0);
    });

    it('reloads plugins for remote packages only if the version changes', async () => {
        const pluginPackageUrl = new URL('http://foo.bar/1');

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        expect(scannerCallback).toBeTruthy();

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        // Update
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.pluginPackages.length).toBe(1);
        expect(pluginManager.plugins.length).toBe(3);

        expect(mockPluginLoad).toHaveBeenCalledTimes(1);
        expect(mockPluginUnload).toHaveBeenCalledTimes(0);
    });

    it('keeps existing plugins if the plugin package definition cannot be built (temporary)', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        // Add invalid definition builder
        pluginManager.unregisterPluginDefinitionBuilder(testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginDefinitionBuilder(0, {
            name: 'test',
            buildDefinition: async () => { throw new Error('booooom'); },
        });

        // Update
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(pluginManager.potentialPluginPackages.length).toBe(1);
        expect(pluginManager.potentialPluginPackages[0].status).toBe('processed');
        expect(pluginManager.potentialPluginPackages[0].updateErrors).toEqual(['booooom']);

        expect(pluginManager.pluginPackages.length).toBe(1);
        expect(pluginManager.plugins.length).toBe(3);

        expect(mockPluginLoad).toHaveBeenCalledTimes(1);
        expect(mockPluginUnload).toHaveBeenCalledTimes(0);
    });

    it('ignores package updates from scanners if it is currently processed', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);
        let buildFinishedCallback: any = null;

        builderOnMock.mockImplementation((event, callback) => {
            if (event === 'build-finished') {
                buildFinishedCallback = callback;
            }
        });

        builderAddToBuildQueueMock.mockImplementation((pluginPackageName, _pluginPackagePath, buildScript) => {
            setTimeout(() => {
                if (buildFinishedCallback) {
                    buildFinishedCallback({
                        pluginPackageName: 'test1',
                        pluginPackagePath,
                        success: true,
                    });
                }
            }, 1000);
        });

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, new BuilderMock());

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        // Send some updates
        await new Promise((resolve) => setTimeout(() => {
            scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);
            resolve(null);
        }, 200));
        await new Promise((resolve) => setTimeout(() => {
            scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);
            resolve(null);
        }, 200));

        await new Promise((resolve) => setTimeout(resolve, 1000));

        const potentialPluginPackages = pluginManager.potentialPluginPackages;
        expect(potentialPluginPackages.length).toBe(1);
        expect(potentialPluginPackages[0].status).toBe('processed');

        expect(builderAddToBuildQueueMock).toHaveBeenCalledTimes(1);
        expect(mockPluginLoad).toHaveBeenCalledTimes(1);
        expect(mockPluginUnload).toHaveBeenCalledTimes(0);
    });

    it('retries building plugin package definition if an error occurs', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder,
            loggingUtils.dummyLoggerFactory, null, 1000, 3);
        await pluginManager.start();

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        let attempt = 0;
        pluginManager.registerPluginDefinitionBuilder(0, {
            name: 'test',
            buildDefinition: async () => {
                attempt ++;
                if (attempt === 1) {
                    throw new Error('boooom');
                }
                return [{
                    packageUrl: pluginPackageUrl,
                    definition: testPackageJson1.mashroom as any,
                    meta: testPackageJson1 as any,
                }];
            },
        });
        pluginManager.registerPluginScanner(mockScanner);

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 2000));

        await pluginManager.stop();

        expect(attempt).toBe(2);

        expect(pluginManager.potentialPluginPackages.length).toBe(1);
        expect(pluginManager.potentialPluginPackages[0].status).toBe('processed');
        expect(pluginManager.potentialPluginPackages[0].updateErrors).toBeFalsy();

        expect(pluginManager.pluginPackages.length).toBe(1);
        expect(pluginManager.plugins.length).toBe(3);
    });

    it('retries building plugin package definition only until max retries is reached', async () => {
        const pluginPackagePath = resolve('/foo/bar');
        const pluginPackageUrl = pathToFileURL(pluginPackagePath);

        const pluginManager = new MashroomPluginManager(mockPluginContextHolder,
            loggingUtils.dummyLoggerFactory, null, 500, 3);
        await pluginManager.start();

        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        let attempt = 0;
        pluginManager.registerPluginDefinitionBuilder(0, {
            name: 'test',
            buildDefinition: async () => {
                attempt ++;
                throw new Error('boooom');
            },
        });
        pluginManager.registerPluginScanner(mockScanner);

        // Start
        scannerCallback!.addOrUpdatePackageUrl(pluginPackageUrl);

        await new Promise((resolve) => setTimeout(resolve, 3000));

        await pluginManager.stop();

        // Initial attempt + 3 retries
        expect(attempt).toBe(4);

        expect(pluginManager.potentialPluginPackages.length).toBe(1);
        expect(pluginManager.potentialPluginPackages[0].status).toBe('processed');
        expect(pluginManager.potentialPluginPackages[0].updateErrors).toBeTruthy();
    });

    describe('waiting plugins and package name collisions', () => {

        const wait = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));

        // Creates a manager where every package URL has its own definition
        const setup = (packages: Record<string, {name: string; version?: string; devModeBuildScript?: string; plugins: Array<any>}>, builder: any = null) => {
            const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, builder);
            pluginManager.registerPluginLoader('web-app', mockPluginLoader);
            pluginManager.registerPluginDefinitionBuilder(0, {
                name: 'Test Definition Builder',
                buildDefinition: async (packageUrl: URL) => {
                    const {name, version = '1.0.0', plugins, devModeBuildScript} = packages[packageUrl.toString()];
                    return [{packageUrl, definition: {devModeBuildScript, plugins}, meta: {name, version} as any}];
                },
            });
            pluginManager.registerPluginScanner(mockScanner);
            return pluginManager;
        };

        const url1 = new URL('http://host1/');
        const url2 = new URL('http://host2/');

        it('ignores removed plugins with missing requirements when another plugin gets loaded', async () => {
            const pluginManager = setup({
                [url1.toString()]: {name: 'p1', plugins: [{name: 'Waiting', type: 'web-app', requires: ['Not existing']}]},
                [url2.toString()]: {name: 'p2', plugins: [{name: 'Other', type: 'web-app'}]},
            });

            scannerCallback!.addOrUpdatePackageUrl(url1);
            await wait();
            expect(pluginManager.plugins[0].errorMessage).toBe('Missing required plugins: Not existing');
            scannerCallback!.removePackageUrl(url1);
            scannerCallback!.addOrUpdatePackageUrl(url2);
            await wait();

            expect(pluginManager.plugins.map(({name, status}) => [name, status])).toEqual([['Other', 'loaded']]);

            scannerCallback!.removePackageUrl(url2);
            await wait();
            expect(mockPluginUnload).toHaveBeenCalledTimes(1);
        });

        it('ignores removed plugins without loader when the loader gets registered', async () => {
            const pluginManager = setup({
                [url1.toString()]: {name: 'p1', plugins: [{name: 'Removed', type: 'late'}]},
                [url2.toString()]: {name: 'p2', plugins: [{name: 'Remaining', type: 'late'}]},
            });

            scannerCallback!.addOrUpdatePackageUrl(url1);
            await wait();
            scannerCallback!.addOrUpdatePackageUrl(url2);
            await wait();
            scannerCallback!.removePackageUrl(url1);
            pluginManager.registerPluginLoader('late', mockPluginLoader);
            await wait();

            expect(pluginManager.plugins.map(({name, status}) => [name, status])).toEqual([['Remaining', 'loaded']]);
            expect(mockPluginLoad).toHaveBeenCalledTimes(1);
        });

        it('loads a waiting plugin only once if its package has been updated in the meantime', async () => {
            const packages = {
                [url1.toString()]: {name: 'p1', version: '1', plugins: [{name: 'Waiting', type: 'late'}]},
            };
            const pluginManager = setup(packages);

            for (const version of ['1', '2', '3']) {
                packages[url1.toString()].version = version;
                scannerCallback!.addOrUpdatePackageUrl(url1);
                await wait();
            }
            pluginManager.registerPluginLoader('late', mockPluginLoader);
            await wait();

            expect(pluginManager.plugins[0].status).toBe('loaded');
            expect(pluginManager.plugins[0].pluginPackage.version).toBe('3');
            expect(mockPluginLoad).toHaveBeenCalledTimes(1);
            expect(mockPluginUnload).toHaveBeenCalledTimes(0);
        });

        it('handles multiple packages with the same name', async () => {
            const packages = {
                [url1.toString()]: {name: 'same', version: '1', plugins: [{name: 'Plugin A', type: 'web-app'}]},
                [url2.toString()]: {name: 'same', version: '1', plugins: [{name: 'Plugin B', type: 'web-app'}]},
            };
            const pluginManager = setup(packages);

            scannerCallback!.addOrUpdatePackageUrl(url1);
            await wait();
            scannerCallback!.addOrUpdatePackageUrl(url2);
            await wait();

            expect(pluginManager.potentialPluginPackages.map(({status}) => status)).toEqual(['processed', 'processed']);
            expect(pluginManager.plugins.map(({name, status}) => [name, status])).toEqual([['Plugin A', 'loaded'], ['Plugin B', 'loaded']]);
            expect(mockPluginLoad).toHaveBeenCalledTimes(2);
            expect(mockPluginUnload).toHaveBeenCalledTimes(0);

            // The second one must still be updatable
            packages[url2.toString()].version = '2';
            scannerCallback!.addOrUpdatePackageUrl(url2);
            await wait();
            expect(pluginManager.plugins.map((p) => p.pluginPackage.version)).toEqual(['1', '2']);
        });

        it('assigns build results to the correct package if multiple packages have the same name', async () => {
            const path1 = resolve('/foo/a');
            const path2 = resolve('/foo/b');
            let buildFinishedCallback: any = null;
            builderOnMock.mockImplementation((event, callback) => {
                buildFinishedCallback = callback;
            });
            const pluginManager = setup({
                [pathToFileURL(path1).toString()]: {name: 'same', devModeBuildScript: 'build', plugins: [{name: 'Plugin A', type: 'web-app', bootstrap: './a.js'}]},
                [pathToFileURL(path2).toString()]: {name: 'same', devModeBuildScript: 'build', plugins: [{name: 'Plugin B', type: 'web-app', bootstrap: './b.js'}]},
            }, new BuilderMock());

            scannerCallback!.addOrUpdatePackageUrl(pathToFileURL(path1));
            scannerCallback!.addOrUpdatePackageUrl(pathToFileURL(path2));
            await wait();
            expect(builderAddToBuildQueueMock).toHaveBeenCalledTimes(2);

            buildFinishedCallback({pluginPackageName: 'same', pluginPackagePath: path2, success: true});
            await wait();
            expect(pluginManager.pluginPackages.map(({status}) => status)).toEqual(['building', 'ready']);
            expect(pluginManager.plugins.map(({name}) => name)).toEqual(['Plugin B']);

            buildFinishedCallback({pluginPackageName: 'same', pluginPackagePath: path1, success: false, errorMessage: 'failed'});
            await wait();
            expect(pluginManager.pluginPackages.map(({status}) => status)).toEqual(['error', 'ready']);
            expect(pluginManager.potentialPluginPackages.map(({status}) => status)).toEqual(['processed', 'processed']);
        });

        it('does not load a package that has been removed while the definition was built', async () => {
            const pluginManager = setup({
                [url1.toString()]: {name: 'p1', plugins: [{name: 'Plugin A', type: 'web-app'}]},
            });

            scannerCallback!.addOrUpdatePackageUrl(url1);
            scannerCallback!.removePackageUrl(url1);
            await wait();

            expect(pluginManager.plugins.length).toBe(0);
            expect(mockPluginLoad).toHaveBeenCalledTimes(0);
        });
    });

    describe('concurrent operations', () => {

        const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
        const url = pathToFileURL('/test/a');
        const url2 = pathToFileURL('/test/b');

        // A manager with a loader that records all calls, load() and unload() take some time
        const setup = (buildDefinition: any) => {
            const calls: Array<string> = [];
            const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);
            const definitionBuilder = {name: 'Test', buildDefinition};
            pluginManager.registerPluginLoader('web-app', {
                name: 'Slow Loader',
                generateMinimumConfig: () => ({}),
                load: async ({name, pluginPackage}) => {
                    calls.push(`load ${name} ${pluginPackage.version}`);
                    await wait(50);
                    calls.push(`loaded ${name} ${pluginPackage.version}`);
                },
                unload: async ({name, pluginPackage}) => {
                    calls.push(`unload ${name} ${pluginPackage.version}`);
                    await wait(50);
                    calls.push(`unloaded ${name} ${pluginPackage.version}`);
                },
            });
            pluginManager.registerPluginDefinitionBuilder(0, definitionBuilder);
            pluginManager.registerPluginScanner(mockScanner);
            return {pluginManager, calls};
        };

        const definition = (packageUrl: URL, version: string, pluginNames: Array<string>) => [{
            packageUrl,
            definition: {plugins: pluginNames.map((name) => ({name, type: 'web-app', bootstrap: './x.js'}))},
            meta: {name: 'test', version} as any,
        }];

        it('unloads plugins if the package gets removed while loading', async () => {
            const {pluginManager, calls} = setup(async (packageUrl: URL) => definition(packageUrl, '1', ['A', 'B']));

            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(20);
            scannerCallback!.removePackageUrl(url);
            expect(pluginManager.plugins.length).toBe(0);
            await wait(200);

            expect(pluginManager.plugins.length).toBe(0);
            expect(calls).toEqual(['load A 1', 'loaded A 1', 'unload A 1', 'unloaded A 1']);
        });

        it.each([['the same URL', url], ['another URL', url2]])('waits for the old plugins if a package is removed while loading and added again with %s', async (_, newUrl) => {
            let version = 0;
            const {pluginManager, calls} = setup(async (packageUrl: URL) => definition(packageUrl, String(++version), ['A']));

            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(20);
            scannerCallback!.removePackageUrl(url);
            scannerCallback!.addOrUpdatePackageUrl(newUrl);
            await wait(300);

            expect(calls).toEqual(['load A 1', 'loaded A 1', 'unload A 1', 'unloaded A 1', 'load A 2', 'loaded A 2']);
            expect(pluginManager.plugins.map(({name, status}) => [name, status])).toEqual([['A', 'loaded']]);
        });

        it('processes a package only once if multiple definition builders are registered at the same time', async () => {
            const {pluginManager, calls} = setup(async () => null);
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(20);

            for (const name of ['Builder 1', 'Builder 2']) {
                pluginManager.registerPluginDefinitionBuilder(1, {
                    name,
                    buildDefinition: async (packageUrl: URL) => {
                        await wait(5);
                        return definition(packageUrl, '1', ['A']);
                    },
                });
            }
            await wait(200);

            expect(calls).toEqual(['load A 1', 'loaded A 1']);
        });

        it('considers definition builders registered while the definition is built', async () => {
            const {pluginManager, calls} = setup(async () => {
                await wait(50);
                return null;
            });
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(20);
            pluginManager.registerPluginDefinitionBuilder(1, {
                name: 'Late Builder',
                buildDefinition: async (packageUrl: URL) => definition(packageUrl, '1', ['A']),
            });
            await wait(300);

            expect(calls).toEqual(['load A 1', 'loaded A 1']);
            expect(pluginManager.potentialPluginPackages[0].definitionBuilderName).toBe('Late Builder');
        });
    });

    describe('failed remote plugins', () => {

        const wait = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
        const url = new URL('http://remote/');

        const setup = (getPlugins: () => Array<any>) => {
            const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);
            pluginManager.registerPluginLoader('web-app', mockPluginLoader);
            pluginManager.registerPluginDefinitionBuilder(0, {
                name: 'Test',
                buildDefinition: async (packageUrl: URL) => [{packageUrl, definition: {plugins: getPlugins()}, meta: {name: 'remote', version: '1.0.0'} as any}],
            });
            pluginManager.registerPluginScanner(mockScanner);
            return pluginManager;
        };
        const states = (pluginManager: MashroomPluginManager) => pluginManager.plugins.map(({name, status}) => [name, status]).sort();
        const loadedNames = () => mockPluginLoad.mock.calls.map(([{name}]) => name);

        it('retries only failed plugins if the version did not change', async () => {
            const pluginManager = setup(() => [
                {name: 'Healthy', type: 'web-app'},
                {name: 'Failing', type: 'web-app'},
                {name: 'No Loader', type: 'unknown'},
                {name: 'Waiting', type: 'web-app', requires: ['Not existing']},
            ]);
            mockPluginLoad.mockImplementation(async ({name}) => {
                if (name === 'Failing') {
                    throw new Error('temporary');
                }
            });

            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();
            expect(states(pluginManager)).toEqual([['Failing', 'error'], ['Healthy', 'loaded'], ['No Loader', 'error'], ['Waiting', 'error']]);

            // Still failing
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();
            expect(loadedNames()).toEqual(['Healthy', 'Failing', 'Failing']);

            mockPluginLoad.mockImplementation(async () => { /* works now */ });
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();

            expect(states(pluginManager)).toEqual([['Failing', 'loaded'], ['Healthy', 'loaded'], ['No Loader', 'error'], ['Waiting', 'error']]);
            expect(loadedNames()).toEqual(['Healthy', 'Failing', 'Failing', 'Failing']);
            expect(mockPluginUnload).toHaveBeenCalledTimes(0);
            expect(pluginManager.pluginPackages.length).toBe(1);
            expect(pluginManager.potentialPluginPackages[0].status).toBe('processed');
        });

        it('processes the package again if the validation failed, even if the version did not change', async () => {
            let plugins: Array<any> = [{name: 'A'}];
            const pluginManager = setup(() => plugins);

            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();
            expect(pluginManager.pluginPackages[0].errorMessage).toBe('Plugin \'A\' has no type property!');

            plugins = [{name: 'A', type: 'web-app'}];
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();

            expect(pluginManager.pluginPackages.map(({status}) => status)).toEqual(['ready']);
            expect(states(pluginManager)).toEqual([['A', 'loaded']]);
        });
    });

    describe('plugin loader replacement', () => {

        const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
        const url = pathToFileURL('/test/a');

        // All loaders record their calls in the same list, load() and unload() take some time
        const setup = (pluginNames: Array<string> = ['A']) => {
            const calls: Array<string> = [];
            const names = {current: pluginNames};
            let version = 0;
            const createLoader = (loaderName: string): any => ({
                name: loaderName,
                generateMinimumConfig: () => ({}),
                load: async ({name, pluginPackage}: any) => {
                    calls.push(`${loaderName}: load ${name} ${pluginPackage.version}`);
                    await wait(50);
                },
                unload: async ({name, pluginPackage}: any) => {
                    calls.push(`${loaderName}: unload ${name} ${pluginPackage.version}`);
                    await wait(50);
                },
            });
            const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);
            pluginManager.registerPluginDefinitionBuilder(0, {
                name: 'Test',
                buildDefinition: async (packageUrl: URL) => [{
                    packageUrl,
                    definition: {plugins: names.current.map((name) => ({name, type: 'custom', bootstrap: './x.js'}))},
                    meta: {name: 'test', version: String(++version)} as any,
                }],
            });
            pluginManager.registerPluginScanner(mockScanner);
            return {pluginManager, createLoader, calls, names};
        };

        it('unloads plugins with the loader that loaded them', async () => {
            const {pluginManager, createLoader, calls} = setup();
            pluginManager.registerPluginLoader('custom', createLoader('L1'));
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(100);

            pluginManager.registerPluginLoader('custom', createLoader('L2'));
            await wait(200);
            expect(calls).toEqual(['L1: load A 1', 'L1: unload A 1', 'L2: load A 1']);

            scannerCallback!.removePackageUrl(url);
            await wait(100);
            expect(calls.slice(3)).toEqual(['L2: unload A 1']);
        });

        it('unloads plugins even if the loader has been unregistered', async () => {
            const {pluginManager, createLoader, calls} = setup();
            const loader = createLoader('L1');
            const unloaded: Array<string> = [];
            pluginManager.on('unloaded', ({pluginName}) => unloaded.push(pluginName));
            pluginManager.registerPluginLoader('custom', loader);
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(100);

            pluginManager.unregisterPluginLoader('custom', loader);
            scannerCallback!.removePackageUrl(url);
            await wait(100);

            expect(calls).toEqual(['L1: load A 1', 'L1: unload A 1']);
            expect(unloaded).toEqual(['A']);
        });

        it('reloads plugins that are currently loading when the loader gets replaced', async () => {
            const {pluginManager, createLoader, calls} = setup(['A', 'B']);
            pluginManager.registerPluginLoader('custom', createLoader('L1'));
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(20);

            // A is loading, B not yet started
            pluginManager.registerPluginLoader('custom', createLoader('L2'));
            await wait(400);

            expect(calls).toEqual(['L1: load A 1', 'L2: load B 1', 'L1: unload A 1', 'L2: load A 1']);
            expect(pluginManager.plugins.map(({name, status}) => [name, status]).sort()).toEqual([['A', 'loaded'], ['B', 'loaded']]);
        });

        it('ends up with the latest loader if it gets replaced multiple times', async () => {
            const {pluginManager, createLoader, calls} = setup();
            pluginManager.registerPluginLoader('custom', createLoader('L1'));
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(20);
            pluginManager.registerPluginLoader('custom', createLoader('L2'));
            pluginManager.registerPluginLoader('custom', createLoader('L3'));
            await wait(400);

            expect(calls).toEqual(['L1: load A 1', 'L1: unload A 1', 'L3: load A 1']);
        });

        it('processes package updates during the reload', async () => {
            const {pluginManager, createLoader, calls, names} = setup(['A', 'B']);
            pluginManager.registerPluginLoader('custom', createLoader('L1'));
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(150);
            pluginManager.registerPluginLoader('custom', createLoader('L2'));
            await wait(20);

            // A is unloading. B doesn't exist anymore in the new version
            names.current = ['A'];
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(600);

            expect(calls[calls.length - 1]).toBe('L2: load A 2');
            expect(pluginManager.plugins.map(({name, status, pluginPackage}) => [name, status, pluginPackage.version])).toEqual([['A', 'loaded', '2']]);
            const count = (action: string) => calls.filter((c) => c.includes(action)).length;
            expect(count(': load')).toBe(count(': unload') + 1);
        });

        it('does not load plugins again if the package is removed during the reload', async () => {
            const {pluginManager, createLoader, calls} = setup(['A', 'B']);
            pluginManager.registerPluginLoader('custom', createLoader('L1'));
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait(150);

            pluginManager.registerPluginLoader('custom', createLoader('L2'));
            await wait(20);
            scannerCallback!.removePackageUrl(url);
            await wait(200);

            expect(pluginManager.plugins.length).toBe(0);
            expect(calls.filter((c) => c.startsWith('L2'))).toEqual([]);
            expect(calls.filter((c) => c.includes('unload')).sort()).toEqual(['L1: unload A 1', 'L1: unload B 1']);
        });
    });

    it.each([
        ['a package within the folder', '/x/plugins', '/x/plugins/p', true],
        ['a folder with a trailing slash', '/x/plugins/', '/x/plugins/p', true],
        ['a folder that is a package itself', '/x/plugins', '/x/plugins', true],
        ['a package folder starting with two dots', '/x/plugins', '/x/plugins/..p', true],
        ['another folder with the same prefix', '/x/plugins', '/x/plugins-prod/p', false],
        ['the parent folder', '/x/plugins', '/x', false],
    ])('determines the dev mode correctly for %s', async (_, devModeFolder, packagePath, expectBuild) => {
        const contextHolder: any = {
            getPluginContext: () => ({
                serverConfig: {
                    ignorePlugins: [],
                    pluginPackageFolders: [{path: devModeFolder, devMode: true}, {path: '/x/plugins-prod'}],
                },
            }),
        };
        const pluginManager = new MashroomPluginManager(contextHolder, loggingUtils.dummyLoggerFactory, new BuilderMock());
        pluginManager.registerPluginLoader('web-app', mockPluginLoader);
        pluginManager.registerPluginDefinitionBuilder(0, testPackageJsonDefinitionBuilder1);
        pluginManager.registerPluginScanner(mockScanner);

        scannerCallback!.addOrUpdatePackageUrl(pathToFileURL(packagePath));
        await new Promise((resolve) => setTimeout(resolve, 30));

        expect(builderAddToBuildQueueMock).toHaveBeenCalledTimes(expectBuild ? 1 : 0);
        expect(pluginManager.pluginPackages[0].status).toBe(expectBuild ? 'building' : 'ready');
    });

    describe('error reporting', () => {

        const wait = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
        const url = pathToFileURL('/test/a');

        const setup = (buildDefinition: any) => {
            const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggingUtils.dummyLoggerFactory, null);
            pluginManager.registerPluginLoader('web-app', mockPluginLoader);
            pluginManager.registerPluginDefinitionBuilder(0, {name: 'Test', buildDefinition});
            pluginManager.registerPluginScanner(mockScanner);
            return pluginManager;
        };
        const plugins = [{name: 'A', type: 'web-app', bootstrap: './a.js'}];

        it('ignores errors in event listeners', async () => {
            const pluginManager = setup(async (packageUrl: URL) => [{packageUrl, definition: {plugins}, meta: {name: 'test', version: '1'}}]);
            const events: Array<string> = [];
            for (const eventName of ['loaded', 'unloaded'] as const) {
                pluginManager.on(eventName, () => { throw new Error('listener failed'); });
                pluginManager.on(eventName, ({pluginName}) => events.push(`${eventName} ${pluginName}`));
            }

            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();
            expect(pluginManager.plugins[0].status).toBe('loaded');
            expect(pluginManager.plugins[0].errorMessage).toBeFalsy();

            scannerCallback!.removePackageUrl(url);
            await wait();
            expect(mockPluginUnload).toHaveBeenCalledTimes(1);
            expect(events).toEqual(['loaded A', 'unloaded A']);
        });

        it.each([
            ['no cause', new Error('real error'), 'real error'],
            ['cause null', Object.assign(new Error('real error'), {cause: null}), 'real error'],
            ['a cause', Object.assign(new Error('fetch failed'), {cause: new Error('real error')}), 'real error'],
            ['a cause with code', Object.assign(new Error('fetch failed'), {cause: {code: 'ECONNREFUSED'}}), 'ECONNREFUSED'],
            ['a string', 'real error', 'real error'],
            ['undefined', undefined, 'undefined'],
        ])('reports the actual error of a definition builder: %s', async (_, error, expectedError) => {
            const pluginManager = setup(async () => { throw error; });

            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();

            expect(pluginManager.potentialPluginPackages[0].updateErrors).toEqual([expectedError]);
        });

        it('reports an invalid package definition without plugins', async () => {
            let valid = true;
            const pluginManager = setup(async (packageUrl: URL) => [valid ?
                {packageUrl, definition: {plugins}, meta: {name: 'test', version: '1'}} :
                {packageUrl, definition: {}, meta: {name: 'test'}},
            ]);

            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();
            expect(pluginManager.plugins.length).toBe(1);

            valid = false;
            scannerCallback!.addOrUpdatePackageUrl(url);
            await wait();

            expect(pluginManager.pluginPackages.map(({status, errorMessage}) => [status, errorMessage]))
                .toEqual([['error', 'Invalid package definition: No version property!']]);
            expect(pluginManager.pluginPackages[0].pluginDefinitions).toEqual([]);
            expect(pluginManager.potentialPluginPackages[0].status).toBe('processed');
            expect(pluginManager.plugins.length).toBe(0);
            expect(mockPluginUnload).toHaveBeenCalledTimes(1);
        });
    });

    describe('duplicate plugins and multiple packages per URL', () => {

        const wait = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
        const urlA = new URL('http://a/');
        const urlB = new URL('http://b/');
        const urlC = new URL('http://c/');

        type TestPackage = {url?: string, name: string, version?: string, plugins: Array<string>};

        // Packages by URL, can be changed by the test
        const setup = (packages: Record<string, Array<TestPackage>>) => {
            const warnings: Array<string> = [];
            const loggerFactory: any = () => ({
                ...loggingUtils.dummyLoggerFactory(),
                debug: () => { /* ignore */ },
                info: () => { /* ignore */ },
                warn: (message: string) => warnings.push(message),
                error: () => { /* ignore */ },
            });
            const pluginManager = new MashroomPluginManager(mockPluginContextHolder, loggerFactory, null);
            pluginManager.registerPluginLoader('web-app', mockPluginLoader);
            pluginManager.registerPluginDefinitionBuilder(0, {
                name: 'Test',
                buildDefinition: async (packageUrl: URL) => packages[packageUrl.toString()].map(({url, name, version = '1', plugins}) => ({
                    packageUrl: url ? new URL(url) : packageUrl,
                    definition: {plugins: plugins.map((pluginName) => ({name: pluginName, type: 'web-app'}))},
                    meta: {name, version} as any,
                })),
            });
            pluginManager.registerPluginScanner(mockScanner);
            const update = async (...urls: Array<URL>) => {
                for (const url of urls) {
                    scannerCallback!.addOrUpdatePackageUrl(url);
                    await wait();
                }
            };
            const remove = async (url: URL) => {
                scannerCallback!.removePackageUrl(url);
                await wait();
            };
            // e.g. X@a:loaded
            const states = () => pluginManager.plugins.map(({name, pluginPackage, status}) => `${name}@${pluginPackage.name}:${status}`);
            return {pluginManager, update, remove, states, warnings};
        };

        it('lists and logs duplicates but keeps the existing plugin', async () => {
            const {pluginManager, update, states, warnings} = setup({
                [urlA.toString()]: [{name: 'a', plugins: ['X', 'A']}],
                [urlB.toString()]: [{name: 'b', plugins: ['X', 'B']}],
            });
            await update(urlA, urlB);

            // The duplicate is the last one
            expect(states()).toEqual(['X@a:loaded', 'A@a:loaded', 'B@b:loaded', 'X@b:error']);
            const errorMessage = 'Duplicate plugin name. A plugin with name \'X\' also exists in http://a/';
            expect(pluginManager.plugins[3].errorMessage).toBe(errorMessage);
            expect(warnings).toEqual([`Not loading plugin from http://b/: ${errorMessage}`]);
            expect(pluginManager.potentialPluginPackages.map(({foundPlugins}) => foundPlugins)).toEqual([['X', 'A'], ['B']]);
        });

        it('loads the duplicate if the package of the original plugin is removed', async () => {
            const {pluginManager, update, remove, states} = setup({
                [urlA.toString()]: [{name: 'a', plugins: ['X']}],
                [urlB.toString()]: [{name: 'b', plugins: ['X']}],
                [urlC.toString()]: [{name: 'c', plugins: ['X']}],
            });
            await update(urlA, urlB, urlC);
            expect(states()).toEqual(['X@a:loaded', 'X@b:error', 'X@c:error']);

            await remove(urlA);
            expect(states()).toEqual(['X@b:loaded', 'X@c:error']);
            expect(pluginManager.plugins[0].errorMessage).toBeFalsy();
            expect(pluginManager.plugins[1].errorMessage).toContain('also exists in http://b/');
            expect(mockPluginLoad).toHaveBeenCalledTimes(2);
            expect(mockPluginUnload).toHaveBeenCalledTimes(1);
        });

        it('loads the duplicate if the original plugin is removed from the definition, but not if it is just updated', async () => {
            const packages = {
                [urlA.toString()]: [{name: 'a', version: '1', plugins: ['X', 'A']}],
                [urlB.toString()]: [{name: 'b', plugins: ['X']}],
            };
            const {update, states} = setup(packages);
            await update(urlA, urlB);

            packages[urlA.toString()] = [{name: 'a', version: '2', plugins: ['X', 'A']}];
            await update(urlA);
            expect(states()).toEqual(['X@a:loaded', 'A@a:loaded', 'X@b:error']);

            packages[urlA.toString()] = [{name: 'a', version: '3', plugins: ['A']}];
            await update(urlA);
            expect(states()).toEqual(['A@a:loaded', 'X@b:loaded']);
        });

        it('discards duplicates if their package is updated or removed', async () => {
            const packages = {
                [urlA.toString()]: [{name: 'a', plugins: ['X']}],
                [urlB.toString()]: [{name: 'b', version: '1', plugins: ['X', 'Y']}],
                [urlC.toString()]: [{name: 'c', plugins: ['X']}],
            };
            const {update, remove, states} = setup(packages);
            await update(urlA, urlB, urlC);

            packages[urlB.toString()] = [{name: 'b', version: '2', plugins: ['Y']}];
            await update(urlB);
            await remove(urlC);
            expect(states()).toEqual(['X@a:loaded', 'Y@b:loaded']);

            await remove(urlA);
            expect(states()).toEqual(['Y@b:loaded']);
        });

        it('handles duplicates in packages with the same URL', async () => {
            const packages = {
                [urlA.toString()]: [
                    {url: 'http://a/1', name: 'p1', version: '1', plugins: ['X', 'Y']},
                    {url: 'http://a/2', name: 'p2', version: '1', plugins: ['X', 'Z']},
                ],
            };
            const {update, states} = setup(packages);
            await update(urlA);
            expect(states()).toEqual(['X@p1:loaded', 'Y@p1:loaded', 'Z@p2:loaded', 'X@p2:error']);

            // The package with the duplicate doesn't change
            packages[urlA.toString()] = [{...packages[urlA.toString()][0], version: '2', plugins: ['Y']}, packages[urlA.toString()][1]];
            await update(urlA);
            expect(states().sort()).toEqual(['X@p2:loaded', 'Y@p1:loaded', 'Z@p2:loaded']);
        });

        it('updates only the changed packages of a URL', async () => {
            const packages = {
                [urlA.toString()]: [
                    {url: 'http://a/1', name: 'p1', version: '1', plugins: ['X']},
                    {url: 'http://a/2', name: 'p2', version: '1', plugins: ['Y']},
                ],
            };
            const {pluginManager, update, states} = setup(packages);
            await update(urlA);

            packages[urlA.toString()][1].version = '2';
            await update(urlA);
            expect(states()).toEqual(['X@p1:loaded', 'Y@p2:loaded']);
            expect(pluginManager.plugins.map(({pluginPackage}) => pluginPackage.version)).toEqual(['1', '2']);
            expect(mockPluginLoad.mock.calls.map(([{name}]) => name)).toEqual(['X', 'Y', 'Y']);

            // First package removed
            packages[urlA.toString()] = [packages[urlA.toString()][1]];
            await update(urlA);
            expect(states()).toEqual(['Y@p2:loaded']);

            // All packages removed
            packages[urlA.toString()] = [];
            await update(urlA);
            expect(states()).toEqual([]);
            expect(pluginManager.pluginPackages.length).toBe(0);
            expect(mockPluginUnload).toHaveBeenCalledTimes(3);
        });
    });
});
