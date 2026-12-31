import context from '../../src/js/context';
import serviceEventCallback from '../../src/js/scanner/serviceEventCallback';
import {cancelScheduledServiceUpdates} from '../../src/js/scanner/scheduleServiceUpdate';
import {createLogger} from './test-utils';

const createK8SService = (annotations?: Record<string, string>) => ({
    metadata: {
        uid: '1',
        name: 'service1',
        namespace: 'namespace1',
        annotations,
    },
    spec: {
        clusterIP: '127.0.0.1',
        ports: [{port: 8080, targetPort: 'http'}],
    },
});

describe('serviceEventCallback', () => {

    beforeEach(() => {
        context.services = [];
    });

    afterEach(() => {
        cancelScheduledServiceUpdates();
    });

    it('takes over changed and removed annotations of an existing service', () => {
        const callback = serviceEventCallback(/.*/, createLogger());

        callback('ADDED', createK8SService({path: '/old.json'}));
        expect(context.services[0].annotations).toEqual({path: '/old.json'});

        callback('MODIFIED', createK8SService({path: '/new.json'}));
        expect(context.services.length).toBe(1);
        expect(context.services[0].annotations).toEqual({path: '/new.json'});

        callback('MODIFIED', createK8SService());
        expect(context.services[0].annotations).toEqual({});
    });
});
