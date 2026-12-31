import context from '../context';
import updatePluginPackageService from './updatePluginPackageService';
import type {MashroomLogger} from '@mashroom/mashroom/type-definitions';
import type {KubernetesService} from '../types';

export const SERVICE_UPDATE_DELAY_MS = 1000;

const pendingUpdates: Map<KubernetesService, NodeJS.Timeout> = new Map();

/**
 * Update the service after a short delay, because Kubernetes reports existing Pods one by one after (re-)connecting.
 * Further events don't extend the delay, otherwise the update could be postponed forever in a busy namespace.
 */
export const scheduleServiceUpdate = (service: KubernetesService, logger: MashroomLogger) => {
    if (pendingUpdates.has(service)) {
        return;
    }
    pendingUpdates.set(service, setTimeout(() => {
        pendingUpdates.delete(service);
        if (!context.services.includes(service)) {
            // Removed in the meantime
            return;
        }
        try {
            updatePluginPackageService(service, logger);
        } catch (e: any) {
            service.error = `Update failed: ${e.message}`;
            logger.error(`Updating Kubernetes Service failed: ${service.name}, namespace: ${service.namespace}`, e);
        }
    }, SERVICE_UPDATE_DELAY_MS));
};

export const cancelScheduledServiceUpdates = () => {
    pendingUpdates.forEach((timeout) => clearTimeout(timeout));
    pendingUpdates.clear();
};
