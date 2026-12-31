import {loggingUtils} from '@mashroom/mashroom-utils';
import KubernetesRemotePluginPackagesScanner from '../../src/js/scanner/KubernetesRemotePluginPackagesScanner';
import {SERVICE_UPDATE_DELAY_MS} from '../../src/js/scanner/scheduleServiceUpdate';
import context from '../../src/js/context';

const scannerCallback = {
    addOrUpdatePackageUrl: jest.fn(),
    removePackageUrl: jest.fn()
};
context.scannerCallback = scannerCallback;

const mockKubernetesConnector = {
    watchNamespaces: jest.fn(),
    watchServices: jest.fn(),
    watchPods: jest.fn(),
};

const waitForServiceUpdates = () => new Promise((resolve) => setTimeout(resolve, SERVICE_UPDATE_DELAY_MS + 100));

describe('KubernetesRemotePluginPackagesScanner', () => {

    beforeEach(() => {
        context.watchedNamespaces = [];
        context.services = [{
            name: 'existing-service',
            uid: '1212323',
        } as any];
        context.runningPods = [{
            name: 'existing-pod',
            uid: '222222',
            labels: [],
        } as any];
        scannerCallback.addOrUpdatePackageUrl.mockReset();
        scannerCallback.removePackageUrl.mockReset();
        mockKubernetesConnector.watchNamespaces.mockReset();
        mockKubernetesConnector.watchServices.mockReset();
        mockKubernetesConnector.watchPods.mockReset();
    });

    it('watches services and pods in a given list of namespaces', async () => {

        mockKubernetesConnector.watchServices.mockImplementation(async (namespace, labelSelector, cb) => {
            cb('ADDED', {
                metadata: {
                    uid: '1',
                    name: 'my-remote-app',
                    namespace: 'dev-namespace2',
                    annotations: {
                        'mashroom-server.com/remote-plugins': 'true',
                        'mashroom-server.com/remote-plugins-definition-path': '/mashroom.json'
                    }
                },
                spec: {
                    selector: {
                      app: 'my-remote-app',
                    },
                    clusterIP: '127.0.0.1',
                    ports: [
                        {
                            targetPort: 8080,
                            port: 6066
                        }
                    ]
                }
            });
        });
        mockKubernetesConnector.watchPods.mockImplementation(async (namespace, cb) => {
            cb('ADDED', {
                metadata: {
                    uid: '1',
                    name: 'pod1',
                    namespace: 'dev-namespace2',
                    labels: {
                      app: 'my-remote-app',
                    }
                },
                spec: {
                    containers: [{
                        name: 'foo',
                        image: 'foo:1.0.0',
                        ports: [{
                            containerPort: 8080
                        }]
                    }]
                },
                status: {
                    phase: 'Running'
                }
            });
        });

        const scanner = new KubernetesRemotePluginPackagesScanner(null, ['dev-namespace2'], undefined, '.*',
            mockKubernetesConnector, loggingUtils.dummyLoggerFactory);

        await scanner.start();
        await waitForServiceUpdates();

        expect(context.services.length).toBe(2);

        const service = context.services[1];
        expect(service.namespace).toBe('dev-namespace2');
        expect(service.name).toBe('my-remote-app');
        expect(service.error).toBeFalsy();

        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[0][0].toString()).toBe('http://my-remote-app.dev-namespace2:6066/');
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[0][1]).toEqual({
            packageName: 'my-remote-app',
            packageVersion: '1.0.0',
            'mashroom-server.com/remote-plugins': 'true',
            'mashroom-server.com/remote-plugins-definition-path': '/mashroom.json'
        });
        expect(mockKubernetesConnector.watchNamespaces).toHaveBeenCalledTimes(0);
        expect(mockKubernetesConnector.watchServices).toHaveBeenCalledTimes(1);
        expect(mockKubernetesConnector.watchServices.mock.calls[0][0]).toBe('dev-namespace2');
    });

    it('watches services and pods in namespaces found via labelSelector', async () => {

        mockKubernetesConnector.watchNamespaces.mockImplementation(async (labelSelector, cb) => {
            cb('ADDED', {
                metadata: {
                    uid: '1',
                    name: 'dev-namespace1',
                    labels: {
                        environment: 'development'
                    },
                },
            });
            cb('ADDED', {
                metadata: {
                    uid: '2',
                    name: 'dev-namespace2',
                    labels: {
                        environment: 'development'
                    },
                },
            });
        });
        mockKubernetesConnector.watchServices.mockImplementation(async (namespace, labelSelector, cb) => {
            if (namespace === 'dev-namespace2') {
                cb('ADDED', {
                    metadata: {
                        uid: '1',
                        name: 'my-remote-app',
                        namespace: 'dev-namespace2',
                    },
                    spec: {
                        selector: {
                            app: 'my-remote-app',
                        },
                        clusterIP: '127.0.0.1',
                        ports: [
                            {
                                targetPort: 8080,
                                port: 6066
                            }
                        ]
                    }
                });
            }
        });
        mockKubernetesConnector.watchPods.mockImplementation(async (namespace, cb) => {
            if (namespace === 'dev-namespace2') {
                cb('ADDED', {
                    metadata: {
                        uid: '1',
                        name: 'pod1',
                        namespace: 'dev-namespace2',
                        labels: {
                            app: 'my-remote-app',
                        }
                    },
                    spec: {
                        containers: [{
                            name: 'foo',
                            image: 'foo:1.0.0',
                            ports: [{
                                containerPort: 8080
                            }]
                        }]
                    },
                    status: {
                        phase: 'Running'
                    }
                });
            }
        });

        const scanner = new KubernetesRemotePluginPackagesScanner(['environment=development'], null, undefined, '.*',
            mockKubernetesConnector, loggingUtils.dummyLoggerFactory);

        await scanner.start();
        await waitForServiceUpdates();

        expect(context.services.length).toBe(2);

        const service = context.services[1];
        expect(service.namespace).toBe('dev-namespace2');
        expect(service.name).toBe('my-remote-app');
        expect(service.error).toBeFalsy();

        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[0][0].toString()).toBe('http://my-remote-app.dev-namespace2:6066/');
        expect(mockKubernetesConnector.watchNamespaces).toHaveBeenCalledTimes(1);
        expect(mockKubernetesConnector.watchNamespaces.mock.calls[0][0]).toBe('environment=development');
        expect(mockKubernetesConnector.watchServices).toHaveBeenCalledTimes(2);
        expect(mockKubernetesConnector.watchServices.mock.calls[0][0]).toBe('dev-namespace1');
        expect(mockKubernetesConnector.watchServices.mock.calls[1][0]).toBe('dev-namespace2');
    });

    it('watches services with a labelSelector', async () => {

        mockKubernetesConnector.watchNamespaces.mockImplementation(async (labelSelector, cb) => {
            cb('ADDED', {
                metadata: {
                    uid: '1',
                    name: 'dev-namespace1',
                    labels: {
                        environment: 'development'
                    },
                },
            });
        });
        mockKubernetesConnector.watchServices.mockImplementation(async (namespace, labelSelector, cb) => {
            cb('ADDED', {
                metadata: {
                    uid: '1',
                    name: 'my-remote-app',
                    namespace: 'dev-namespace1',
                },
                spec: {
                    selector: {
                        app: 'my-remote-app',
                    },
                    clusterIP: '127.0.0.1',
                    ports: [
                        {
                            targetPort: 8080,
                            port: 6066
                        }
                    ]
                }
            });
        });
        mockKubernetesConnector.watchPods.mockImplementation(async (namespace, cb) => {
            cb('ADDED', {
                metadata: {
                    uid: '1',
                    name: 'pod1',
                    namespace: 'dev-namespace1',
                    labels: {
                        app: 'my-remote-app',
                    }
                },
                spec: {
                    containers: [{
                        name: 'foo',
                        image: 'foo:1.0.0',
                        ports: [{
                            containerPort: 8080
                        }]
                    }]
                },
                status: {
                    phase: 'Running'
                }
            });
        });

        const scanner = new KubernetesRemotePluginPackagesScanner('foo=bar', null, ['environment=dev'], undefined,
            mockKubernetesConnector, loggingUtils.dummyLoggerFactory);

        await scanner.start();
        await waitForServiceUpdates();

        expect(context.services.length).toBe(2);

        const service = context.services[1];
        expect(service.namespace).toBe('dev-namespace1');
        expect(service.name).toBe('my-remote-app');

        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(1);
        expect(mockKubernetesConnector.watchNamespaces).toHaveBeenCalledTimes(1);
        expect(mockKubernetesConnector.watchNamespaces.mock.calls[0][0]).toBe('foo=bar');
        expect(mockKubernetesConnector.watchServices).toHaveBeenCalledTimes(1);
        expect(mockKubernetesConnector.watchServices.mock.calls[0][0]).toBe('dev-namespace1');
        expect(mockKubernetesConnector.watchServices.mock.calls[0][1]).toBe('environment=dev');
    });

    it('removes the plugin package if a service gets deleted', async () => {

        mockKubernetesConnector.watchServices.mockImplementation(async (namespace, labelSelector, cb) => {
            cb('DELETED', {
                metadata: {
                    uid: '1',
                    name: 'my-remote-app',
                    namespace: 'dev-namespace1',
                },
                spec: {
                    selector: {
                        app: 'my-remote-app',
                    },
                    clusterIP: '127.0.0.1',
                    ports: [
                        {
                            targetPort: 8080,
                            port: 6066
                        }
                    ]
                }
            });
        });

        context.services.push({
            uid: '1',
            name: 'my-remote-app',
            namespace: 'dev-namespace1',
            annotations: {},
            targetPort: '8088',
            url: new URL('http://my-remote-app.dev-namespace1:6066'),
            registeredUrl: new URL('http://my-remote-app.dev-namespace1:6066'),
            selector: {},
            error: null,
            lastModified: 0,
            firstSeen: 0,
            updateInProgress: false,
            imageVersion: undefined,
            runningPods: 0,
        });

        const scanner = new KubernetesRemotePluginPackagesScanner(null, ['dev-namespace2'], undefined, '.*',
            mockKubernetesConnector, loggingUtils.dummyLoggerFactory);

        await scanner.start();
        await waitForServiceUpdates();

        expect(context.services.length).toBe(1);

        expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.removePackageUrl.mock.calls[0][0].toString()).toBe('http://my-remote-app.dev-namespace1:6066/');
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(0);
    });

    it('removes the plugin package if no pod running', async () => {

        mockKubernetesConnector.watchPods.mockImplementation(async (namespace, cb) => {
            cb('MODIFIED', {
                metadata: {
                    uid: '1',
                    name: 'pod1',
                    namespace: 'dev-namespace1',
                    labels: {
                        app: 'my-remote-app',
                    }
                },
                spec: {
                    containers: [{
                        name: 'foo',
                        image: 'foo:1.0.1',
                        ports: [{
                            containerPort: 8080
                        }]
                    }]
                },
                status: {
                    phase: 'Failed'
                }
            });
        });

        context.services.push({
            uid: '1',
            name: 'my-remote-app',
            namespace: 'dev-namespace1',
            annotations: {},
            targetPort: '8088',
            url: new URL('http://my-remote-app.dev-namespace1:6066'),
            registeredUrl: new URL('http://my-remote-app.dev-namespace1:6066'),
            selector: {
                app: 'my-remote-app',
            },
            error: null,
            lastModified: 0,
            firstSeen: 0,
            updateInProgress: false,
            imageVersion: '1.0.1',
            runningPods: 1,
        });
        context.runningPods.push({
            uid: '1',
            name: 'pod1',
            namespace: 'dev-namespace1',
            labels: {
                app: 'my-remote-app',
            },
            containers: [],
            created: 0,
            lastModified: 0,
        });

        const scanner = new KubernetesRemotePluginPackagesScanner(null, ['dev-namespace2'], undefined, '.*',
            mockKubernetesConnector, loggingUtils.dummyLoggerFactory);

        await scanner.start();
        await waitForServiceUpdates();

        expect(context.services.length).toBe(2);

        expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.removePackageUrl.mock.calls[0][0].toString()).toBe('http://my-remote-app.dev-namespace1:6066/');
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(0);
    });

    it('replaces service and re-creates the plugin package when its port changes', async () => {

        let watchCb;
        mockKubernetesConnector.watchServices.mockImplementation(async (namespace, labelSelector, cb) => {
            watchCb = cb;
            watchCb('ADDED', {
                metadata: {
                    uid: '1',
                    name: 'my-remote-app',
                    namespace: 'dev-namespace2',
                },
                spec: {
                    selector: {
                        app: 'my-remote-app',
                    },
                    clusterIP: '127.0.0.1',
                    ports: [
                        {
                            targetPort: 8080,
                            port: 6066
                        }
                    ]
                }
            });
        });
        mockKubernetesConnector.watchPods.mockImplementation(async (namespace, cb) => {
            cb('ADDED', {
                metadata: {
                    uid: '1',
                    name: 'pod1',
                    namespace: 'dev-namespace2',
                    labels: {
                        app: 'my-remote-app',
                    }
                },
                spec: {
                    containers: [{
                        name: 'foo',
                        image: 'foo:1.0.0',
                        ports: [{
                            containerPort: 8080
                        }]
                    }]
                },
                status: {
                    phase: 'Running'
                }
            });
        });

        const scanner = new KubernetesRemotePluginPackagesScanner(null, ['dev-namespace2'], undefined, '.*',
            mockKubernetesConnector, loggingUtils.dummyLoggerFactory);

        await scanner.start();
        await waitForServiceUpdates();

        expect(context.services.length).toBe(2);
        expect(context.services[1].url?.toString()).toBe('http://my-remote-app.dev-namespace2:6066/');

        watchCb!('MODIFIED', {
            metadata: {
                uid: '1',
                name: 'my-remote-app',
                namespace: 'dev-namespace2',
            },
            spec: {
                selector: {
                    app: 'my-remote-app',
                },
                clusterIP: '127.0.0.1',
                ports: [
                    {
                        targetPort: 8080,
                        port: 6067
                    }
                ]
            }
        });

        await waitForServiceUpdates();

        expect(context.services.length).toBe(2);
        expect(context.services[1].url?.toString()).toBe('http://my-remote-app.dev-namespace2:6067/');

        expect(scannerCallback.removePackageUrl).toHaveBeenCalledTimes(1);
        expect(scannerCallback.removePackageUrl.mock.calls[0][0].toString()).toBe('http://my-remote-app.dev-namespace2:6066/');
        expect(scannerCallback.addOrUpdatePackageUrl).toHaveBeenCalledTimes(2);
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[1][0].toString()).toBe('http://my-remote-app.dev-namespace2:6067/');
        expect(scannerCallback.addOrUpdatePackageUrl.mock.calls[1][1]).toEqual({
            packageName: 'my-remote-app',
            packageVersion: '1.0.0',
        });
    });

    it('removes pods deleted while the watcher was disconnected', async () => {
        mockKubernetesConnector.watchServices.mockImplementation(async () => new AbortController());
        mockKubernetesConnector.watchPods.mockImplementation(async () => new AbortController());

        const scanner = new KubernetesRemotePluginPackagesScanner(null, ['dev-namespace2'], undefined, '.*',
            mockKubernetesConnector, loggingUtils.dummyLoggerFactory);
        await scanner.start();
        await waitForServiceUpdates();

        context.runningPods = [
            {uid: '1', name: 'deleted', namespace: 'dev-namespace2', labels: {}, containers: [], created: 0, lastModified: 999},
            {uid: '2', name: 'existing', namespace: 'dev-namespace2', labels: {}, containers: [], created: 0, lastModified: 1000},
        ];
        const onResync = mockKubernetesConnector.watchPods.mock.calls[0][2];
        onResync(1000);

        expect(context.runningPods.map(({name}) => name)).toEqual(['existing']);

        await scanner.stop();
    });

});
