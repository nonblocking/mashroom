
jest.setTimeout(60000);

import {resolve} from 'path';
import {existsSync} from 'fs';
import {emptyDirSync, readJsonSync, removeSync, writeJsonSync} from 'fs-extra';
import {loggingUtils} from '@mashroom/mashroom-utils';
import MashroomPluginPackageBuilder from '../../../src/plugins/building/MashroomPluginPackageBuilder';

const getTmpFolder = () => {
    const tmpFolder = resolve(__dirname, '../../../test-data/building1/tmp');
    emptyDirSync(tmpFolder);
    return tmpFolder;
};

const getPluginPackageFolder = () => {
    const packageFolder = resolve(__dirname, '../../../test-data/building1/test-package2');
    emptyDirSync(packageFolder);
    writeJsonSync(resolve(packageFolder, 'package.json'), {
        name: 'test2',
        version: '1.0.0',
        dependencies: {
            'cpy-cli': '^3',
        },
        scripts: {
            build: 'cpy package.json package-copy.json',
        },
    });
    return packageFolder;
};

const getPluginPackageFolder2 = () => {
    const packageFolder = resolve(__dirname, '../../../test-data/building1/test-package2');
    emptyDirSync(packageFolder);
    writeJsonSync(resolve(packageFolder, 'package.json'), {
        name: 'test3',
        version: '1.0.0',
        dependencies: {
            'cpy-cli': '^3',
        },
        scripts: {
            build: 'xxxx',
        },
    });
    return packageFolder;
};

const getErroneousPluginPackageFolder = () => {
    const packageFolder = resolve(__dirname, '../../../test-data/building1/test-package3');
    emptyDirSync(packageFolder);
    writeJsonSync(resolve(packageFolder, 'package.json'), {
        name: 'test3',
        version: '1.0.0',
        dependencies: {
        },
        scripts: {
            build: 'cpy package.json package-copy.json',
        },
    });
    return packageFolder;
};

describe('MashroomPluginPackageBuilderClusterSingleton', () => {

    it('builds a module for the first time correctly and write a build info', (done) => {
        const pluginPackagePath = getPluginPackageFolder();
        const builder = new MashroomPluginPackageBuilder(({name: '', tmpFolder: getTmpFolder()} as any), loggingUtils.dummyLoggerFactory);

        builder.on('build-finished', (event) => {
            expect(event.success).toBeTruthy();
            const buildInfoFile = resolve(__dirname, '../../../test-data/building1/tmp/build-data/test2.build.json');
            expect(existsSync(buildInfoFile)).toBeTruthy();
            const buildInfo = readJsonSync(buildInfoFile);
            expect(buildInfo.buildStatus).toBe('success');
            expect(buildInfo.buildStart).toBeTruthy();
            expect(buildInfo.buildEnd).toBeTruthy();
            // @ts-ignore
            expect(builder._buildQueue.length).toBe(0);
            builder.stopProcessing();
            done();
        });

        builder.addToBuildQueue('test2', pluginPackagePath, 'build');
    });

    it('emits an error when a build error occurs', (done) => {
        const pluginPackagePath = getErroneousPluginPackageFolder();
        const builder = new MashroomPluginPackageBuilder(({name: '', tmpFolder: getTmpFolder()} as any), loggingUtils.dummyLoggerFactory);

        builder.on('build-finished', (event) => {
            expect(event.success).toBeFalsy();
            const buildInfoFile = resolve(__dirname, '../../../test-data/building1/tmp/build-data/test3.build.json');
            expect(existsSync(buildInfoFile)).toBeTruthy();
            const buildInfo = readJsonSync(buildInfoFile);
            expect(buildInfo.buildStatus).toBe('error');
            // @ts-ignore
            expect(builder._buildQueue.length).toBe(0);
            builder.stopProcessing();
            done();
        });

        builder.addToBuildQueue('test3', pluginPackagePath, 'build');
    });

    it('does not build if the buildStatus is already running', (done) => {
        const pluginPackagePath = getPluginPackageFolder();
        const builder = new MashroomPluginPackageBuilder(({name: '', tmpFolder: getTmpFolder()} as any), loggingUtils.dummyLoggerFactory);

        const buildInfoFile = resolve(__dirname, '../../../test-data/building1/tmp/build-data/test2.build.json');
        writeJsonSync(buildInfoFile, {
            buildStatus: 'running',
        });

        builder.on('build-finished', (event) => {
            throw new Error('build-finished must not be fired');
        });

        builder.addToBuildQueue('test2', pluginPackagePath, 'build');

        setTimeout(() => {
            builder.removeFromBuildQueue('test2', pluginPackagePath);
            // @ts-ignore
            expect(builder._buildQueue.length).toBe(0);
            builder.stopProcessing();
            done();
        }, 4000);
    });

    it('doesnt build if there were no changes since the last run', (done) => {
        (async () => {
            const pluginPackagePath = getPluginPackageFolder2();
            const builder = new MashroomPluginPackageBuilder(({name: '', tmpFolder: getTmpFolder()} as any), loggingUtils.dummyLoggerFactory);

            const buildInfoFile = resolve(__dirname, '../../../test-data/building1/tmp/build-data/test3.build.json');
            writeJsonSync(buildInfoFile, {
                buildStatus: 'success',
                // @ts-ignore
                buildPackageChecksum: await builder._getBuildChecksum(pluginPackagePath),
            });

            builder.on('build-finished', (event) => {
                if (event.success) {
                    done();
                } else {
                    // It fails when it is actually built because the build script is invalid
                    throw new Error('no build should be started');
                }
            });

            builder.addToBuildQueue('test3', pluginPackagePath, 'build');
        })();
    });

    it('builds all packages if multiple packages have the same name', async () => {
        const builder = new MashroomPluginPackageBuilder(({name: '', tmpFolder: getTmpFolder()} as any), loggingUtils.dummyLoggerFactory);
        const paths = ['same-name1', 'same-name2'].map((folder) => resolve(__dirname, '../../../test-data/building1', folder));
        const builtPaths: Array<string> = [];
        // @ts-ignore
        builder._build = async ({pluginPackagePath}) => {
            builtPaths.push(pluginPackagePath);
            await new Promise((resolve) => setTimeout(resolve, 100));
        };

        const finishedPaths: Array<string> = [];
        const allFinished = new Promise<void>((resolve) => {
            builder.on('build-finished', ({success, pluginPackagePath}) => {
                expect(success).toBeTruthy();
                finishedPaths.push(pluginPackagePath);
                if (finishedPaths.length === 2) {
                    resolve();
                }
            });
        });

        builder.addToBuildQueue('same', paths[0], 'build');
        // Add the second one while the first one is running
        await new Promise((resolve) => setTimeout(resolve, 50));
        builder.addToBuildQueue('same', paths[1], 'build');
        await allFinished;
        builder.stopProcessing();

        expect(builtPaths.sort()).toEqual(paths);
        expect(finishedPaths.sort()).toEqual(paths);
    });

    describe('postponed builds', () => {

        const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
        const RETRY_AFTER_MS = 200;

        // The build info says that the package is currently built by another instance
        const setup = async () => {
            const pluginPackagePath = resolve(__dirname, '../../../test-data/building1/test-package-postponed');
            emptyDirSync(pluginPackagePath);
            const builder = new MashroomPluginPackageBuilder(({name: '', tmpFolder: getTmpFolder()} as any), loggingUtils.dummyLoggerFactory, RETRY_AFTER_MS);
            const buildInfoFile = resolve(__dirname, '../../../test-data/building1/tmp/build-data/postponed.build.json');
            writeJsonSync(buildInfoFile, {buildStatus: 'running'});
            const build = jest.fn(async () => { /* nothing to do */ });
            // @ts-ignore
            builder._build = build;
            const events: Array<any> = [];
            builder.on('build-finished', (event) => events.push(event));

            builder.addToBuildQueue('postponed', pluginPackagePath, 'build');
            await wait(RETRY_AFTER_MS / 2);
            expect(events).toEqual([]);

            return {builder, buildInfoFile, build, events, successEvent: {pluginPackageName: 'postponed', pluginPackagePath, success: true}};
        };

        it('finishes without a build if the other instance is done', async () => {
            const {builder, buildInfoFile, build, events, successEvent} = await setup();
            writeJsonSync(buildInfoFile, {buildStatus: 'success', buildEnd: Date.now()});
            await wait(RETRY_AFTER_MS * 2);

            expect(events).toEqual([successEvent]);
            expect(build).toHaveBeenCalledTimes(0);
            builder.stopProcessing();
        });

        it('starts a new build if the other instance did not finish', async () => {
            const {builder, build, events, successEvent} = await setup();
            await wait(RETRY_AFTER_MS * 2);

            expect(events).toEqual([successEvent]);
            expect(build).toHaveBeenCalledTimes(1);
            builder.stopProcessing();
        });

        it('does not start a build if the processing has been stopped', async () => {
            const {builder, build, events} = await setup();
            builder.stopProcessing();
            await wait(RETRY_AFTER_MS * 2);

            expect(events).toEqual([]);
            expect(build).toHaveBeenCalledTimes(0);
        });
    });

    describe('build info cannot be written', () => {

        const buildDataFolder = resolve(__dirname, '../../../test-data/building1/tmp/build-data');
        // A folder with the name of the build info file
        const blockFile = () => emptyDirSync(resolve(buildDataFolder, 'not-writable.build.json'));
        // A file with the name of the build data folder
        const blockFolder = () => {
            removeSync(buildDataFolder);
            writeJsonSync(buildDataFolder, {});
        };

        it.each([
            ['file not writable, build succeeds', blockFile, true],
            ['file not writable, build fails', blockFile, false],
            ['folder not writable, build succeeds', blockFolder, true],
            ['folder not writable, build fails', blockFolder, false],
        ])('still reports the build result: %s', async (_, block, success) => {
            const pluginPackagePath = resolve(__dirname, '../../../test-data/building1/test-package-not-writable');
            emptyDirSync(pluginPackagePath);
            const builder = new MashroomPluginPackageBuilder(({name: '', tmpFolder: getTmpFolder()} as any), loggingUtils.dummyLoggerFactory);
            block();
            // @ts-ignore
            builder._build = async () => {
                if (!success) {
                    throw new Error('build failed');
                }
            };
            const events: Array<any> = [];
            builder.on('build-finished', (event) => events.push(event));

            builder.addToBuildQueue('not-writable', pluginPackagePath, 'build');
            await new Promise((resolve) => setTimeout(resolve, 200));
            builder.stopProcessing();

            expect(events.length).toBe(1);
            expect(events[0].success).toBe(success);
            expect(events[0].errorMessage).toBe(success ? undefined : 'Error: build failed');
        });
    });

});
