import {Watch} from '@kubernetes/client-node';

import type {MashroomLogger} from '@mashroom/mashroom/type-definitions';
import type {KubeConfig} from '@kubernetes/client-node';
import type {KUBERNETES_WATCH_EVENTS, KubernetesResyncCallback, KubernetesWatchCallback, KubernetesWatcher} from '../types';

const RECONNECT_DELAY_MS = 1000;
// The time to wait after a reconnect until all existing objects should have been reported again
const RESYNC_DELAY_MS = 5000;

export default class WatchWithReconnect {
    #watch: Watch;
    constructor(k8sClient: KubeConfig, private logger: MashroomLogger) {
        this.#watch = new Watch(k8sClient);
    }

    public async watch<T>(path: string, queryParams: Record<string, string | number | undefined>, cb: KubernetesWatchCallback<T>, onResync?: KubernetesResyncCallback): Promise<KubernetesWatcher> {
        let aborted = false;
        let controller: AbortController | undefined;
        let resyncTimeout: NodeJS.Timeout | undefined;

        const startWatcher = async (reconnect: boolean) => {
            this.logger.info('Adding K8S watcher for path: ', path);

            const connectTs = Date.now();
            let connectionLost = false;

            controller = await this.#watch.watch(path, queryParams, (phase, apiObj) => {
                try {
                    cb(phase as KUBERNETES_WATCH_EVENTS, apiObj);
                } catch (e) {
                    // The K8S client would silently ignore the error
                    this.logger.error(`Processing K8S event ${phase} on ${path} failed:`, e);
                }
            }, (error) => {
                connectionLost = true;
                clearTimeout(resyncTimeout);
                if (!error) {
                    this.logger.info(`K8S Watcher on ${path} lost connection`);
                } else {
                    this.logger.error(`K8S Watcher error on ${path}:`, error);
                }
                if (!aborted) {
                    this.logger.info(`Reconnecting K8S Watcher on ${path}...`);
                    setTimeout(() => {
                        startWatcher(true);
                    }, RECONNECT_DELAY_MS);
                }
            });

            if (reconnect && onResync && !connectionLost && !aborted) {
                // DELETED events might have been lost while disconnected, but all existing objects are reported again
                resyncTimeout = setTimeout(() => onResync(connectTs), RESYNC_DELAY_MS);
            }
        };

        await startWatcher(false);

        return {
            abort() {
                aborted = true;
                clearTimeout(resyncTimeout);
                if (controller) {
                    controller.abort();
                }
            }
        };
    }
}
