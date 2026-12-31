import context from '../../src/js/context';
import podEventCallback from '../../src/js/scanner/podEventCallback';
import removeStalePods from '../../src/js/scanner/removeStalePods';
import {cancelScheduledServiceUpdates, SERVICE_UPDATE_DELAY_MS} from '../../src/js/scanner/scheduleServiceUpdate';
import {createK8SPod, createLogger, createRunningPod, createService} from './test-utils';

const scannerCallback = {
    addOrUpdatePackageUrl: jest.fn(),
    removePackageUrl: jest.fn()
};

describe('Pod events', () => {

    let logger: any;

    beforeEach(() => {
        jest.useFakeTimers();
        logger = createLogger();
        context.scannerCallback = scannerCallback;
        context.services = [createService()];
        context.runningPods = [];
        scannerCallback.addOrUpdatePackageUrl.mockReset();
        scannerCallback.removePackageUrl.mockReset();
    });

    afterEach(() => {
        cancelScheduledServiceUpdates();
        jest.useRealTimers();
    });

    it('collects numbers and names of all container ports and the creation time', () => {
        podEventCallback(logger)('ADDED', createK8SPod('1', '1.0.0', {
            creationTimestamp: '2026-12-31T10:00:00Z',
        }, [{containerPort: 9090}, {containerPort: 8080, name: 'http'}]));

        expect(context.runningPods.length).toBe(1);
        expect(context.runningPods[0].containers).toEqual([{
            imageVersion: '1.0.0',
            ports: ['9090', '8080', 'http'],
        }]);
        expect(context.runningPods[0].created).toBe(Date.parse('2026-12-31T10:00:00Z'));
    });

    it('waits until all existing pods are reported', () => {
        podEventCallback(logger)('ADDED', createK8SPod('2', '1.0.1', {creationTimestamp: '2026-12-31T11:00:00Z'}));
        jest.advanceTimersByTime(100);
        podEventCallback(logger)('ADDED', createK8SPod('1', '1.0.0', {creationTimestamp: '2026-12-31T10:00:00Z'}));
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(0);

        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS);

        expect(context.services[0].updateInProgress).toBe(true);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[0][1].packageVersion).toBe('1.0.0');
    });

    it('ignores terminating pods', () => {
        const callback = podEventCallback(logger);
        callback('ADDED', createK8SPod('1', '1.0.0'));
        callback('ADDED', createK8SPod('2', '1.0.1'));
        expect(context.runningPods.length).toBe(2);

        callback('MODIFIED', createK8SPod('1', '1.0.0', {deletionTimestamp: '2026-12-31T10:00:00Z'}));
        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS);

        expect(context.runningPods.map(({uid}) => uid)).toEqual(['2']);
        expect(context.services[0].updateInProgress).toBe(false);
        expect(context.services[0].imageVersion).toBe('1.0.1');
    });

    it('removes stale pods of the namespace and updates the services', () => {
        context.services = [createService({imageVersion: '1.0.0', registeredUrl: new URL('http://service1.namespace1:8080')})];
        context.runningPods = [
            createRunningPod('deleted', '1.0.0', {lastModified: 999}),
            createRunningPod('existing', '1.0.1', {lastModified: 1000}),
            createRunningPod('other-namespace', '1.0.0', {lastModified: 1, namespace: 'namespace2'}),
        ];

        removeStalePods('namespace1', 1000, logger);
        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS);

        expect(context.runningPods.map(({uid}) => uid)).toEqual(['existing', 'other-namespace']);
        expect(context.services[0].imageVersion).toBe('1.0.1');
    });

    it('does not update the services if there are no stale pods', () => {
        context.runningPods = [createRunningPod('existing', '1.0.1', {lastModified: 1000})];

        removeStalePods('namespace1', 1000, logger);
        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS);

        expect(context.runningPods.length).toBe(1);
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(0);
    });
});
