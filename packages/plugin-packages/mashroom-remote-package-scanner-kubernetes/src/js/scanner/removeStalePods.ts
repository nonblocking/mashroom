import context from '../context';
import {scheduleServiceUpdate} from './scheduleServiceUpdate';
import type {MashroomLogger} from '@mashroom/mashroom/type-definitions';

/**
 * Remove all Pods in the namespace that have not been reported since the given timestamp.
 * Those have been deleted while the watcher was not connected.
 */
export default (namespace: string, notSeenSince: number, logger: MashroomLogger) => {
    const stalePods = context.runningPods.filter((pod) => pod.namespace === namespace && pod.lastModified < notSeenSince);
    if (stalePods.length === 0) {
        return;
    }

    logger.info(`Removing Kubernetes Pods in namespace ${namespace} that no longer exist: ${stalePods.map(({name}) => name).join(', ')}`);
    context.runningPods = context.runningPods.filter((pod) => !stalePods.includes(pod));

    // Update all services
    context.services.forEach((service) => scheduleServiceUpdate(service, logger));
};
