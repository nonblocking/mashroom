import context from '../../src/js/context';
import updatePluginPackageService from '../../src/js/scanner/updatePluginPackageService';
import {createLogger, createRunningPod, createService} from './test-utils';

const URL1 = new URL('http://service1.namespace1:8080');
const URL2 = new URL('http://service1.namespace1:8888');

const scannerCallback = {
    addOrUpdatePackageUrl: jest.fn(),
    removePackageUrl: jest.fn()
};

describe('updatePluginPackageService', () => {

    let logger: any;

    beforeEach(() => {
        logger = createLogger();
        context.scannerCallback = scannerCallback;
        context.services = [];
        context.runningPods = [];
        scannerCallback.addOrUpdatePackageUrl.mockReset();
        scannerCallback.removePackageUrl.mockReset();
    });

    it('does not register a plugin package if no running pod available', () => {
        const service = createService();

        updatePluginPackageService(service, logger);

        expect(service.runningPods).toBe(0);
        expect(service.error).toBe('No running Pods');
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(0);
        expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(0);
    });

    it('unregisters a plugin package if no running pod anymore available', () => {
        const service = createService({registeredUrl: URL1, imageVersion: '1.0.0', runningPods: 2, updateInProgress: true});

        updatePluginPackageService(service, logger);

        expect(service.runningPods).toBe(0);
        expect(service.error).toBe('No running Pods');
        expect(service.imageVersion).toBeUndefined();
        expect(service.registeredUrl).toBeUndefined();
        expect(service.updateInProgress).toBe(false);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(0);
        expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.removePackageUrl).toHaveBeenCalledWith(URL1);
    });

    it('registers a services as a plugin package if a running pod appears', () => {
        const service = createService({annotations: {foo: 'bar'}, error: 'No running Pods'});
        context.runningPods = [createRunningPod('1', '1.0.1')];

        updatePluginPackageService(service, logger);

        expect(service.runningPods).toBe(1);
        expect(service.error).toBeNull();
        expect(service.imageVersion).toBe('1.0.1');
        expect(service.registeredUrl).toBe(service.url);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledWith(service.url, {
            packageName: 'service1',
            packageVersion: '1.0.1',
            foo: 'bar',
        });
        expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(0);
    });

    it('considers only pods in the namespace of the service', () => {
        const service = createService();
        context.runningPods = [
            createRunningPod('1', '1.0.0'),
            createRunningPod('2', '2.0.0', {namespace: 'namespace2'}),
        ];

        updatePluginPackageService(service, logger);

        expect(service.runningPods).toBe(1);
        expect(service.imageVersion).toBe('1.0.0');
        expect(service.updateInProgress).toBe(false);

        // The Pod in the other namespace must not keep the package alive
        context.runningPods = context.runningPods.filter(({uid}) => uid !== '1');
        updatePluginPackageService(service, logger);

        expect(service.error).toBe('No running Pods');
        expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(1);
    });

    it('finds the container via port name', () => {
        const service = createService({targetPort: 'http'});
        context.runningPods = [createRunningPod('1', '1.0.0', {
            containers: [
                {imageVersion: '7.7.7', ports: ['9090', 'metrics']},
                {imageVersion: '1.0.0', ports: ['8443', '8080', 'http']},
            ],
        })];

        updatePluginPackageService(service, logger);

        expect(service.error).toBeNull();
        expect(service.imageVersion).toBe('1.0.0');
    });

    it('sets an error if no container with the target port exists', () => {
        const service = createService({targetPort: 'http'});
        context.runningPods = [createRunningPod('1', '1.0.0')];

        updatePluginPackageService(service, logger);
        updatePluginPackageService(service, logger);

        expect(service.error).toBe('No container with port http found');
        expect(service.runningPods).toBe(1);
        expect(logger.error).toHaveBeenCalledTimes(1);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(0);
    });

    it.each([
        ['1.0.0', '1.0.1'],
        ['1.0.1', '1.0.0'],
        ['main-abc123', 'main-def456'],
        ['1.0', 'latest'],
    ])('keeps the current version %s until all pods have the new version %s', (currentVersion, newVersion) => {
        const service = createService({registeredUrl: URL1, imageVersion: currentVersion});
        const oldPod = createRunningPod('1', currentVersion, {created: 1000});
        const newPod = createRunningPod('2', newVersion, {created: 2000});

        context.runningPods = [newPod, oldPod];
        updatePluginPackageService(service, logger);

        expect(service.runningPods).toBe(2);
        expect(service.error).toBeNull();
        expect(service.updateInProgress).toBe(true);
        expect(service.imageVersion).toBe(currentVersion);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(0);

        context.runningPods = [newPod];
        updatePluginPackageService(service, logger);

        expect(service.updateInProgress).toBe(false);
        expect(service.imageVersion).toBe(newVersion);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[0][1].packageVersion).toBe(newVersion);
        expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(0);
    });

    it('registers the version of the oldest pod if an update is in progress and nothing is registered yet', () => {
        const service = createService();
        const newPod = createRunningPod('2', '1.0.1', {created: 2000});
        const oldPod = createRunningPod('1', '1.0.0', {created: 1000});

        context.runningPods = [newPod, oldPod];
        updatePluginPackageService(service, logger);

        expect(service.updateInProgress).toBe(true);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[0][1].packageVersion).toBe('1.0.0');

        context.runningPods = [newPod];
        updatePluginPackageService(service, logger);

        expect(service.updateInProgress).toBe(false);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(2);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[1][1].packageVersion).toBe('1.0.1');
    });

    it('replaces the plugin package if the service URL changes', () => {
        const service = createService({url: URL2, registeredUrl: URL1, imageVersion: '1.0.1'});
        context.runningPods = [createRunningPod('1', '1.0.1')];

        updatePluginPackageService(service, logger);

        expect(service.registeredUrl).toBe(URL2);
        expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.removePackageUrl).toHaveBeenCalledWith(URL1);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[0][0]).toBe(URL2);
    });

    it('keeps the current version if the service URL changes while an update is in progress', () => {
        const service = createService({url: URL2, registeredUrl: URL1, imageVersion: '1.0.1'});
        context.runningPods = [
            // The oldest Pod doesn't have the current version (rollback)
            createRunningPod('1', '1.0.2', {created: 1000}),
            createRunningPod('2', '1.0.1', {created: 2000}),
        ];

        updatePluginPackageService(service, logger);

        expect(service.updateInProgress).toBe(true);
        expect(scannerCallback.removePackageUrl).toHaveBeenCalledWith(URL1);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[0][0]).toBe(URL2);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[0][1].packageVersion).toBe('1.0.1');
    });

    describe('changed annotations', () => {
        const oldAnnotations = {path: '/old.json', removed: 'true'};
        const newAnnotations = {path: '/new.json'};
        const lastHints = () => scannerCallback.addOrUpdatePackageUrl.mock.lastCall![1];
        const service1 = () => createService({
            url: URL1,
            registeredUrl: URL1,
            imageVersion: '1.0.0',
            annotations: newAnnotations,
            registeredAnnotations: oldAnnotations,
        });

        it('are used only together with a new version', () => {
            const service = service1();
            const oldPod = createRunningPod('1', '1.0.0', {created: 1000});
            const newPod = createRunningPod('2', '1.0.1', {created: 2000});

            // Rolling update started, but no new Pod available yet
            context.runningPods = [oldPod];
            updatePluginPackageService(service, logger);
            expect(lastHints()).toEqual({packageName: 'service1', packageVersion: '1.0.0', ...oldAnnotations});

            context.runningPods = [oldPod, newPod];
            updatePluginPackageService(service, logger);
            expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(1);

            context.runningPods = [newPod];
            updatePluginPackageService(service, logger);
            expect(lastHints()).toEqual({packageName: 'service1', packageVersion: '1.0.1', ...newAnnotations});

            updatePluginPackageService(service, logger);
            expect(lastHints()).toEqual({packageName: 'service1', packageVersion: '1.0.1', ...newAnnotations});
        });

        it('are used with the same version if the package has been removed in the meantime', () => {
            const service = service1();
            updatePluginPackageService(service, logger);
            expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(1);

            context.runningPods = [createRunningPod('1', '1.0.0')];
            updatePluginPackageService(service, logger);
            expect(lastHints()).toEqual({packageName: 'service1', packageVersion: '1.0.0', ...newAnnotations});
        });
    });
});
