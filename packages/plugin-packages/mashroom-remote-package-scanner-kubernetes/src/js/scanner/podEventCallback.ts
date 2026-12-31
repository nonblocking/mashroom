import context from '../context';
import {scheduleServiceUpdate} from './scheduleServiceUpdate';
import type {MashroomLogger} from '@mashroom/mashroom/type-definitions';
import type {V1Pod} from '@kubernetes/client-node';
import type {KubernetesContainer, KubernetesWatchCallback} from '../types';

export default (logger: MashroomLogger): KubernetesWatchCallback<V1Pod> => (event, pod) => {
    if (!pod.metadata || ! pod.metadata.uid) {
        return;
    }

    // IMPORTANT: we consider only Pods which are running, not terminating and where all containers are ready
    if (pod.metadata.deletionTimestamp || pod.status?.phase !== 'Running' || pod.status?.containerStatuses?.find((cs) => !cs.ready)) {
        event = 'DELETED';
    }

    if (event === 'ADDED' || event === 'MODIFIED') {
        logger.debug(`Kubernetes Pod added or modified: ${pod.metadata.name}, namespace: ${pod.metadata.namespace}`);

        let kubernetesPod = context.runningPods.find((existingPod) => existingPod.uid === pod.metadata?.uid);
        if (!kubernetesPod) {
            const containers: Array<KubernetesContainer> = [];
            if (pod.spec?.containers) {
                pod.spec.containers.forEach((container) => {
                    const ports = (container.ports ?? []).flatMap(({containerPort, name}) => name ? [String(containerPort), name] : [String(containerPort)]);
                    const imageVersion = container.image ? container.image.split(':').pop() : undefined;
                    if (ports.length > 0 && imageVersion) {
                        containers.push({
                            ports,
                            imageVersion,
                        });
                    }
                });
            }

            kubernetesPod = {
                uid: pod.metadata.uid,
                name: pod.metadata.name ?? pod.metadata.uid,
                namespace: pod.metadata.namespace,
                labels: {},
                containers,
                // The watch API delivers the timestamp as string
                created: pod.metadata.creationTimestamp ? new Date(pod.metadata.creationTimestamp).getTime() : Date.now(),
                lastModified: Date.now(),
            };
            context.runningPods.push(kubernetesPod);
        }

        kubernetesPod.labels = pod.metadata.labels ?? {};
        kubernetesPod.lastModified = Date.now();

        // Update all services
        context.services.forEach((service) => scheduleServiceUpdate(service, logger));

    } else if (event === 'DELETED') {
        logger.debug(`Kubernetes Pod removed: ${pod.metadata.name}, namespace: ${pod.metadata.namespace}`);

        const kubernetesPod = context.runningPods.find((existingPid) => existingPid.uid === pod.metadata?.uid);
        if (kubernetesPod) {
            context.runningPods = context.runningPods.filter((p) => p.uid !== kubernetesPod.uid);

            // Update all services
            context.services.forEach((service) => scheduleServiceUpdate(service, logger));
        }
    }
};
