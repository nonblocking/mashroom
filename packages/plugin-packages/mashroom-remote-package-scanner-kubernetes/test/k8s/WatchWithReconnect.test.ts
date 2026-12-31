import WatchWithReconnect from '../../src/js/k8s/WatchWithReconnect';
import {createLogger} from '../scanner/test-utils';

const mockWatch = jest.fn();
jest.mock('@kubernetes/client-node', () => ({
    Watch: jest.fn(() => ({watch: mockWatch})),
}));

describe('WatchWithReconnect', () => {

    let logger: any;

    // The callbacks passed to the K8S client by the given connection
    const emit = (connection: number, phase: string, obj: any) => mockWatch.mock.calls[connection][2](phase, obj);
    const disconnect = (connection: number) => mockWatch.mock.calls[connection][3](null);

    beforeEach(() => {
        jest.useFakeTimers();
        logger = createLogger();
        mockWatch.mockReset();
        mockWatch.mockImplementation(async () => new AbortController());
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('logs errors thrown by the callback and continues', async () => {
        const cb = jest.fn().mockImplementationOnce(() => {
            throw new Error('booom');
        });
        await new WatchWithReconnect({} as any, logger).watch('/foo', {}, cb);

        expect(() => emit(0, 'ADDED', {})).not.toThrow();
        emit(0, 'MODIFIED', {});

        expect(cb).toHaveBeenCalledTimes(2);
        expect(logger.error).toHaveBeenCalledTimes(1);
    });

    it('triggers a resync only after a reconnect', async () => {
        const onResync = jest.fn();
        await new WatchWithReconnect({} as any, logger).watch('/foo', {}, jest.fn(), onResync);

        await jest.advanceTimersByTimeAsync(20000);
        expect(onResync).toHaveBeenCalledTimes(0);

        disconnect(0);
        await jest.advanceTimersByTimeAsync(1000);
        const connectTs = Date.now();
        expect(mockWatch).toHaveBeenCalledTimes(2);
        expect(onResync).toHaveBeenCalledTimes(0);

        await jest.advanceTimersByTimeAsync(5000);
        expect(onResync).toHaveBeenCalledTimes(1);
        expect(onResync).toHaveBeenCalledWith(connectTs);
    });

    it('does not trigger a resync if the reconnect fails', async () => {
        const onResync = jest.fn();
        await new WatchWithReconnect({} as any, logger).watch('/foo', {}, jest.fn(), onResync);

        mockWatch.mockImplementation(async (path, params, cb, done) => {
            done(new Error('Connection refused'));
            return new AbortController();
        });
        disconnect(0);
        await jest.advanceTimersByTimeAsync(20000);

        expect(mockWatch.mock.calls.length).toBeGreaterThan(5);
        expect(onResync).toHaveBeenCalledTimes(0);
    });

    it('does not trigger a resync if the connection is lost again or the watcher aborted', async () => {
        const onResync = jest.fn();
        const watcher = await new WatchWithReconnect({} as any, logger).watch('/foo', {}, jest.fn(), onResync);

        disconnect(0);
        await jest.advanceTimersByTimeAsync(4000);
        disconnect(1);
        await jest.advanceTimersByTimeAsync(4000);
        expect(mockWatch).toHaveBeenCalledTimes(3);
        expect(onResync).toHaveBeenCalledTimes(0);

        watcher.abort();
        await jest.advanceTimersByTimeAsync(20000);
        expect(onResync).toHaveBeenCalledTimes(0);
    });
});
