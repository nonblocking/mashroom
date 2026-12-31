import context from '../../src/js/context';
import updatePluginPackageService from '../../src/js/scanner/updatePluginPackageService';
import {cancelScheduledServiceUpdates, scheduleServiceUpdate, SERVICE_UPDATE_DELAY_MS} from '../../src/js/scanner/scheduleServiceUpdate';
import {createLogger, createService} from './test-utils';

jest.mock('../../src/js/scanner/updatePluginPackageService', () => ({
    __esModule: true,
    default: jest.fn(),
}));
const updateMock = updatePluginPackageService as jest.Mock;

describe('scheduleServiceUpdate', () => {

    let logger: any;

    beforeEach(() => {
        jest.useFakeTimers();
        logger = createLogger();
        updateMock.mockReset();
    });

    afterEach(() => {
        cancelScheduledServiceUpdates();
        jest.useRealTimers();
    });

    it('combines multiple updates without extending the delay', () => {
        const service = createService();
        context.services = [service];

        scheduleServiceUpdate(service, logger);
        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS - 1);
        scheduleServiceUpdate(service, logger);
        expect(updateMock).toHaveBeenCalledTimes(0);

        jest.advanceTimersByTime(1);
        expect(updateMock).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS);
        expect(updateMock).toHaveBeenCalledTimes(1);

        scheduleServiceUpdate(service, logger);
        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS);
        expect(updateMock).toHaveBeenCalledTimes(2);
    });

    it('updates the other services if one fails', () => {
        const service1 = createService({uid: '1'});
        const service2 = createService({uid: '2'});
        context.services = [service1, service2];
        updateMock.mockImplementationOnce(() => {
            throw new Error('booom');
        });

        scheduleServiceUpdate(service1, logger);
        scheduleServiceUpdate(service2, logger);
        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS);

        expect(updateMock).toHaveBeenCalledTimes(2);
        expect(service1.error).toBe('Update failed: booom');
        expect(service2.error).toBeNull();
        expect(logger.error).toHaveBeenCalledTimes(1);
    });

    it('ignores services removed in the meantime', () => {
        const service = createService();
        context.services = [service];

        scheduleServiceUpdate(service, logger);
        context.services = [];
        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS);

        expect(updateMock).toHaveBeenCalledTimes(0);
    });

    it('cancels scheduled updates', () => {
        const service = createService();
        context.services = [service];

        scheduleServiceUpdate(service, logger);
        cancelScheduledServiceUpdates();
        jest.advanceTimersByTime(SERVICE_UPDATE_DELAY_MS);

        expect(updateMock).toHaveBeenCalledTimes(0);
    });
});
