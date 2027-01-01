
import {createHash} from 'crypto';
import {moduleUtils} from '@mashroom/mashroom-utils';
import context from '../context/global-portal-context';
import {SERVER_SIDE_RENDERED_EMBEDDED_APP_INSTANCE_ID_PREFIX} from '../constants';
import {getUser, isAppPermitted} from './security-utils';
import {getResourceAsString} from './resource-utils';
import {createPortalAppSetup} from './create-portal-app-setup';
import {getEnhancementPluginWithAddSSRRouteRequestHeaders} from './app-enhancement-utils';

import type {MashroomLogger} from '@mashroom/mashroom/type-definitions';
import type {Request} from 'express';
import type {MashroomMemoryCacheService} from '@mashroom/mashroom-memory-cache/type-definitions';
import type {
    MashroomPortalAppSetup,
    MashroomPortalService,
    MashroomPortalAppCaching,
    MashroomPortalAppPluginSSRBootstrapFunction,
    MashroomPortalApp,
    MashroomPortalAppSSRRemoteRequest,
    MashroomPortalAppSSRResult,
    MashroomPortalAppSSRResultEmbeddedApps,
} from '../../../type-definitions';
import type {
    MashroomPortalIncludeStyleServerSideRenderedAppsResult,
    SSRRenderResult,
    MashroomPortalPageApps, MashroomPortalContentRenderResult, MashroomPortalPluginRegistry,
} from '../../../type-definitions/internal';

type RenderEmbeddedPortalAppsFn = (hostHtml: string, portalPageApps: MashroomPortalPageApps) => Promise<MashroomPortalContentRenderResult>;

const CACHE_REGION = 'mashroom-portal-ssr';

type CacheKeys = {
    /* Used for results that can be shared between users */
    readonly shared: string | null;
    /* Used for results that are only valid for the current user */
    readonly user: string;
}

const getCacheKeys = (pluginName: string, portalAppSetup: MashroomPortalAppSetup, cachingConfig: MashroomPortalAppCaching | null | undefined, req: Request): CacheKeys | null => {
    const cachePolicy = cachingConfig?.ssrHtml || 'same-config-and-user';
    if (cachePolicy !== 'same-config' && cachePolicy !== 'same-config-and-user') {
        return null;
    }

    const user = getUser(req);
    const {appId, lang, appConfig} = portalAppSetup;
    const toKey = (...data: Array<unknown>) => createHash('sha256').update(JSON.stringify(data)).digest('hex');

    return {
        shared: cachePolicy === 'same-config' ? toKey(pluginName, appId, lang, appConfig) : null,
        // The roles are part of the key because the permissions depend on them
        user: toKey(pluginName, appId, lang, appConfig, user ? [user.username, [...user.roles ?? []].sort()] : null),
    };
};

const recursivelyRenderEmbeddedApps = async (rootAppHtml: string, embeddedApps: MashroomPortalAppSSRResultEmbeddedApps, renderEmbeddedPortalAppsFn: RenderEmbeddedPortalAppsFn, req: Request, logger: MashroomLogger): Promise<SSRRenderResult> => {
    const pluginRegistry = context.pluginRegistry;
    const mashroomSecurityUser = getUser(req);

    const embeddedPortalPageApps: MashroomPortalPageApps = {};
    for (const {pluginName, appAreaId, appConfig} of embeddedApps) {
        logger.debug(`Adding server-side embedded Portal App '${pluginName}' to areaId: ${appAreaId}`);

        const portalApp = pluginRegistry.portalApps.find((app) => app.name === pluginName);
        if (!portalApp) {
            logger.error(`Portal App not found: ${pluginName}`);
            continue;
        }

        if (!await isAppPermitted(req, pluginName, null, portalApp)) {
            logger.error(`User '${mashroomSecurityUser ? mashroomSecurityUser.username : 'anonymous'}' is not allowed to access Portal App: ${pluginName}`);
            continue;
        }

        const appSetup = await createPortalAppSetup(portalApp, null, appConfig, mashroomSecurityUser, pluginRegistry, req);

        embeddedPortalPageApps[appAreaId] = embeddedPortalPageApps[appAreaId] || [];
        embeddedPortalPageApps[appAreaId].push({
            pluginName,
            instanceId: `${SERVER_SIDE_RENDERED_EMBEDDED_APP_INSTANCE_ID_PREFIX}_${appSetup.appId}`,
            appSetup,
        });
    }

    const {resultHtml: html, serverSideRenderingInjectHeadScript: injectHeadScript, embeddedPortalPageApps: embeddedSubPortalApps} = await renderEmbeddedPortalAppsFn(rootAppHtml, embeddedPortalPageApps);
    Object.keys(embeddedSubPortalApps).forEach((appAreaId) => {
        embeddedPortalPageApps[appAreaId] = embeddedPortalPageApps[appAreaId] || [];
        embeddedPortalPageApps[appAreaId].push(...embeddedSubPortalApps[appAreaId]);
    });

    return {
        html,
        injectHeadScript,
        embeddedPortalPageApps,
    };
};

const renderServerSideWithCache = async (pluginName: string, portalApp: MashroomPortalApp, portalAppSetup: MashroomPortalAppSetup,
                                         renderEmbeddedPortalAppsFn: RenderEmbeddedPortalAppsFn, renderTimeoutMs: number,
                                         pluginRegistry: MashroomPortalPluginRegistry,
                                         req: Request, logger: MashroomLogger): Promise<SSRRenderResult | null> => {
    const {cacheEnable, cacheTTLSec} = context.portalPluginConfig.ssrConfig;
    const devMode = req.pluginContext.serverInfo.devMode;
    const cacheService: MashroomMemoryCacheService = req.pluginContext.services.memorycache?.service;
    const {ssrBootstrap: ssrBootstrapPath, ssrInitialHtmlUrl, cachingConfig} = portalApp;

    const cacheKeys = !devMode && cacheEnable && cacheService ? getCacheKeys(pluginName, portalAppSetup, cachingConfig, req) : null;

    if (cacheKeys) {
       const cachedHtml = (cacheKeys.shared && await cacheService.get(CACHE_REGION, cacheKeys.shared)) || await cacheService.get(CACHE_REGION, cacheKeys.user);
       if (cachedHtml) {
           logger.debug('SSR cache hit for Portal App', pluginName);
           return cachedHtml as SSRRenderResult;
       }
    }

    let htmlOrSSRRenderResult: string | MashroomPortalAppSSRResult | null = null;
    if (ssrBootstrapPath) {
        // Local App
        try {
            const ssrBootstrap: MashroomPortalAppPluginSSRBootstrapFunction = await moduleUtils.loadModule(ssrBootstrapPath);
            htmlOrSSRRenderResult = await ssrBootstrap(portalAppSetup, req);
        } catch (e) {
            logger.error(`Loading or executing local SSR bootstrap '${ssrBootstrapPath}' for app '${pluginName}' failed!`, e);
        }
    } else if (ssrInitialHtmlUrl) {
        // Remote App
        const headers: Record<string, string> = {
            'Content-Type': 'application/json'
        };

        const appEnhancementPluginWithAddSSRRouteRequestHeaders = getEnhancementPluginWithAddSSRRouteRequestHeaders(portalApp.name, pluginRegistry);
        if (appEnhancementPluginWithAddSSRRouteRequestHeaders) {
            const additionalHeaders = appEnhancementPluginWithAddSSRRouteRequestHeaders.plugin.addSSRRouteRequestHeaders!(portalApp, req);
            if (additionalHeaders) {
                logger.debug(`Additional headers to SSR request to ${ssrInitialHtmlUrl} for Portal App ${portalApp.name} added by config plugin ${appEnhancementPluginWithAddSSRRouteRequestHeaders.name}:`, additionalHeaders);
                Object.assign(headers, additionalHeaders);
            }
        }

        const abortController = new AbortController();
        const abortTimeout = setTimeout(() => abortController.abort(), renderTimeoutMs);
        try {
            const request: MashroomPortalAppSSRRemoteRequest = {
                originalRequest: {
                    path: req.path,
                    queryParameters: req.query,
                },
                portalAppSetup,
                // Also add the portalAppSetup on the top level because some SSR routes (e.g., OpenMicrofrontends expect it like this)
                ...portalAppSetup,
            };
            const result = await fetch(ssrInitialHtmlUrl, {
                method: 'POST',
                body: JSON.stringify(request),
                headers,
                signal: abortController.signal,
            });
            if (result.ok) {
                const contentType = result.headers.get('Content-Type');
                if (contentType && contentType.indexOf('/json') !== -1) {
                    htmlOrSSRRenderResult = await result.json();
                } else {
                    htmlOrSSRRenderResult = await result.text();
                }
            } else {
                logger.error(`Fetching HTML from remote SSR route '${ssrInitialHtmlUrl}' for app '${pluginName} failed! HTTP status: ${result.status}`);
            }
        } catch (e) {
            logger.error(`Fetching HTML from remote SSR route '${ssrInitialHtmlUrl}' for app '${pluginName}' failed!`, e);
        } finally {
            clearTimeout(abortTimeout);
        }
    }

    let html;
    let injectHeadScript: Array<string> = [];
    let embeddedApps: MashroomPortalAppSSRResultEmbeddedApps = [];
    let embeddedPortalPageApps: MashroomPortalPageApps ={};

    if (typeof htmlOrSSRRenderResult === 'string') {
        html = htmlOrSSRRenderResult;
    } else if (htmlOrSSRRenderResult && 'html' in htmlOrSSRRenderResult) {
        html = htmlOrSSRRenderResult.html;
        if (typeof htmlOrSSRRenderResult.injectHeadScript === 'string') {
            // Escape <, otherwise a "</script>" in the server-side state (e.g. in the username) would break out of the script element (XSS)
            injectHeadScript.push(htmlOrSSRRenderResult.injectHeadScript.replace(/</g, '\\u003c'));
        }
        embeddedApps = htmlOrSSRRenderResult.embeddedApps ?? [];
    }

    if (!html) {
        return null;
    }

    if (embeddedApps.length > 0) {
        const embeddedAppsRenderResult = await recursivelyRenderEmbeddedApps(html, embeddedApps, renderEmbeddedPortalAppsFn, req, logger);
        html = embeddedAppsRenderResult.html;
        injectHeadScript.push(...embeddedAppsRenderResult.injectHeadScript);
        embeddedPortalPageApps = embeddedAppsRenderResult.embeddedPortalPageApps;
    }

    const ssrRenderResult: SSRRenderResult = {
        html,
        injectHeadScript,
        embeddedPortalPageApps,
    };

    if (html && cacheKeys) {
        // Never share results with embedded Apps between users, because they contain the user data and depend on the permissions
        const cacheKey = cacheKeys.shared && embeddedApps.length === 0 ? cacheKeys.shared : cacheKeys.user;
        // We deliberately don't wait
        cacheService.set(CACHE_REGION, cacheKey, ssrRenderResult, cacheTTLSec);
    }

    return ssrRenderResult;
};

export const renderServerSide = async (pluginName: string, portalAppSetup: MashroomPortalAppSetup, renderEmbeddedPortalAppsFn: RenderEmbeddedPortalAppsFn,
                                       pluginRegistry: MashroomPortalPluginRegistry,
                                       req: Request, logger: MashroomLogger): Promise<SSRRenderResult | null> => {
    const ssrConfig = context.portalPluginConfig.ssrConfig;
    if (!ssrConfig.ssrEnable) {
        return null;
    }

    const portalService: MashroomPortalService = req.pluginContext.services.portal!.service;
    const portalApp = portalService.getPortalApps().find(({name}) => name === pluginName);
    if (!portalApp || (!portalApp.ssrBootstrap && !portalApp.ssrInitialHtmlUrl)) {
        return null;
    }

    let timeout: any;
    return Promise.race([
        renderServerSideWithCache(pluginName, portalApp, portalAppSetup, renderEmbeddedPortalAppsFn,
            ssrConfig.renderTimeoutMs, pluginRegistry, req, logger),
        new Promise<null>((resolve) => timeout = setTimeout(() => resolve(null), ssrConfig.renderTimeoutMs)),
    ]).then((result) => {
        clearTimeout(timeout);
        return result;
    });
};

export const renderInlineStyleForServerSideRenderedApps = async (serverSideRenderedApps: Array<string>, req: Request, logger: MashroomLogger): Promise<MashroomPortalIncludeStyleServerSideRenderedAppsResult> => {
    const ssrConfig = context.portalPluginConfig.ssrConfig;
    if (!ssrConfig.ssrEnable || serverSideRenderedApps.length === 0) {
        return {
            headerContent: '',
            includedAppStyles: [],
        };
    }

    const includedAppStyles: Array<string> = [];
    const portalService: MashroomPortalService = req.pluginContext.services.portal!.service;

    const styleResources: Array<Array<string>> = await Promise.all(serverSideRenderedApps.map(async (pluginName) => {
        try {
            const portalApp = portalService.getPortalApps().find(({name}) => name === pluginName);
            if (!portalApp) {
                return [];
            }
            const portalAppStyleResources: Array<string> = [];
            if (portalApp.sharedResources?.css) {
                portalApp.sharedResources.css.forEach((resource) => portalAppStyleResources.push(resource));
            }
            if (portalApp.resources?.css) {
                portalApp.resources.css.forEach((resource) => portalAppStyleResources.push(resource));
            }

            if (portalAppStyleResources.length === 0) {
                return [];
            }

            const portalAppStyleResourcePromises = portalAppStyleResources.map((resourcePath) => {
                const resourceUri = `${portalApp.resourcesRootUrl}/${resourcePath}`;
                return getResourceAsString(resourceUri, logger)
                    .catch((e) => {
                        logger.error(`Could not inline style '${resourceUri}'`, e);
                        return null;
                    });
            });

            let timeout: any;
            const styles = await Promise.race([
                Promise.all(portalAppStyleResourcePromises),
                new Promise<[]>((resolve) => timeout = setTimeout(() => resolve([]), ssrConfig.renderTimeoutMs)),
            ]).then((result) => {
                clearTimeout(timeout);
                return result;
            });

            const validStyles = styles.filter((s) => !!s) as Array<string>;
            if (styles.length === validStyles.length) {
                includedAppStyles.push(pluginName);
            }

            return validStyles;
        } catch (e) {
            logger.error(`Could not inline style for Portal App: '${pluginName}'`, e);
        }
        return [];
    }));

    const headerContent = styleResources.flat().map((style) => (`
        <style>${style}</style>
    `)).join('\n');

    return {
        headerContent,
        includedAppStyles,
    };
};

