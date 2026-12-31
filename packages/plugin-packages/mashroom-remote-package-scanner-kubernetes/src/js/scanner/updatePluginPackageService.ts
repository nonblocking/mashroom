import context from '../context';
import type {MashroomLogger} from '@mashroom/mashroom/type-definitions';
import type {KubernetesService} from '../types';

export default (service: KubernetesService, logger: MashroomLogger) => {
    const {url, registeredUrl, selector} = service;
    if (!url) {
        return;
    }

    const pods = context.runningPods.filter((pod) => {
        if (pod.namespace !== service.namespace || !selector || Object.keys(selector).length === 0) {
            return false;
        }
        return Object.keys(selector).every((key) => pod.labels[key] === selector[key]);
    });

    service.runningPods = pods.length;

    if (pods.length === 0) {
        // No running pods found
        if (registeredUrl) {
            context.scannerCallback?.removePackageUrl(registeredUrl);
            logger.info(`Remote plugin package removed because not running Pods found for Kubernetes Service: ${service.name}`);
        }

        service.registeredUrl = undefined;
        service.registeredAnnotations = undefined;
        service.imageVersion = undefined;
        service.updateInProgress = false;
        service.error = 'No running Pods';
        return;
    }

    // The image versions of the containers the service points to, oldest Pod first
    const imageVersions = [...pods]
        .sort((pod1, pod2) => pod1.created - pod2.created)
        .map((pod) => pod.containers.find(({ports}) => service.targetPort && ports.includes(service.targetPort))?.imageVersion)
        .filter((imageVersion) => !!imageVersion);

    if (imageVersions.length === 0) {
        service.updateInProgress = false;
        const error = `No container with port ${service.targetPort} found`;
        if (service.error !== error) {
            logger.error(`${error} in the running Pods of Kubernetes Service: ${service.name}, namespace: ${service.namespace}`);
        }
        service.error = error;
        return;
    }

    service.error = null;

    const urlChange = !!registeredUrl && registeredUrl.toString() !== url.toString();
    const updateInProgress = new Set(imageVersions).size > 1;
    if (updateInProgress && !service.updateInProgress) {
        logger.info(`Pods with different image versions found for Kubernetes Service: ${service.name}. Waiting until all have the same version.`);
    }
    service.updateInProgress = updateInProgress;

    if (updateInProgress && registeredUrl && !urlChange) {
        // Keep the current version until all Pods have the same one, because until then any request could be answered by an old or a new Pod
        return;
    }

    // If an update is in progress and nothing is registered yet, the version of the oldest Pod must be used:
    // it changes when the update is finished, and only then the (possibly wrong) definition gets replaced
    const imageVersion = updateInProgress && service.imageVersion ? service.imageVersion : imageVersions[0];

    // Use changed annotations only together with a new version, because at the beginning of a rolling update
    // the service already has the new annotations, but only old Pods are running (e.g. the new definition path wouldn't exist there)
    const annotations = service.imageVersion === imageVersion && service.registeredAnnotations || service.annotations;

    if (service.imageVersion !== imageVersion) {
        logger.info(`Image version changed for Kubernetes Service: ${service.name}. Image version: ${service.imageVersion} -> ${imageVersion}`);
    }
    if (urlChange) {
        logger.info(`URL changed for Kubernetes Service: ${service.name}. URL: ${registeredUrl} -> ${url}`);
        context.scannerCallback?.removePackageUrl(registeredUrl);
    }

    // Add or update the remote package in any case, which is the safest approach
    // (even if the number of Pods didn't change)
    context.scannerCallback?.addOrUpdatePackageUrl(url, {
        packageName: service.name,
        packageVersion: imageVersion,
        ...annotations,
    });

    service.registeredUrl = url;
    service.registeredAnnotations = annotations;
    service.imageVersion = imageVersion;
    service.lastModified = Date.now();
};
