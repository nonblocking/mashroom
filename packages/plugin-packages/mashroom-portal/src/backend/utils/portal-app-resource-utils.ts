
import type {MashroomPortalApp} from '../../../type-definitions';

/*
 * Get the full URI for a (decoded) resource path.
 * Special characters are encoded, so the path cannot inject a query or fragment.
 */
export const getPortalAppResourceUri = (portalApp: MashroomPortalApp, resourcePath: string): string => {
    const encodedResourcePath = encodeURI(resourcePath).replace(/[?#]/g, encodeURIComponent);
    return `${portalApp.resourcesRootUrl}/${encodedResourcePath}`;
};

/*
 * A proxy target could be a sub path of the resource base URL,
 * so, we need to make sure that resource requests are not misused to access an API endpoint.
 *
 * If a proxy target also serves resources of the App only paths with a file extension are considered as resources.
 */
export const isPortalAppApiEndpoint = (portalApp: MashroomPortalApp, resourceUri: string): boolean => {
    if (!portalApp.proxies || !/^https?:/i.test(resourceUri)) {
        return false;
    }

    const resource = normalizeForComparison(resourceUri);
    if (resource === null) {
        return true;
    }

    const hasExtension = /\.\w{2,5}$/.test(resource);
    const {resources, sharedResources} = portalApp;
    const knownResources = [
        portalApp.resourcesRootUrl,
        ...[resources?.js, resources?.css, sharedResources?.js, sharedResources?.css]
            .flatMap((paths) => paths ?? [])
            .map((path) => getPortalAppResourceUri(portalApp, path)),
    ].map(normalizeForComparison);

    return Object.values(portalApp.proxies).some(({targetUri}) => {
        const target = normalizeForComparison(targetUri);
        if (target === null || !isSameOrSubPath(resource, target)) {
            return false;
        }
        const servesResources = knownResources.some((knownResource) => knownResource !== null && isSameOrSubPath(knownResource, target));
        return !servesResources || !hasExtension;
    });
};

const isSameOrSubPath = (path: string, basePath: string): boolean => path === basePath || path.startsWith(`${basePath}/`);

/*
 * Remove everything that servers might ignore: case, multiple slashes, backslashes and path parameters (;foo).
 * The protocol is ignored as well, because the same endpoint could be available via HTTP and WebSocket.
 */
const normalizeForComparison = (url: string): string | null => {
    try {
        const {host, pathname} = new URL(url);
        const path = decodeURIComponent(pathname)
            .replace(/;[^/\\]*/g, '')
            .replace(/[/\\]+/g, '/')
            .replace(/\/$/, '');
        return `${host}${path}`.toLowerCase();
    } catch {
        return null;
    }
};
