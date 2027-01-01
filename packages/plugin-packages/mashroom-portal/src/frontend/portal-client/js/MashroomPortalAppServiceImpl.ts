
import {escapeHtml} from '@mashroom/mashroom-utils/lib/html-utils';
import {
    SERVER_SIDE_RENDERED_EMBEDDED_APP_INSTANCE_ID_PREFIX,
    WINDOW_VAR_PORTAL_API_PATH,
    WINDOW_VAR_PORTAL_APP_ERROR_TEMPLATE,
    WINDOW_VAR_PORTAL_APP_WRAPPER_TEMPLATE,
    WINDOW_VAR_PORTAL_CUSTOM_CLIENT_SERVICES,
    WINDOW_VAR_PORTAL_DEV_MODE,
    WINDOW_VAR_PORTAL_PAGE_ID,
    WINDOW_VAR_PORTAL_PRELOADED_APP_SETUP,
    WINDOW_VAR_PORTAL_SERVICES,
    SYSTEMJS_JS_FILE,
} from '../../../backend/constants';
import systemJSImportMapConnector from './systemJSImportMapConnector';
import {HEADER_DO_NOT_EXTEND_SESSION} from './headers';

import type {
    AppSearchFilter,
    ClientBootstrapReference,
    MashroomAvailablePortalApp,
    MashroomKnownPortalApp,
    MashroomPortalAppClientBootstrapAdapter,
    MashroomPortalAppConfigEditor,
    MashroomPortalAppLifecycleHooks,
    MashroomPortalAppLoadListener,
    MashroomPortalAppPluginBootstrapFunction,
    MashroomPortalAppService,
    MashroomPortalAppSetup,
    MashroomPortalClientServices,
    MashroomPortalLoadedPortalApp,
    MashroomPortalLoadedPortalAppStats,
    MashroomPortalMasterMessageBus,
    MashroomPortalMasterStateService,
    MashroomPortalMessageBus,
    MashroomPortalRemoteLogger,
    MashroomPortalStateService,
    MasterMashroomPortalRemoteLogger,
    ModalAppCloseCallback,
} from '../../../../type-definitions';

import type {MashroomPortalPluginType, MashroomRestService} from '../../../../type-definitions/internal';
import type ResourceManager from './ResourceManager';
import type ImportMapManager from './ImportMapManager';

export type LoadedPortalAppInternal = {
    readonly id: string;
    readonly pluginName: string;
    instanceId: string | undefined | null;
    title: string | undefined | null;
    appSetup: MashroomPortalAppSetup | undefined | null;
    loadedModules: Array<any>;
    globalBootstrap: boolean;
    loadedTs: number;
    portalAppAreaId: string;
    portalAppWrapperElement: HTMLElement;
    portalAppHostElement: HTMLElement;
    portalAppTitleElement: HTMLElement | undefined;
    lifecycleHooks: MashroomPortalAppLifecycleHooks | undefined;
    readonly modal: boolean;
    readonly editorConfig: MashroomPortalAppConfigEditor | null | undefined;
    error: boolean;
    errorPluginMissing: boolean;
}

type OpenModalApps = {
    readonly loadedApp: LoadedPortalAppInternal;
    readonly modalTitle: string;
    readonly onClose?: ModalAppCloseCallback | undefined | null;
}

const HOST_ELEMENT_MODAL_OVERLAY = 'mashroom-portal-modal-overlay-app';
const MODAL_OVERLAY_ID = 'mashroom-portal-modal-overlay';
const MODAL_OVERLAY_CLOSE_BUTTON_ID = 'mashroom-portal-modal-overlay-close';
const MODAL_OVERLAY_TITLE_ID = 'mashroom-portal-modal-overlay-title';
const APP_INFO_CLASS_NAME = 'mashroom-portal-app-info';

const DEV_MODE_APP_UPDATE_CHECK_INTERVAL = 3000;

export const loadedPortalAppsInternal: Array<LoadedPortalAppInternal> = [];
let _openModalApps: Array<OpenModalApps> = [];
let _modalInitialized = false;
let _systemJsLoader: Promise<void> | undefined;

export default class MashroomPortalAppServiceImpl implements MashroomPortalAppService {

    private _apiPath: string;
    private _restService: MashroomRestService;
    private _loadListeners: Array<MashroomPortalAppLoadListener>;
    private _aboutToUnloadListeners: Array<MashroomPortalAppLoadListener>;
    private _bootstrapAdapters: Array<MashroomPortalAppClientBootstrapAdapter>;
    private _watch: boolean;
    private _watchedApps: Array<LoadedPortalAppInternal>;
    private _watchTimer: any | undefined | null;
    private _lastUpdatedCheckTs: number;
    private _appsUpdateEventSource: EventSource | undefined;

    constructor(restService: MashroomRestService, private _resourceManager: ResourceManager, private _importMapManager: ImportMapManager) {
        this._apiPath = (global as any)[WINDOW_VAR_PORTAL_API_PATH];
        console.debug('Using portal api path:', this._apiPath);
        this._restService = restService.withBasePath(this._apiPath);
        this._loadListeners = [];
        this._aboutToUnloadListeners = [];
        this._bootstrapAdapters = [];
        this._watch = !!(global as any)[WINDOW_VAR_PORTAL_DEV_MODE];
        this._watchedApps = [];
        this._watchTimer = null;
        this._lastUpdatedCheckTs = Date.now();
    }

    getAvailableApps(): Promise<Array<MashroomAvailablePortalApp>> {
        const path = `/portal-apps`;
        return this._restService.get(path);
    }

    searchApps(filter?: AppSearchFilter): Promise<Array<MashroomKnownPortalApp>> {
        let path = `/portal-apps`;
        const queryParams: Array<string> = [];
        if (filter?.q) {
            queryParams.push(`q=${filter.q}`);
        }
        if (filter?.includeNotPermitted) {
            queryParams.push('includeNotPermitted=1');
        }
        if (queryParams.length) {
            path += `?${queryParams.join('&')}`;
        }
        return this._restService.get(path);
    }

    async loadApp(hostElementId: string, pluginName: string, instanceId: string | undefined | null, position?: number | undefined | null,
                  overrideAppConfig?: any | undefined | null): Promise<MashroomPortalLoadedPortalApp> {
        if (instanceId && this._findLoadedPortalApps(pluginName, instanceId).length > 0) {
            throw new Error(`App ${pluginName}' with instance id ${instanceId} is already loaded!`);
        }

        console.info(`Loading App '${pluginName}' with instance id: ${instanceId || '<undefined>'}`);

        const loadedApp = await this._internalLoadApp(hostElementId, pluginName, instanceId, false, position, overrideAppConfig);

        loadedApp.lifecycleHooks = await this._startApp(loadedApp);

        if (this._watch) {
            this._devModeStartCheckForAppUpdates(loadedApp);
        }
        return this._toLoadedApp(loadedApp);
    }

    async loadAppModal(pluginName: string, title?: string | undefined | null, overrideAppConfig?: any | undefined | null,
                       onClose?: ModalAppCloseCallback | undefined | null): Promise<MashroomPortalLoadedPortalApp> {
        console.info(`Loading App '${pluginName}' modal`);
        const loadedApp = await this._internalLoadApp(HOST_ELEMENT_MODAL_OVERLAY, pluginName, null, true, null, overrideAppConfig);
        loadedApp.lifecycleHooks = await this._startApp(loadedApp);
        if (this._watch) {
            this._devModeStartCheckForAppUpdates(loadedApp);
        }
        const internalOnClose = () => {
            if (this._watch) {
                this._devModeStopCheckForAppUpdates(loadedApp);
            }
            onClose?.();
        };
        this._showModalOverlay(loadedApp, title, internalOnClose);
        return this._toLoadedApp(loadedApp);
    }

    async reloadApp(id: string, overrideAppConfig?: any | undefined | null): Promise<MashroomPortalLoadedPortalApp> {
        const loadedAppInternal = this._findLoadedApp(id);
        if (!loadedAppInternal) {
            throw new Error(`Cannot reload App because id not found: ${id}`);
        }

        console.info(`Reloading App '${loadedAppInternal.pluginName}' with id: ${id}`);
        this._fireAboutToUnloadEvent(loadedAppInternal);

        try {
            await this._executeWillBeRemovedCallback(loadedAppInternal);
            this._resourceManager.unloadAppResources(loadedAppInternal);

            const {
                portalAppWrapperElement,
                portalAppHostElement,
                portalAppTitleElement
            } = this._createAppWrapper(loadedAppInternal.id, loadedAppInternal.pluginName, loadedAppInternal.title);
            const parent = loadedAppInternal.portalAppWrapperElement.parentElement;
            if (parent) {
                parent.replaceChild(portalAppWrapperElement, loadedAppInternal.portalAppWrapperElement);
            }
            loadedAppInternal.portalAppWrapperElement = portalAppWrapperElement;
            loadedAppInternal.portalAppHostElement = portalAppHostElement;
            loadedAppInternal.portalAppTitleElement = portalAppTitleElement;
            loadedAppInternal.loadedTs = Date.now();

            const pageId = this._getPageId();
            let appSetup = await this._internalLoadAppSetup(pageId, loadedAppInternal.pluginName, loadedAppInternal.instanceId);
            // Keep existing appConfig for dynamically loaded Apps (e.g., during hot reload)
            const existingAppConfig = !loadedAppInternal.instanceId && loadedAppInternal.appSetup?.appConfig || {};
            appSetup = {
                ...appSetup,
                appConfig: {...appSetup.appConfig, ...existingAppConfig, ...overrideAppConfig || {}}
            };
            loadedAppInternal.appSetup = appSetup;
            loadedAppInternal.instanceId = appSetup.instanceId;
            loadedAppInternal.title = appSetup.title;

            this._fireLoadEvent(loadedAppInternal);
            await this._loadResources(loadedAppInternal);
            console.info(`Reloading App '${loadedAppInternal.pluginName}' with setup:`, appSetup);
            loadedAppInternal.lifecycleHooks = await this._startApp(loadedAppInternal);
            return this._toLoadedApp(loadedAppInternal);
        } catch (error) {
            this._showLoadingError(loadedAppInternal);
            console.error(`Reloading App '${loadedAppInternal.pluginName}' failed!`, error);
            loadedAppInternal.error = true;
            this._fireLoadEvent(loadedAppInternal);
            return this._toLoadedApp(loadedAppInternal);
        }
    }

    async unloadApp(id: string): Promise<void> {
        const loadedAppInternal = this._findLoadedApp(id);
        if (!loadedAppInternal) {
            console.error(`Cannot unload App because id not found: ${id}`);
            return;
        }

        console.info(`Unloading App '${loadedAppInternal.pluginName}' with id: ${id}`);
        this._fireAboutToUnloadEvent(loadedAppInternal);

        try {
            await this._executeWillBeRemovedCallback(loadedAppInternal);
            const parent = loadedAppInternal.portalAppWrapperElement.parentElement;
            if (parent) {
                parent.removeChild(loadedAppInternal.portalAppWrapperElement);
            }

            await this._unsubscribeFromMessageBus(loadedAppInternal);
            this._devModeStopCheckForAppUpdates(loadedAppInternal);
            this._resourceManager.unloadAppResources(loadedAppInternal);

            const idx = loadedPortalAppsInternal.indexOf(loadedAppInternal);
            loadedPortalAppsInternal.splice(idx, 1);

            if (loadedAppInternal.modal) {
                _openModalApps = _openModalApps.filter((ma) => ma.loadedApp.id !== loadedAppInternal.id);
                this._updateModalState();
            }
        } catch (error) {
            console.error(`Unloading App '${loadedAppInternal.pluginName}' failed!`, error);
        }
    }

    moveApp(id: string, newAppAreaId: string, newPosition?: number) {
        const loadedAppInternal = this._findLoadedApp(id);
        if (!loadedAppInternal) {
            console.error(`Cannot move App because id not found: ${id}`);
            return;
        }

        this._fireAboutToUnloadEvent(loadedAppInternal);
        this._insertPortalAppIntoDOM(loadedAppInternal.portalAppWrapperElement, newAppAreaId, newPosition);
        this._fireLoadEvent(loadedAppInternal);
    }

    async loadAppClientBootstrap(hostElementId: string, pluginName: string): Promise<ClientBootstrapReference> {
        const loadedApp = await this._internalLoadApp(hostElementId, pluginName, undefined, false);
        if (this._watch) {
            this._devModeStartCheckForAppUpdates(loadedApp);
        }

        if (!loadedApp.appSetup || loadedApp.appSetup.pluginMissing) {
            throw new Error(`Plugin not found: ${pluginName}`);
        }

        let clientBootstrap = this._determineClientBootstrap(loadedApp);
        const boostrapAdapter = this._bootstrapAdapters.find((adapter) => adapter.shouldAdapt(loadedApp.appSetup!));
        if (boostrapAdapter) {
            clientBootstrap = boostrapAdapter.adapt(clientBootstrap);
        }

        return {
            pluginName,
            instanceId: loadedApp.id,
            clientBootstrap,
        };
    }

    showAppInfos(customize?: (portalApp: MashroomPortalLoadedPortalApp, overlay: HTMLDivElement) => void) {
        const showInfo = (portalApp: MashroomPortalLoadedPortalApp) => {
            const stats = this.getAppStats(portalApp.pluginName);
            let statsString = '';
            if (stats) {
                statsString = `(${stats.resources} ${stats.resources > 1 ? 'files' : 'file'}${stats.totalSizeHumanReadable ? `, ${stats.totalSizeHumanReadable}` : ''})`;
            }

            portalApp.portalAppWrapperElement.style.position = 'relative';
            const appInfoElem = document.createElement('div');
            appInfoElem.className = APP_INFO_CLASS_NAME;
            appInfoElem.style.position = 'absolute';
            appInfoElem.innerHTML = `
                <div class="portal-app-name">${escapeHtml(portalApp.pluginName)}</div>
                <div class="portal-app-version">v${escapeHtml(portalApp.version || '?.?.?')} ${statsString}</div>
            `;

            if (customize) {
                customize(portalApp, appInfoElem);
            }

            portalApp.portalAppWrapperElement.appendChild(appInfoElem);
        };

        this.loadedPortalApps.forEach((portalApp) => showInfo(portalApp));

        this._fixAppInfoOverlaps();
    }

    hideAppInfos() {
        const overlays = document.querySelectorAll(`.${APP_INFO_CLASS_NAME}`);
        for (let i = 0; i < overlays.length; ++i) {
            const overlay = overlays[i];
            overlay.parentElement?.removeChild(overlay);
        }
    }

    registerAppLoadedListener(listener: MashroomPortalAppLoadListener) {
        this._loadListeners.push(listener);
    }

    unregisterAppLoadedListener(listener: MashroomPortalAppLoadListener) {
        this._loadListeners = this._loadListeners.filter((l) => l !== listener);
    }

    registerAppAboutToUnloadListener(listener: MashroomPortalAppLoadListener) {
        this._aboutToUnloadListeners.push(listener);
    }

    unregisterAppAboutToUnloadListener(listener: MashroomPortalAppLoadListener) {
        this._aboutToUnloadListeners = this._aboutToUnloadListeners.filter((l) => l !== listener);
    }

    registerClientBootstrapAdapter(adapter: MashroomPortalAppClientBootstrapAdapter) {
        this.unregisterClientBootstrapAdapter(adapter);
        this._bootstrapAdapters.push(adapter);
    }

    unregisterClientBootstrapAdapter(adapter: MashroomPortalAppClientBootstrapAdapter) {
        this._bootstrapAdapters = this._bootstrapAdapters.filter((a) => a.name !== adapter.name);
    }

    loadAppSetup(pluginName: string, instanceId: string | undefined | null): Promise<MashroomPortalAppSetup> {
        const pageId = this._getPageId();
        return this._internalLoadAppSetup(pageId, pluginName, instanceId);
    }

    getAppStats(pluginName: string): MashroomPortalLoadedPortalAppStats | null {
        if (!global.performance) {
            return null;
        }
        const timings: Array<PerformanceResourceTiming> = [];
        global.performance.getEntriesByType('resource')
            .forEach((r) => {
                if (decodeURI(r.name).indexOf(`/apps/${pluginName}/`) !== -1 && !timings.find((r2) => r.name.split('?')[0] === r2.name.split('?')[0])) {
                    timings.push(r as PerformanceResourceTiming);
                }
            });

        if (timings.length === 0) {
            return null;
        }

        let totalSize;
        let totalSizeHumanReadable;
        // Safari doesn't provide encodedBodySize
        if (timings[0].decodedBodySize) {
            totalSize = timings.reduce((sum, r) => sum + r.decodedBodySize, 0);
            let totalSizeUnit = 'B';
            let size = totalSize;
            if (size > 1024) {
                size = Math.round(size / 1024);
                totalSizeUnit = 'kB';
            }
            if (size > 1024) {
                size = Math.round(size / 10.24) / 100;
                totalSizeUnit = 'MB';
            }
            totalSizeHumanReadable = `${size} ${totalSizeUnit}`;
        }

        return {
            resources: timings.length,
            totalSize,
            totalSizeHumanReadable,
        };
    }

    async checkLoadedPortalAppsUpdated(): Promise<Array<string>> {
        /* if we are not in dev mode _lastUpdatedCheckTs is the page load time */
        try {
            const updatedApps = await this._getUpdatedAppsSince(this._lastUpdatedCheckTs);
            const updatedAppsWithNewVersion: Array<string> = [];
            updatedApps.forEach((ua) => {
                const isNewVersion = loadedPortalAppsInternal.find(({pluginName, appSetup}) => ua.name === pluginName && ua.version !== appSetup?.version);
                if (isNewVersion && updatedAppsWithNewVersion.indexOf(ua.name) === -1) {
                    updatedAppsWithNewVersion.push(ua.name);
                }
            });
            return updatedAppsWithNewVersion;
        } catch (e) {
            console.warn('Check for updated Apps failed!', e);
            return [];
        }
    }

    async prefetchResources(pluginName: string): Promise<void> {
        const pageId = this._getPageId();
        const appSetup = await this._internalLoadAppSetup(pageId, pluginName, null);
        // We just add a prefetch link for all resources (see https://developer.mozilla.org/en-US/docs/Web/HTTP/Link_prefetching_FAQ)
        if (appSetup.sharedResources?.js) {
            appSetup.sharedResources.js.forEach((jsResource) => this._getSharedJSResourceUrl(jsResource, appSetup));
        }
        if (appSetup.resources.js) {
            appSetup.resources.js.forEach((jsResource_2) => this._addPrefetchLink(this._getJSResourceUrl(jsResource_2, appSetup)));
        }
        if (appSetup.sharedResources?.css) {
            appSetup.sharedResources.css.forEach((jsResource_4) => this._addPrefetchLink(this._getSharedCSSResourceUrl(jsResource_4, appSetup)));
        }
        if (appSetup.resources.css) {
            appSetup.resources.css.forEach((jsResource_5) => this._addPrefetchLink(this._getCSSResourceUrl(jsResource_5, appSetup)));
        }
    }

    get loadedPortalApps(): Array<MashroomPortalLoadedPortalApp> {
        return loadedPortalAppsInternal.map((loadedAppInternal) => this._toLoadedApp(loadedAppInternal));
    }

    private async _internalLoadApp(portalAppAreaId: string, pluginName: string, instanceId: string | undefined | null, modal: boolean,
                                   position?: number | undefined | null, overrideAppConfig?: any | undefined | null): Promise<LoadedPortalAppInternal> {

        const pageId = this._getPageId();
        let loadedAppInternal: LoadedPortalAppInternal | undefined;

        try {
            let appSetup = await this._internalLoadAppSetup(pageId, pluginName, instanceId);

            if (overrideAppConfig) {
                const existingAppConfig = appSetup?.appConfig || {};
                appSetup = {
                    ...(appSetup),
                    appConfig: {...appSetup.appConfig, ...existingAppConfig, ...overrideAppConfig}
                };
            }

            loadedAppInternal = this._createNewAppInstance(appSetup, pluginName, instanceId, portalAppAreaId, position, modal);

            this._fireLoadEvent(loadedAppInternal);

            await this._loadResources(loadedAppInternal);

            return loadedAppInternal;
        } catch (error) {
            if (!loadedAppInternal) {
                loadedAppInternal = this._createNewAppInstance(undefined, pluginName, instanceId, portalAppAreaId, position, modal);
            }
            this._showLoadingError(loadedAppInternal);
            console.error(`Loading App '${loadedAppInternal.pluginName}' failed!`, error);
            loadedAppInternal.error = true;
            this._fireLoadEvent(loadedAppInternal);
            return loadedAppInternal;
        }
    }

    private async _internalLoadAppSetup(pageId: string, pluginName: string, instanceId: string | undefined | null): Promise<MashroomPortalAppSetup> {
        if (instanceId) {
            const preloadedAppSetup = (global as any)[WINDOW_VAR_PORTAL_PRELOADED_APP_SETUP] || {};
            if (instanceId in preloadedAppSetup) {
                console.info('Using preloaded App setup for app: ', pluginName);
                const appSetup = preloadedAppSetup[instanceId];
                // Use only once at the start and not on reload
                delete preloadedAppSetup[instanceId];
                return appSetup;
            }
        }

        const path = `/pages/${pageId}/portal-app-instances/${pluginName}${instanceId ? `/${instanceId}` : ''}`;
        return this._restService.get(path);
    }

    private async _loadResources(loadedPortalApp: LoadedPortalAppInternal): Promise<void> {
        const appSetup = loadedPortalApp.appSetup;
        if (!appSetup) {
            throw new Error('appSetup not loaded');
        }
        if (appSetup.pluginMissing) {
            return;
        }
        if (!appSetup.resources.js?.length) {
            throw new Error(`No JS resources found to load for App ${appSetup.pluginName}`);
        }

        loadedPortalApp.loadedModules = [];

        // JavaScript
        // Load the scripts/modules sequentially, first the shared ones
        let loadJsPromise: Promise<void> = Promise.resolve();
        if (appSetup.sharedResources?.js) {
            loadJsPromise = appSetup.sharedResources.js.reduce(
                (promise, jsResource) => promise.then(() =>
                    this._resourceManager.loadJs(this._getSharedJSResourceUrl(jsResource, appSetup), loadedPortalApp)),
                loadJsPromise);
        }
        if (!appSetup.resources.moduleSystem || appSetup.resources.moduleSystem === 'none') {
            loadJsPromise = appSetup.resources.js.reduce(
                (promise, jsResource) => promise.then(() => this._resourceManager.loadJs(this._getJSResourceUrl(jsResource, appSetup),
                    loadedPortalApp)),
                loadJsPromise);
        } else if (appSetup.resources.moduleSystem === 'ESM') {
            loadJsPromise = appSetup.resources.js.reduce(
                (promise, jsResource) => promise.then(async () => {
                    const module = await import(/* webpackIgnore: true */ this._getJSResourceUrl(jsResource, appSetup));
                    loadedPortalApp.loadedModules?.push(module);
                }),
                loadJsPromise);
        } else if (appSetup.resources.moduleSystem === 'SystemJS') {
            await this._ensureSystemJS();
            this._importMapManager.addImportMap(appSetup, systemJSImportMapConnector);
            loadJsPromise = appSetup.resources.js.reduce(
                (promise, jsResource) => promise.then(async () => {
                    const module = await System.import(this._getJSResourceUrl(jsResource, appSetup));
                    loadedPortalApp.loadedModules?.push(module);
                }),
                loadJsPromise);
        }

        // CSS
        // We don't have to wait for CSS resources before we can start the app
        if (appSetup.sharedResources?.css) {
            appSetup.sharedResources.css.forEach((cssResource) =>
                this._resourceManager.loadStyle(this._getSharedCSSResourceUrl(cssResource, appSetup), loadedPortalApp));
        }
        if (appSetup.resources.css) {
            appSetup.resources.css.forEach((cssResource) =>
                this._resourceManager.loadStyle(this._getCSSResourceUrl(cssResource, appSetup), loadedPortalApp));
        }

        return loadJsPromise;
    }

    private async _ensureSystemJS() {
        if (typeof System !== 'undefined') {
            return;
        }

        if (_systemJsLoader) {
            return _systemJsLoader;
        }

        console.info('Loading SystemJS');
        const systemJsUrl = this._apiPath.replace('/api', `/${SYSTEMJS_JS_FILE}`);
        _systemJsLoader = this._resourceManager.loadJs(systemJsUrl);
        return _systemJsLoader;
    };

    private async _startApp(loadedApp: LoadedPortalAppInternal): Promise<MashroomPortalAppLifecycleHooks | undefined> {
        const {id, portalAppHostElement, pluginName, appSetup} = loadedApp;

        console.info(`Starting portal App '${pluginName}' with setup:`, appSetup);

        const handleError = (error: Error) => {
            console.error(`Error in bootstrap of App '${pluginName}'`, error);
            this._showLoadingError(loadedApp);
        };

        if (!appSetup || appSetup.pluginMissing) {
            const error = new Error(`Plugin does not exist: ${pluginName}`);
            handleError(error);
            throw error;
        }

        let bootstrapRetVal;
        try {
            const clientServices = this._getClientServicesForApp(id, appSetup, pluginName);
            let clientBootstrap = this._determineClientBootstrap(loadedApp);
            const bootstrapAdapter = this._bootstrapAdapters.find((adapter) => adapter.shouldAdapt(appSetup));
            if (bootstrapAdapter) {
                clientBootstrap = bootstrapAdapter.adapt(clientBootstrap);
            }

            bootstrapRetVal = clientBootstrap(portalAppHostElement, appSetup, clientServices);
        } catch (error: any) {
            handleError(error);
            throw error;
        }

        if (bootstrapRetVal) {
            if ('then' in bootstrapRetVal && typeof (bootstrapRetVal.then) === 'function') {
                const promise = bootstrapRetVal as Promise<void | MashroomPortalAppLifecycleHooks>;
                try {
                    const lifecycleMethods = await promise;
                    console.info(`App successfully loaded: ${pluginName}`);
                    return lifecycleMethods ?? undefined;
                } catch (error: any) {
                    handleError(error);
                    throw error;
                }
            } else {
                console.info(`App successfully loaded: ${pluginName}`);
                return bootstrapRetVal as MashroomPortalAppLifecycleHooks;
            }
        } else {
            console.info(`App successfully loaded: ${pluginName}`);
        }
    }

    private _determineClientBootstrap(loadedPortalApp: LoadedPortalAppInternal): MashroomPortalAppPluginBootstrapFunction {
        const appSetup = loadedPortalApp.appSetup!;
        let bootstrap: MashroomPortalAppPluginBootstrapFunction | undefined;

        if (loadedPortalApp.loadedModules.length) {
            bootstrap = loadedPortalApp.loadedModules.find((m) => appSetup.clientBootstrapName in m)?.[appSetup.clientBootstrapName]
                || loadedPortalApp.loadedModules.find((m) => 'default' in m && appSetup.clientBootstrapName in m.default)?.default?.[appSetup.clientBootstrapName];
        }

        if (!bootstrap) {
            // Check if the launch function name in appSetup would cause a conflict
            const conflictingApp = loadedPortalAppsInternal.find((la) => la.globalBootstrap
                && la.appSetup?.clientBootstrapName === appSetup.clientBootstrapName
                && la.pluginName !== loadedPortalApp.pluginName);
            if (conflictingApp) {
                throw new Error(`The global bootstrap function name '${appSetup.clientBootstrapName}' conflicts with an already loaded App: ${conflictingApp.pluginName}`);
            }
            bootstrap = (global as any)[appSetup.clientBootstrapName];
        }

        if (!bootstrap) {
            throw new Error(`App bootstrap function not found: ${appSetup.clientBootstrapName}`);
        }

        return bootstrap;
    }

    private _showModalOverlay(loadedApp: LoadedPortalAppInternal, title?: string | undefined | null, onClose?: ModalAppCloseCallback | undefined | null) {
        const modalOverlayElem = document.getElementById(MODAL_OVERLAY_ID);
        if (!modalOverlayElem) {
            console.error('Cannot show modal overlay because element not found: ', MODAL_OVERLAY_ID);
            return;
        }

        const modalTitle = title || loadedApp.title || loadedApp.pluginName;

        // Hide App header
        loadedApp.portalAppWrapperElement.classList.add('hide-header');

        _openModalApps.push({
            loadedApp,
            modalTitle,
            onClose,
        });

        this._updateModalState();
    }

    private _updateModalState() {
        const modalOverlayElem = document.getElementById(MODAL_OVERLAY_ID);
        if (!modalOverlayElem) {
            console.error('Cannot show modal overlay because element not found: ', MODAL_OVERLAY_ID);
            return;
        }

        if (_openModalApps.length === 0) {
            modalOverlayElem.classList.remove('show');
            return;
        }
        modalOverlayElem.classList.add('show');

        const modalOverlayTitleElem = document.getElementById(MODAL_OVERLAY_TITLE_ID);
        const modalOverlayCloseButtonElem = document.getElementById(MODAL_OVERLAY_CLOSE_BUTTON_ID);
        const currentApp = _openModalApps[_openModalApps.length - 1];

        // Fix modal title
        if (modalOverlayTitleElem) {
            const numberOpenModals = _openModalApps.length;
            let fullTitleHtml = `<span>${escapeHtml(String(currentApp.modalTitle))}</span>`;
            if (numberOpenModals > 1) {
                fullTitleHtml = `<span class="mashroom-portal-modal-overlay-number"><span>(</span>${numberOpenModals}<span>) </span></span>${fullTitleHtml}`;
            }
            modalOverlayTitleElem.innerHTML = fullTitleHtml;
        }

        // Only make currentApp visible
        _openModalApps.forEach((ma) => {
            ma.loadedApp.portalAppWrapperElement.style.display = ma === currentApp ? 'block' : 'none';
        });

        if (!_modalInitialized) {
            _modalInitialized = true;
            const closeEventListener = async () => {
                const currentApp = _openModalApps.pop();
                if (currentApp) {
                    // This will automatically call _updateModalState();
                    await this.unloadApp(currentApp.loadedApp.id);
                    currentApp.onClose?.();
                }
            };
            const keyEventListener = (event: KeyboardEvent) => {
                if (_openModalApps.length > 0 && event.key === 'Escape') {
                    closeEventListener();
                }
            };
            if (modalOverlayCloseButtonElem) {
                modalOverlayCloseButtonElem.addEventListener('click', closeEventListener);
            }
            document.addEventListener('keyup', keyEventListener);
        }
    }

    private _appendAppWrapper(id: string, pluginName: string, title: string | undefined | null, portalAppAreaId: string, position?: number | undefined | null) {
        console.debug(`Adding wrapper for app: ${pluginName}, host element: ${portalAppAreaId}, position: ${String(position)}`);

        const {portalAppWrapperElement, portalAppHostElement, portalAppTitleElement} = this._createAppWrapper(id, pluginName, title);

        this._insertPortalAppIntoDOM(portalAppWrapperElement, portalAppAreaId, position);

        return {portalAppWrapperElement, portalAppHostElement, portalAppTitleElement};
    }

    private _insertPortalAppIntoDOM(portalAppWrapperElement: HTMLElement, portalAppAreaId: string, position?: number | undefined | null) {
        let inserted = false;

        let parentElem = document.getElementById(portalAppAreaId);
        if (!parentElem) {
            console.error(`App Area ID not found: ${portalAppAreaId} - attaching App to body!`);
            parentElem = document.body;
        }

        if (parentElem) {
            if (typeof (position) === 'number') {
                position = Math.max(0, position);
                if (position < parentElem.children.length) {
                    parentElem.insertBefore(portalAppWrapperElement, parentElem.children[position]);
                    inserted = true;
                }
            }

            if (!inserted) {
                parentElem.appendChild(portalAppWrapperElement);
            }
        }
    }

    private _getClientServicesForApp(appId: string, appSetup: MashroomPortalAppSetup, pluginName: string): MashroomPortalClientServices {
        const clientServices: MashroomPortalClientServices = (global as any)[WINDOW_VAR_PORTAL_SERVICES];
        const customServiceMapping: Record<string, string> = (global as any)[WINDOW_VAR_PORTAL_CUSTOM_CLIENT_SERVICES] || {};

        const customServices: Record<string, any> = {};
        for (const customServiceKey in customServiceMapping) {
            if (customServiceKey in customServiceMapping) {
                customServices[customServiceKey] = (global as any)[customServiceMapping[customServiceKey]];
            }
        }

        const clonedClientServices: MashroomPortalClientServices = {
            ...clientServices,
            messageBus: this._getMessageBusForApp(clientServices, appId),
            stateService: this._getStateServiceForApp(clientServices, pluginName, appSetup),
            remoteLogger: this._getRemoteLoggerForApp(clientServices, pluginName),
            ...customServices,
        };

        return Object.freeze(clonedClientServices);
    }

    private _createNewAppInstance(appSetup: MashroomPortalAppSetup | undefined, pluginName: string, instanceId: string | undefined | null,
                                  portalAppAreaId: string, position: number | undefined | null, modal: boolean): LoadedPortalAppInternal {
        const {appId, title, editorConfig, pluginMissing} = appSetup || {appId: crypto.randomUUID()};
        const {portalAppWrapperElement, portalAppHostElement, portalAppTitleElement} =
            this._appendAppWrapper(appId, pluginName, title, portalAppAreaId, position);
        const loadedAppInternal: LoadedPortalAppInternal = {
            id: appId,
            pluginName,
            instanceId: instanceId?.indexOf(SERVER_SIDE_RENDERED_EMBEDDED_APP_INSTANCE_ID_PREFIX) === -1 ? instanceId : undefined,
            title,
            loadedModules: [],
            globalBootstrap: true,
            loadedTs: Date.now(),
            appSetup,
            portalAppAreaId,
            portalAppWrapperElement,
            portalAppHostElement,
            portalAppTitleElement,
            lifecycleHooks: undefined,
            modal,
            editorConfig,
            error: !!pluginMissing,
            errorPluginMissing: !!pluginMissing,
        };
        loadedPortalAppsInternal.push(loadedAppInternal);
        return loadedAppInternal;
    }

    private _createAppWrapper(id: string, pluginName: string, title: string | undefined | null) {
        // Check if there is a server side rendered wrapper
        let portalAppWrapperElement = document.querySelector(`[data-mr-app-id="${id}"]`) as HTMLElement | undefined;
        if (!portalAppWrapperElement) {
            const appWrapperTemplate = (global as any)[WINDOW_VAR_PORTAL_APP_WRAPPER_TEMPLATE];
            const appWrapperHtml = this._processTemplate(appWrapperTemplate, id, pluginName, title);
            const el = document.createElement('div');
            el.innerHTML = appWrapperHtml;
            portalAppWrapperElement = el.firstElementChild as HTMLElement | undefined;
            if (!portalAppWrapperElement) {
                console.error('The App template seems to be empty, using an empty div container');
                portalAppWrapperElement = document.createElement('div');
            }
        }
        let portalAppHostElement = portalAppWrapperElement.querySelector('[data-mr-app-content="app"]') as HTMLElement | undefined;
        const portalAppTitleElement = portalAppWrapperElement.querySelector('[data-mr-app-content="title"]') as HTMLElement | undefined;

        if (!portalAppHostElement) {
            console.error('No element annotated with data-replace-content="app" found in the App template. Adding a extra element node.');
            portalAppHostElement = document.createElement('div');
            portalAppWrapperElement.appendChild(portalAppHostElement);
        }

        return {portalAppWrapperElement, portalAppHostElement, portalAppTitleElement};
    }

    private _showLoadingError(portalApp: LoadedPortalAppInternal) {
        const appErrorTemplate = (global as any)[WINDOW_VAR_PORTAL_APP_ERROR_TEMPLATE];
        portalApp.portalAppHostElement.innerHTML = this._processTemplate(appErrorTemplate, portalApp.id, portalApp.pluginName, portalApp.title);
    }

    private _processTemplate(template: string, id: string, pluginName: string, title: string | undefined | null) {
        const safePluginName = pluginName.toLowerCase().replace(/ /g, '-');
        return template
            // Use replacer functions because in a string patterns like $' would be evaluated
            .replace('__APP_ID__', () => escapeHtml(id))
            .replace('__PLUGIN_NAME__', () => escapeHtml(pluginName))
            .replace('__SAFE_PLUGIN_NAME__', () => escapeHtml(safePluginName))
            .replace('__TITLE__', () => escapeHtml(String(title || pluginName)));
    }

    private _findLoadedPortalApps(pluginName: string, instanceId: string | undefined | null) {
        const loadedApps: Array<LoadedPortalAppInternal> = [];

        loadedPortalAppsInternal.forEach((loadedApp) => {
            if (loadedApp.pluginName === pluginName) {
                if (!instanceId || loadedApp.instanceId === instanceId) {
                    loadedApps.push(loadedApp);
                }
            }
        });

        return loadedApps;
    }

    private _findLoadedApp(id: string) {
        return loadedPortalAppsInternal.find((app) => app.id === id);
    }

    private _getMessageBusForApp(clientServices: MashroomPortalClientServices, appId: string): MashroomPortalMessageBus {
        const mmb = clientServices.messageBus as MashroomPortalMasterMessageBus;
        return mmb.getAppInstance(appId);
    }

    private _getStateServiceForApp(clientServices: MashroomPortalClientServices, pluginName: string, appSetup: MashroomPortalAppSetup): MashroomPortalStateService {
        const appStatePrefix = `${appSetup.instanceId || `${this._getPageId()}_${encodeURIComponent(pluginName)}`}__`;
        const mss = clientServices.stateService as MashroomPortalMasterStateService;
        return mss.withKeyPrefix(appStatePrefix);
    }

    private _getRemoteLoggerForApp(clientServices: MashroomPortalClientServices, pluginName: string): MashroomPortalRemoteLogger {
        const mrl = clientServices.remoteLogger as MasterMashroomPortalRemoteLogger;
        return mrl.getAppInstance(pluginName);
    }

    private async _unsubscribeFromMessageBus(loadedAppInternal: LoadedPortalAppInternal) {
        const clientServices: MashroomPortalClientServices = (global as any)[WINDOW_VAR_PORTAL_SERVICES];
        const mmb = clientServices.messageBus as MashroomPortalMasterMessageBus;
        await mmb.unsubscribeEverythingFromApp(loadedAppInternal.id);
    }

    private _getPageId() {
        const pageId = (global as any)[WINDOW_VAR_PORTAL_PAGE_ID];
        if (!pageId) {
            throw new Error('Unable to determine the current pageId!');
        }
        return pageId;
    }

    private _toLoadedApp(loadedAppInternal: LoadedPortalAppInternal): MashroomPortalLoadedPortalApp {
        return {
            id: loadedAppInternal.id,
            pluginName: loadedAppInternal.pluginName,
            errorPluginMissing: loadedAppInternal.errorPluginMissing,
            title: loadedAppInternal.title,
            version: loadedAppInternal.appSetup?.version,
            instanceId: loadedAppInternal.instanceId,
            portalAppAreaId: loadedAppInternal.portalAppAreaId,
            portalAppWrapperElement: loadedAppInternal.portalAppWrapperElement,
            portalAppHostElement: loadedAppInternal.portalAppHostElement,
            portalAppTitleElement: loadedAppInternal.portalAppTitleElement,
            appConfig: loadedAppInternal.appSetup?.appConfig,
            updateAppConfig: loadedAppInternal.lifecycleHooks?.updateAppConfig,
            editorConfig: loadedAppInternal.editorConfig,
            error: loadedAppInternal.error,
        };
    }

    private _updateApp(app: MashroomAvailablePortalApp): Promise<any> {
        const promises: Array<Promise<any>> = [];
        console.info('Reloading all instances of app:', app.name);
        this.loadedPortalApps
            .filter((loadedApp) => loadedApp.pluginName === app.name)
            .forEach((loadedApp) => {
                promises.push(this.reloadApp(loadedApp.id));
            });

        return Promise.all(promises);
    }

    private async _executeWillBeRemovedCallback(loadedAppInternal: LoadedPortalAppInternal): Promise<void> {
        const handleError = (error: Error) => {
            console.warn(`Calling willBeRemoved callback of App '${loadedAppInternal.pluginName}' failed`, error);
        };

        if (loadedAppInternal.lifecycleHooks?.willBeRemoved) {
            try {
                const promise = loadedAppInternal.lifecycleHooks.willBeRemoved();
                if (promise?.then) {
                    try {
                        await promise;
                    } catch (error: any) {
                        return handleError(error);
                    }
                } else {
                    return;
                }
            } catch (error: any) {
                return handleError(error);
            }
        }
    }

    private _fireLoadEvent(loadedAppInternal: LoadedPortalAppInternal) {
        const loadedApp = this._toLoadedApp(loadedAppInternal);
        try {
            this._loadListeners.forEach((l) => l(loadedApp));
        } catch (e) {
            console.error('Load listener threw an error: ', e);
        }
    }

    private _fireAboutToUnloadEvent(loadedAppInternal: LoadedPortalAppInternal) {
        const loadedApp = this._toLoadedApp(loadedAppInternal);
        try {
            this._aboutToUnloadListeners.forEach((l) => l(loadedApp));
        } catch (e) {
            console.error('AboutToUnload listener threw an error: ', e);
        }
    }

    private _getSharedJSResourceUrl(jsResource: string, appSetup: MashroomPortalAppSetup): string {
        return `${appSetup.sharedResourcesBasePath}/js/${jsResource}`;
    }

    private _getJSResourceUrl(jsResource: string, appSetup: MashroomPortalAppSetup): string {
        return `${appSetup.resourcesBasePath}/${jsResource}?v=${appSetup.versionHash}`;
    }

    private _getSharedCSSResourceUrl(cssResource: string, appSetup: MashroomPortalAppSetup): string {
        return `${appSetup.sharedResourcesBasePath}/css/${cssResource}`;
    }

    private _getCSSResourceUrl(cssResource: string, appSetup: MashroomPortalAppSetup): string {
        return `${appSetup.resourcesBasePath}/${cssResource}?v=${appSetup.versionHash}`;
    }

    private _addPrefetchLink(url: string) {
        const prefetchLink = document.createElement('link');
        prefetchLink.rel = 'prefetch';
        prefetchLink.href = url;
        document.head.appendChild(prefetchLink);
    }

    private _fixAppInfoOverlaps(tries?: number) {
        const overlaps: Array<{ top: number, bottom: number, overlapX: number }> = [];
        const overlays = document.querySelectorAll(`.${APP_INFO_CLASS_NAME}`);
        for (let i = 0; i < overlays.length; ++i) {
            const overlay = overlays[i];
            for (let j = 0; j < overlays.length; ++j) {
                if (j !== i && !overlaps.find((o) => o.top === i && o.bottom === j || o.top === j && o.bottom === i)) {
                    const boundingRect1 = overlay.getBoundingClientRect();
                    const boundingRect2 = overlays[j].getBoundingClientRect();
                    if (boundingRect1.bottom > boundingRect2.top
                        && boundingRect1.right > boundingRect2.left
                        && boundingRect1.top < boundingRect2.bottom
                        && boundingRect1.left < boundingRect2.right) {
                        if (boundingRect1.top > boundingRect2.top) {
                            overlaps.push({top: i, bottom: j, overlapX: boundingRect1.height - (boundingRect1.top - boundingRect2.top)});
                        } else {
                            overlaps.push({top: j, bottom: i, overlapX: boundingRect2.height - (boundingRect2.top - boundingRect1.top)});
                        }
                    }
                }
            }
        }

        if (overlaps.length > 0) {
            console.debug('App info overlaps found:', overlaps);
            overlaps.forEach(({top, overlapX}) => {
                // Move the right one further right
                (overlays[top] as HTMLDivElement).style.top = `${overlapX + 2}px`;
            });
            if (!tries || tries < 2) {
                this._fixAppInfoOverlaps((tries ?? 0) + 1);
            }
        }
    }

    private _devModelAppUpdateEventReceived(type: MashroomPortalPluginType, plugin: any) {
        if (type === 'app') {
            return this._updateApp(plugin);
        } else {
            console.info('Theme or Layout changed - reloading browser window');
            location.reload();
        }
    }

    private async _devModeCheckForAppUpdates() {
        try {
            const updatedApps = await this._getUpdatedAppsSince(this._lastUpdatedCheckTs);

            if (Array.isArray(updatedApps) && updatedApps.length > 0) {
                console.info('Updated apps found:', updatedApps);

                // Filter and update apps sequentially
                for (const app of updatedApps.filter(app =>
                    this._watchedApps.find(watchedApp => watchedApp.pluginName === app.name)
                )) {
                    try {
                        await this._updateApp(app);
                    } catch (error) {
                        console.warn('Failed to update app:', app.name, error);
                    }
                }
            }
        } catch (error) {
            console.warn('Failed to check for app updates:', error);
        }

        this._lastUpdatedCheckTs = Date.now();
    }

    private _devModeStartCheckForAppUpdates(loadedAppInternal: LoadedPortalAppInternal) {
        // Remove existing
        this._devModeStopCheckForAppUpdates(loadedAppInternal);

        this._watchedApps.push(loadedAppInternal);
        if (!window.EventSource) {
            if (!this._watchTimer) {
                this._watchTimer = setInterval(this._devModeCheckForAppUpdates.bind(this), DEV_MODE_APP_UPDATE_CHECK_INTERVAL);
            }
        } else if (!this._appsUpdateEventSource) {
            const updateSourcePath = `${this._apiPath}/portal-push-plugin-updates`;
            console.debug('Registering for plugin updates:', updateSourcePath);
            this._appsUpdateEventSource = new EventSource(updateSourcePath);
            this._appsUpdateEventSource.onmessage = (msg: any) => {
                const event = JSON.parse(msg.data);
                this._devModelAppUpdateEventReceived(event.type, event.event);
            };
        }
    }

    private _devModeStopCheckForAppUpdates(loadedAppInternal: LoadedPortalAppInternal) {
        this._watchedApps = this._watchedApps.filter((app) => app.id !== loadedAppInternal.id);
        if (this._watchedApps.length === 0 && this._watchTimer) {
            clearInterval(this._watchTimer);
            this._watchTimer = null;
        }

        if (this._watchedApps.length === 0 && this._appsUpdateEventSource) {
            this._appsUpdateEventSource.close();
        }
    }

    private _getUpdatedAppsSince(ts: number): Promise<Array<MashroomAvailablePortalApp>> {
        return this._restService.get(`/portal-apps?updatedSince=${ts}`, {
            [HEADER_DO_NOT_EXTEND_SESSION]: '1'
        });
    }
}
