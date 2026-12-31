import type {V1Pod} from '@kubernetes/client-node';
import type {KubernetesRunningPod, KubernetesService} from '../../src/js/types';

export const createLogger = (): any => ({
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
});

export const createService = (overrides: Partial<KubernetesService> = {}): KubernetesService => ({
    uid: '123',
    name: 'service1',
    namespace: 'namespace1',
    annotations: {},
    targetPort: '1234',
    url: new URL('http://service1.namespace1:8080'),
    registeredUrl: undefined,
    selector: {
        app: 'MyApp1',
    },
    error: null,
    runningPods: 0,
    firstSeen: 0,
    imageVersion: undefined,
    updateInProgress: false,
    lastModified: 0,
    ...overrides,
});

export const createRunningPod = (uid: string, imageVersion: string, overrides: Partial<KubernetesRunningPod> = {}): KubernetesRunningPod => ({
    uid,
    name: `pod-${uid}`,
    namespace: 'namespace1',
    labels: {
        app: 'MyApp1',
        foo: 'bar',
    },
    created: 0,
    lastModified: 0,
    containers: [{
        imageVersion,
        ports: ['1234'],
    }],
    ...overrides,
});

export const createK8SPod = (uid: string, imageVersion: string, metadata: Record<string, any> = {}, containerPorts: Array<any> = [{containerPort: 1234}]): V1Pod => ({
    metadata: {
        uid,
        name: `pod-${uid}`,
        namespace: 'namespace1',
        labels: {
            app: 'MyApp1',
        },
        ...metadata,
    },
    spec: {
        containers: [{
            name: 'app',
            image: `foo/bar:${imageVersion}`,
            ports: containerPorts,
        }],
    },
    status: {
        phase: 'Running',
        containerStatuses: [{ready: true} as any],
    },
});
