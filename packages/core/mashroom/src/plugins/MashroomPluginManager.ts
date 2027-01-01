import {fileURLToPath} from 'url';
import {EventEmitter} from 'events';
import {readonlyUtils} from '@mashroom/mashroom-utils';
import {createPluginConfig} from '../utils/plugin-utils';
import {isWithinFolder} from '../utils/path-utils';
import {removePackageModulesFromNodeCache} from '../utils/reload-utils';
import DefinitionBuilderError from '../errors/DefinitionBuilderError';
import fixAndValidatePluginPackageDefinition from './validation/fixAndValidatePluginPackageDefinition';
import MashroomPluginPackageImpl from './MashroomPluginPackage';
import MashroomPluginImpl from './MashroomPlugin';
import type {
    MashroomLogger,
    MashroomPluginContextHolder,
    MashroomPluginPackageDefinitionBuilder,
    MashroomPluginLoader,
    MashroomPluginLoaderMap,
    MashroomPluginPackageScanner,
    MashroomPluginPackage,
    MashroomPlugin,
    MashroomPluginPackageDefinitionAndMeta,
    MashroomPluginType,
    MashroomLoggerFactory,
    MashroomPluginScannerHints,
    MashroomPotentialPluginPackage,
} from '../../type-definitions';
import type {URL} from 'url';
import type {
    MashroomPluginPackageBuilder,
    MashroomPluginPackageBuilderEvent,
    MashroomPluginRegistry,
    MashroomPluginManager as MashroomPluginManagerType,
    MashroomPluginRegistryEvent,
    MashroomPluginRegistryEventName,
    MashroomPluginPackageDefinitionBuilderWithOrder,
} from '../../type-definitions/internal';

type InternalPotentialPackage = {
    readonly url: URL;
    readonly scannerName: string;
    definitionBuilderName: string | null;
    processedOnce: boolean;
    status: 'processing' | 'processed';
    lastUpdate: number;
    updateErrors: Array<string> | null;
    updateRetries: number;
    scannerHints: MashroomPluginScannerHints;
    pluginPackages: Array<MashroomPluginPackageImpl> | null;
    plugins: Array<MashroomPluginImpl> | null;
    openTasks: number;
    lastTask: Promise<void>;
}

type DuplicatePlugin = {
    readonly potentialPackage: InternalPotentialPackage;
    readonly plugin: MashroomPluginImpl;
}

type InternalPluginPackageDefinitionAndMeta = {
    readonly definitionBuilderName: string;
    readonly defAndMetas: Array<MashroomPluginPackageDefinitionAndMeta>;
}

export default class MashroomPluginManager implements MashroomPluginManagerType, MashroomPluginRegistry {

    private _started = false;
    private _potentialPackages: Array<InternalPotentialPackage>;
    private readonly _pluginLoaders: MashroomPluginLoaderMap;
    private _pluginScanners: Array<MashroomPluginPackageScanner>;
    private _pluginDefinitionBuilders: Array<MashroomPluginPackageDefinitionBuilderWithOrder>;
    private readonly _pluginsNoLoader: Array<MashroomPlugin>;
    private readonly _pluginsMissingRequirements: Array<MashroomPlugin>;
    // Plugins not loaded because another package contains a plugin with the same name
    private _duplicatePlugins: Array<DuplicatePlugin>;
    // Running load() calls by plugin
    private readonly _runningLoads: Map<MashroomPlugin, Promise<void>>;
    // Running unload() calls by plugin name
    private readonly _runningUnloads: Map<string, Promise<void>>;
    // The loader that actually loaded a plugin, the current one could be different
    private readonly _loadedBy: WeakMap<MashroomPlugin, {loader: MashroomPluginLoader, registration: number | undefined}>;
    // Increased with every registration of a loader, even if it is the same instance
    private readonly _loaderRegistrations: Map<MashroomPluginType, number>;
    private _definitionBuildersVersion = 0;
    private readonly _eventEmitter: EventEmitter;
    private readonly _logger: MashroomLogger;
    private _retryInterval: NodeJS.Timeout | undefined;

    constructor(private _pluginContextHolder: MashroomPluginContextHolder, private _loggerFactory: MashroomLoggerFactory,
                private _builder: MashroomPluginPackageBuilder | undefined | null,
                private _retryIntervalMs = 5000, private _maxRetries = 3) {
        this._logger = _loggerFactory('mashroom.plugins.registry');
        this._potentialPackages = [];
        this._pluginLoaders = {};
        this._pluginScanners = [];
        this._pluginDefinitionBuilders = [];
        this._pluginsNoLoader = [];
        this._pluginsMissingRequirements = [];
        this._duplicatePlugins = [];
        this._runningLoads = new Map();
        this._runningUnloads = new Map();
        this._loadedBy = new WeakMap();
        this._loaderRegistrations = new Map();
        this._eventEmitter = new EventEmitter();
        this._eventEmitter.setMaxListeners(1000);

        if (this._builder) {
            this._builder.on('build-finished', this._onBuildPackageFinished.bind(this));
        }
    }

    async start() {
        for (let scanner of this._pluginScanners) {
            try {
                this._logger.info(`Starting plugin scanner: ${scanner.name}`);
                await scanner.start();
            } catch (e) {
                this._logger.warn(`Scanner '${scanner.name}' threw an error on start`, e);
            }
        }
        if (this._retryIntervalMs > 0 && this._maxRetries > 0) {
            this._retryInterval = setInterval(() => this._retryPotentialPackagesWithErrors(), this._retryIntervalMs);
        }
        this._started = true;
    }

    async stop() {
        this._started = false;
        if (this._retryInterval) {
            clearInterval(this._retryInterval);
        }
        for (let scanner of this._pluginScanners) {
            try {
                this._logger.info(`Stopping plugin scanner: ${scanner.name}`);
                await scanner.stop();
            } catch (e) {
                this._logger.warn(`Scanner '${scanner.name}' threw an error on stop`, e);
            }
        }
    }

    get potentialPluginPackages(): Readonly<Array<MashroomPotentialPluginPackage>> {
        return readonlyUtils.cloneAndFreezeArray(this._potentialPackages
            .map(({url, scannerName, definitionBuilderName, processedOnce, status, lastUpdate, updateErrors, plugins}) => ({
                url,
                scannerName,
                definitionBuilderName,
                processedOnce,
                status,
                lastUpdate,
                updateErrors,
                foundPlugins: plugins?.map((p) => p.name) ?? null,
            }))
        );
    }

    get pluginPackages(): Readonly<Array<MashroomPluginPackage>> {
        return readonlyUtils.cloneAndFreezeArray(this._potentialPackages
            .flatMap((p) => p.pluginPackages).filter((p) => !!p));
    }

    get plugins(): Readonly<Array<MashroomPlugin>> {
        // The duplicates must be at the end, so the active plugin is found first when searching by name
        return readonlyUtils.cloneAndFreezeArray([
            ...this._potentialPackages.flatMap((p) => p.plugins ?? []),
            ...this._duplicatePlugins.map(({plugin}) => plugin),
        ]);
    }

    get pluginLoaders() {
        return readonlyUtils.cloneAndFreezeObject(this._pluginLoaders);
    }

    get pluginPackageScanners() {
        return readonlyUtils.cloneAndFreezeArray(this._pluginScanners);
    }

    get pluginPackageDefinitionBuilders() {
        return readonlyUtils.cloneAndFreezeArray(this._pluginDefinitionBuilders);
    }

    on(eventName: MashroomPluginRegistryEventName, listener: (event: MashroomPluginRegistryEvent) => void) {
        this._eventEmitter.on(eventName, listener);
    }

    removeListener(eventName: MashroomPluginRegistryEventName, listener: (event: MashroomPluginRegistryEvent) => void): void {
        this._eventEmitter.removeListener(eventName, listener);
    }

    registerPluginLoader(type: MashroomPluginType, loader: MashroomPluginLoader) {
        this._pluginLoaders[type] = loader;
        this._loaderRegistrations.set(type, (this._loaderRegistrations.get(type) ?? 0) + 1);
        // If a loader was reloaded, re-register all plugins
        (async () => {
            await this._reRegisterLoadedPlugins(type);
            await this._checkPluginsNoLoader();
        })();
    }

    unregisterPluginLoader(type: MashroomPluginType, loader: MashroomPluginLoader) {
        if (this._pluginLoaders[type] && this._pluginLoaders[type]?.name === loader.name) {
            delete this._pluginLoaders[type];
        }
    }

    registerPluginScanner(scanner: MashroomPluginPackageScanner) {
        this.unregisterPluginScanner(scanner);
        this._pluginScanners.push(scanner);
        scanner.setCallback({
            addOrUpdatePackageUrl: (url, hints) => this._addOrUpdatePackageUrl(scanner.name, url, hints),
            removePackageUrl: (url) => this._removePackageUrl(url),
        });
        if (this._started) {
            (async () => {
                try {
                    this._logger.info(`Starting plugin scanner: ${scanner.name}`);
                    await scanner.start();
                } catch (e) {
                    this._logger.warn(`Scanner '${scanner.name}' threw an error on start`, e);
                }
            })();
        }
    }

    unregisterPluginScanner(scanner: MashroomPluginPackageScanner) {
        const existingScanner =  this._pluginScanners.find((s) => s === scanner);
        if (existingScanner) {
            this._pluginScanners = this._pluginScanners.filter((s) => s !== scanner);
            this._logger.info(`Stopping plugin scanner: ${existingScanner.name}`);
            (async () => {
                try {
                    await existingScanner.stop();
                } catch (e) {
                    this._logger.warn(`Scanner '${scanner.name}' threw an error on stop`, e);
                }
            })();
        }
    }

    registerPluginDefinitionBuilder(order: number, definitionBuilder: MashroomPluginPackageDefinitionBuilder) {
        this.unregisterPluginDefinitionBuilder(definitionBuilder);
        this._pluginDefinitionBuilders.push({
            order,
            definitionBuilder,
        });
        this._definitionBuildersVersion ++;
        // This definition builder might now be able to build definitions of plugin packages
        (async () => {
            await this._checkPluginPackagesNoDefinitionBuilderFound();
        })();
    }

    unregisterPluginDefinitionBuilder(definitionBuilder: MashroomPluginPackageDefinitionBuilder) {
        this._pluginDefinitionBuilders = this._pluginDefinitionBuilders.filter((b) => b.definitionBuilder !== definitionBuilder);
    }

    private async _addOrUpdatePackageUrl(scannerName: string, url: URL, scannerHints: Record<string, any> = {}) {
        let potentialPackage = this._potentialPackages.find(pu => pu.url.toString() === url.toString());
        if (potentialPackage?.status === 'processing') {
            // Already processing, ignore this update
            return;
        }

        if (potentialPackage) {
            this._logger.debug(`Updating potential package URL: ${url}`);
            potentialPackage.updateRetries = 0;
            potentialPackage.scannerHints = scannerHints;
        } else {
            this._logger.debug(`Adding new potential package URL: ${url}`);
            potentialPackage = {
                url,
                scannerName,
                definitionBuilderName: null,
                lastUpdate: Date.now(),
                processedOnce: false,
                status: 'processed',
                updateErrors: null,
                updateRetries: 0,
                scannerHints,
                pluginPackages: null,
                plugins: null,
                openTasks: 0,
                lastTask: Promise.resolve(),
            };
            this._potentialPackages.push(potentialPackage);
        }

        await this._runPackageTask(potentialPackage, () => this._updatePackage(potentialPackage));
    }

    private _removePackageUrl(url: URL) {
        const potentialPackage = this._potentialPackages.find((pp) => pp.url.toString() === url.toString());
        if (!potentialPackage) {
            return;
        }

        // Tasks still running for this package check if it is registered and don't load any further plugins
        this._potentialPackages = this._potentialPackages.filter((pp) => pp !== potentialPackage);
        this._discardDuplicatePlugins(potentialPackage);
        this._removePlugins(potentialPackage, potentialPackage.plugins ?? []);

        // Cleanup
        if (url.protocol === 'file:') {
            removePackageModulesFromNodeCache(fileURLToPath(url));
        }
    }

    private _isRegistered(potentialPackage: InternalPotentialPackage): boolean {
        return this._potentialPackages.indexOf(potentialPackage) !== -1;
    }

    /**
     * Run the tasks of a package one after the other.
     * NOTE: A task must never wait for a task of another package, that could lead to a deadlock.
     */
    private _enqueuePackageTask(potentialPackage: InternalPotentialPackage, task: () => Promise<void>): Promise<void> {
        potentialPackage.lastTask = potentialPackage.lastTask.then(async () => {
            try {
                if (this._isRegistered(potentialPackage)) {
                    await task();
                }
            } catch (e) {
                this._logger.error(`Processing package ${potentialPackage.url} failed!`, e);
            }
        });
        return potentialPackage.lastTask;
    }

    /**
     * Same as _enqueuePackageTask() but the package has the status 'processing' until the task is finished
     */
    private async _runPackageTask(potentialPackage: InternalPotentialPackage, task: () => Promise<void>) {
        potentialPackage.openTasks ++;
        potentialPackage.status = 'processing';
        await this._enqueuePackageTask(potentialPackage, task);
        potentialPackage.openTasks --;
        this._checkPackageProcessed(potentialPackage);
    }

    private _checkPackageProcessed(potentialPackage: InternalPotentialPackage) {
        if (potentialPackage.openTasks > 0 || potentialPackage.pluginPackages?.some((pp) => pp.status === 'building')) {
            return;
        }
        potentialPackage.status = 'processed';
        potentialPackage.processedOnce = true;
    }

    private async _updatePackage(potentialPackage: InternalPotentialPackage) {
        potentialPackage.lastUpdate = Date.now();
        potentialPackage.updateErrors = null;

        // Allow hot reload
        if (potentialPackage.url.protocol === 'file:') {
            removePackageModulesFromNodeCache(fileURLToPath(potentialPackage.url));
        }

        const definitionBuildersVersion = this._definitionBuildersVersion;
        let buildPackageDefinitionResult;
        try {
            buildPackageDefinitionResult = await this._buildPackageDefinition(potentialPackage.url, potentialPackage.scannerHints);
        } catch (e: any) {
            // Building the package definition failed; this might be a temporary problem; we just keep all plugins
            let message = e.message;
            if (e.name === 'DefinitionBuilderError') {
                const dbe = e as DefinitionBuilderError;
                potentialPackage.updateErrors = dbe.getErrors();
                message = dbe.getErrors().join(', ');
            } else {
                potentialPackage.updateErrors = [message];
            }
            potentialPackage.updateRetries ++;
            this._logger.error(`Building plugin package definition failed for ${potentialPackage.url}. Attempt #${potentialPackage.updateRetries}. Error: ${message}`);
            return;
        }

        if (!this._isRegistered(potentialPackage)) {
            return;
        }

        potentialPackage.updateRetries = 0;

        if (!buildPackageDefinitionResult) {
            this._logger.debug(`No plugin package definition found for URL: ${potentialPackage.url}`);
            this._discardDuplicatePlugins(potentialPackage);
            await this._removePlugins(potentialPackage, potentialPackage.plugins ?? []);
            potentialPackage.definitionBuilderName = null;
            potentialPackage.pluginPackages = null;
            potentialPackage.plugins = null;
            if (definitionBuildersVersion !== this._definitionBuildersVersion) {
                // A definition builder has been added in the meantime that might be able to process this package
                await this._updatePackage(potentialPackage);
            }
            return;
        }

        potentialPackage.definitionBuilderName = buildPackageDefinitionResult.definitionBuilderName;

        // Process all found packages
        const currentPluginPackages = potentialPackage.pluginPackages;
        const unchangedPluginPackages: Array<MashroomPluginPackageImpl> = [];
        const newPluginPackages: Array<MashroomPluginPackageImpl> = [];
        potentialPackage.pluginPackages = buildPackageDefinitionResult.defAndMetas.map((packageDefinitionAndMeta) => {
            // If this is a remote package and the version didn't change, just retry failed plugins (optimization)
            if (packageDefinitionAndMeta.packageUrl.protocol !== 'file:') {
                const currentPluginPackage = currentPluginPackages?.find(({ name, pluginPackageUrl }) =>
                    name === packageDefinitionAndMeta.meta.name && pluginPackageUrl.toString() === packageDefinitionAndMeta.packageUrl.toString());
                if (currentPluginPackage && currentPluginPackage.status !== 'error' && currentPluginPackage.version === packageDefinitionAndMeta.meta.version) {
                    this._logger.debug(`Ignoring update of package ${packageDefinitionAndMeta.packageUrl}, because version didn't change.`);
                    unchangedPluginPackages.push(currentPluginPackage);
                    return currentPluginPackage;
                }
            }
            const pluginPackage = this._createPluginPackage(potentialPackage, packageDefinitionAndMeta);
            newPluginPackages.push(pluginPackage);
            return pluginPackage;
        });

        const isUnchanged = (pluginPackage: MashroomPluginPackage) => unchangedPluginPackages.some((p) => p === pluginPackage);
        this._discardDuplicatePlugins(potentialPackage, isUnchanged);

        // Remove no longer existing plugins
        const newPluginNames = newPluginPackages.flatMap((p) => p.pluginDefinitions.map((pd) => pd?.name));
        await this._removePlugins(potentialPackage, (potentialPackage.plugins ?? []).filter((plugin) =>
            !isUnchanged(plugin.pluginPackage) && !newPluginNames.includes(plugin.name)));

        for (const pluginPackage of potentialPackage.pluginPackages) {
            if (!this._isRegistered(potentialPackage)) {
                return;
            }
            if (unchangedPluginPackages.includes(pluginPackage)) {
                await this._retryFailedPlugins(potentialPackage, pluginPackage);
            } else if (pluginPackage.status !== 'error') {
                await this._buildPackage(potentialPackage, pluginPackage);
            }
        }
    }

    private _createPluginPackage(potentialPackage: InternalPotentialPackage, {packageUrl, definition, meta}: MashroomPluginPackageDefinitionAndMeta): MashroomPluginPackageImpl {
        let fixedPluginDefinition = definition;
        if (!Array.isArray(fixedPluginDefinition.plugins)) {
            fixedPluginDefinition = {...fixedPluginDefinition, plugins: []};
        }
        let error: string | undefined;
        try {
            fixedPluginDefinition = fixAndValidatePluginPackageDefinition(potentialPackage.url, fixedPluginDefinition, meta, this._logger);
        } catch (e: any) {
            this._logger.error(`Plugin package definition validation failed for ${potentialPackage.url}. Error: ${e.message}`, e);
            error = e.message;
        }

        const pluginPackage = new MashroomPluginPackageImpl(packageUrl ?? potentialPackage.url, fixedPluginDefinition, meta);
        if (error) {
            pluginPackage.setStatus('error');
            pluginPackage.setErrorMessage(error);
        }
        return pluginPackage;
    }

    private async _buildPackageDefinition(url: URL, scannerHints: MashroomPluginScannerHints): Promise<InternalPluginPackageDefinitionAndMeta | null> {
        const sortedBuilders = this._pluginDefinitionBuilders
            .sort((a, b) => a.order - b.order)
            .map((b) => b.definitionBuilder);
        const errors: Array<string> = [];
        for (let builder of sortedBuilders) {
            try {
                const defAndMetas = await builder.buildDefinition(url, scannerHints);
                if (defAndMetas) {
                    this._logger.debug(`Package definition builder '${builder.name}' found ${defAndMetas.length} packages for ${url}`);
                    return {
                        definitionBuilderName: builder.name,
                        defAndMetas,
                    };
                }
            } catch (e: any) {
                const error = e?.cause && typeof e.cause === 'object' ? e.cause : e;
                errors.push(error?.code || error?.message || String(error));
                this._logger.warn(`Package definition builder '${builder.name}' threw an error!`, error);
            }
        }
        if (errors.length > 0) {
            throw new DefinitionBuilderError(`Package definition building failed for ${url}`, errors);
        }
        return null;
    }

    private async _buildPackage(potentialPackage: InternalPotentialPackage, pluginPackage: MashroomPluginPackageImpl) {
        if (this._builder && pluginPackage.devModeBuildScript && this._isPackageInDevMode(pluginPackage.pluginPackageUrl)) {
            const pluginPackagePath = fileURLToPath(pluginPackage.pluginPackageUrl);
            pluginPackage.setStatus('building');
            pluginPackage.setErrorMessage(null);
            this._builder.addToBuildQueue(pluginPackage.name, pluginPackagePath, pluginPackage.devModeBuildScript);
        } else {
            await this._loadPackagePlugins(potentialPackage, pluginPackage);
        }
    }

    private async _onBuildPackageFinished(event: MashroomPluginPackageBuilderEvent) {
        // The name is not necessarily unique, so the path needs to match as well
        const isBuiltPackage = ({name, pluginPackagePath}: MashroomPluginPackageImpl) =>
            name === event.pluginPackageName && pluginPackagePath === event.pluginPackagePath;
        const potentialPackage = this._potentialPackages.find((pp) => pp.pluginPackages?.some(isBuiltPackage));
        if (!potentialPackage) {
            this._logger.warn(`Plugin package build finished for unknown package: ${event.pluginPackageName} (${event.pluginPackagePath})`);
            return;
        }
        await this._runPackageTask(potentialPackage, async () => {
            const pluginPackage = potentialPackage.pluginPackages?.find(isBuiltPackage);
            if (pluginPackage) {
                await this._processBuildResult(potentialPackage, pluginPackage, event);
            }
        });
    }

    private async _processBuildResult(potentialPackage: InternalPotentialPackage, pluginPackage: MashroomPluginPackageImpl, event: MashroomPluginPackageBuilderEvent) {
        if (!event.success) {
            this._logger.error(`Plugin package build failed: ${event.pluginPackageName}. Error: ${event.errorMessage}`);
            pluginPackage.setStatus('error');
            pluginPackage.setErrorMessage(event.errorMessage ?? 'Build failed');
            return;
        }

        this._logger.debug(`Plugin package build finished: ${event.pluginPackageName}`);
        await this._loadPackagePlugins(potentialPackage, pluginPackage);
    }

    private async _loadPackagePlugins(potentialPackage: InternalPotentialPackage, pluginPackage: MashroomPluginPackageImpl) {
        pluginPackage.setStatus('ready');
        pluginPackage.setErrorMessage(null);

        let pluginDefinitions = pluginPackage.pluginDefinitions;

        // Check the ignore list
        const ignorePlugins = this._pluginContextHolder.getPluginContext().serverConfig.ignorePlugins;
        if (ignorePlugins && ignorePlugins.length > 0) {
            pluginDefinitions = pluginDefinitions.filter((p) => {
                if (ignorePlugins.indexOf(p.name) !== -1) {
                    this._logger.info(`Ignoring plugin '${p.name}' because it's on the ignore list`);
                    return false;
                }

                return true;
            });
        }

        const plugins = pluginDefinitions.map((pd) => new MashroomPluginImpl(pd, pluginPackage, this._loggerFactory));
        for (const plugin of plugins) {
            if (!this._isRegistered(potentialPackage)) {
                this._logger.debug(`Not loading remaining plugins of package ${pluginPackage.name} because it has been removed in the meantime`);
                return;
            }
            await this._loadPlugin(potentialPackage, plugin);
        }
    }

    private async _retryFailedPlugins(potentialPackage: InternalPotentialPackage, pluginPackage: MashroomPluginPackageImpl) {
        // Plugins waiting for a loader or other plugins are retried automatically
        const failedPlugins = (potentialPackage.plugins ?? []).filter((plugin) =>
            plugin.pluginPackage === pluginPackage && plugin.status === 'error' &&
            !this._pluginsNoLoader.includes(plugin) && !this._pluginsMissingRequirements.includes(plugin));
        for (const plugin of failedPlugins) {
            this._logger.info(`Retry to load failed plugin: ${plugin.name}`);
            await this._loadPlugin(potentialPackage, plugin);
        }
    }

    private async _loadPlugin(potentialPackage: InternalPotentialPackage, plugin: MashroomPluginImpl) {
        const existing = this._findPlugin(plugin.name);
        if (existing) {
            const [existingPotentialPackage, existingPlugin] = existing;
            if (this._isDuplicate(potentialPackage, plugin, existing)) {
                this._addDuplicatePlugin(potentialPackage, plugin, existingPlugin);
                return;
            }

            await this._unloadPlugin(existingPotentialPackage, existingPlugin);
        }

        // A plugin with the same name might still be unloading, e.g. because its package has just been removed
        while (this._runningUnloads.has(plugin.name)) {
            await this._runningUnloads.get(plugin.name);
        }

        // Things might have changed while waiting
        if (!this._isRegistered(potentialPackage)) {
            return;
        }
        const newExisting = this._findPlugin(plugin.name);
        if (newExisting) {
            if (!this._isCurrent(potentialPackage, plugin)) {
                this._logger.debug(`Not loading plugin ${plugin.name} because it has been loaded from ${newExisting[0].url} in the meantime`);
            } else if (this._isDuplicate(potentialPackage, plugin, newExisting)) {
                this._addDuplicatePlugin(potentialPackage, plugin, newExisting[1]);
            } else if (newExisting[1] !== plugin) {
                // An outdated version of this plugin has been loaded again in the meantime, replace it
                await this._loadPlugin(potentialPackage, plugin);
            }
            return;
        }

        // Add to the package, if necessary
        if (!potentialPackage.plugins?.find((p) => p.name === plugin.name)) {
            if (!potentialPackage.plugins) {
                potentialPackage.plugins = [];
            }
            potentialPackage.plugins.push(plugin);
        }

        const loader = this._pluginLoaders[plugin.type];
        if (!loader) {
            this._logger.info(`No loader found for plugin: ${plugin.name}, type: ${plugin.type}`);
            plugin.setStatus('error');
            plugin.setErrorMessage(`No loader found for type: ${plugin.type}`);
            if (this._pluginsNoLoader.indexOf(plugin) === -1) {
                this._pluginsNoLoader.push(plugin);
            }
            return;
        }

        const missingPlugins = [];
        const requires = plugin.pluginDefinition.requires;
        if (requires && Array.isArray(requires)) {
            const loadedPluginNames = this.plugins
                .filter((p) => p.status === 'loaded')
                .map((p) => p.name);
            for (const requiredPluginName of requires) {
                if (loadedPluginNames.indexOf(requiredPluginName) === -1) {
                    missingPlugins.push(requiredPluginName);
                }
            }
        }

        if (missingPlugins.length > 0) {
            this._logger.info(`Some required plugins are missing for plugin: ${plugin.name}: ${missingPlugins.join(', ')}. Try to reload later.`);
            plugin.setStatus('error');
            plugin.setErrorMessage(`Missing required plugins: ${missingPlugins.join(', ')}`);
            if (this._pluginsMissingRequirements.indexOf(plugin) === -1) {
                this._pluginsMissingRequirements.push(plugin);
            }
            return;
        }

        const runningLoad = this._executeLoad(loader, plugin);
        this._runningLoads.set(plugin, runningLoad);
        await runningLoad;
        this._runningLoads.delete(plugin);

        if (plugin.status === 'loaded') {
            // After loading this plugin, we might be able to load other Plugins with missing requirements
            await this._checkPluginsMissingRequirements();
        }
    }

    private async _executeLoad(loader: MashroomPluginLoader, plugin: MashroomPluginImpl) {
        const registration = this._loaderRegistrations.get(plugin.type);
        try {
            const pluginConfig = createPluginConfig(plugin, loader, this._pluginContextHolder.getPluginContext());

            this._logger.debug(`Loading plugin: ${plugin.name}, type: ${plugin.type}`);
            await loader.load(plugin, pluginConfig, this._pluginContextHolder);
            this._loadedBy.set(plugin, {loader, registration});
            plugin.setConfig(pluginConfig);
            plugin.setLastReloadTs(Date.now());
            plugin.setStatus('loaded');
            plugin.setErrorMessage(null);
        } catch (error: any) {
            this._logger.error(`Loading plugin: ${plugin.name}, type: ${plugin.type} failed!`, error);
            plugin.setStatus('error');
            plugin.setErrorMessage(`Loading failed (${String(error)})`);
            return;
        }

        this._fireEvent('loaded', plugin.name);
    }

    private _fireEvent(eventName: MashroomPluginRegistryEventName, pluginName: string) {
        // A failing listener must neither affect the plugin nor the other listeners
        for (const listener of this._eventEmitter.listeners(eventName)) {
            try {
                listener({pluginName});
            } catch (error) {
                this._logger.error(`A listener for the '${eventName}' event of plugin ${pluginName} threw an error`, error);
            }
        }
    }

    private async _unloadPlugin(potentialPackage: InternalPotentialPackage, plugin: MashroomPlugin) {
        this._logger.debug(`Removing plugin: ${plugin.name}, type: ${plugin.type}`);
        potentialPackage.plugins = (potentialPackage.plugins ?? []).filter((p) => p.name !== plugin.name);
        this._removeFromPluginsNoLoader(plugin);
        this._removeFromPluginsMissingRequirements(plugin);

        const runningUnload = this._executeUnload(plugin);
        this._runningUnloads.set(plugin.name, runningUnload);
        await runningUnload;
        if (this._runningUnloads.get(plugin.name) === runningUnload) {
            this._runningUnloads.delete(plugin.name);
        }
    }

    private async _executeUnload(plugin: MashroomPlugin) {
        // If the plugin is just being loaded we have to wait, otherwise it would stay active
        await this._runningLoads.get(plugin);

        if (plugin.status !== 'loaded') {
            return;
        }

        // Not necessarily the current loader for this type, it could have been replaced or unregistered in the meantime
        const loader = this._loadedBy.get(plugin)?.loader;
        if (!loader) {
            return;
        }
        this._loadedBy.delete(plugin);

        try {
            this._logger.debug(`Unloading plugin: ${plugin.name}, type: ${plugin.type}`);
            await loader.unload(plugin);
        } catch (error) {
            this._logger.error(`Unloading plugin: ${plugin.name}, type: ${plugin.type} failed!`, error);
            return;
        }

        this._fireEvent('unloaded', plugin.name);
    }

    /**
     * Unload plugins that no longer exist. Use _unloadPlugin() for plugins that will be loaded again.
     */
    private async _removePlugins(potentialPackage: InternalPotentialPackage, plugins: Array<MashroomPluginImpl>) {
        const unloads = plugins.map((plugin) => this._unloadPlugin(potentialPackage, plugin));
        this._retryDuplicatePlugins(plugins.map(({name}) => name));
        await Promise.all(unloads);
    }

    /**
     * Check if the plugin belongs to the latest definition of the package
     */
    private _isCurrent(potentialPackage: InternalPotentialPackage, plugin: MashroomPluginImpl): boolean {
        return !!potentialPackage.pluginPackages?.some((p) => p === plugin.pluginPackage);
    }

    private _isDuplicate(potentialPackage: InternalPotentialPackage, plugin: MashroomPluginImpl,
                         [existingPotentialPackage, existingPlugin]: [InternalPotentialPackage, MashroomPluginImpl]): boolean {
        if (existingPotentialPackage !== potentialPackage) {
            return true;
        }
        // A single URL can contain multiple packages
        return existingPlugin.pluginPackage !== plugin.pluginPackage && this._isCurrent(potentialPackage, existingPlugin);
    }

    private _addDuplicatePlugin(potentialPackage: InternalPotentialPackage, plugin: MashroomPluginImpl, existingPlugin: MashroomPluginImpl) {
        const errorMessage = `Duplicate plugin name. A plugin with name '${plugin.name}' also exists in ${existingPlugin.pluginPackage.pluginPackageUrl}`;
        this._logger.warn(`Not loading plugin from ${plugin.pluginPackage.pluginPackageUrl}: ${errorMessage}`);
        plugin.setStatus('error');
        plugin.setErrorMessage(errorMessage);
        if (!this._duplicatePlugins.some((d) => d.plugin === plugin)) {
            this._duplicatePlugins.push({potentialPackage, plugin});
        }
    }

    private _discardDuplicatePlugins(potentialPackage: InternalPotentialPackage, keepPackage: (pluginPackage: MashroomPluginPackage) => boolean = () => false) {
        this._duplicatePlugins = this._duplicatePlugins.filter((d) => d.potentialPackage !== potentialPackage || keepPackage(d.plugin.pluginPackage));
    }

    /**
     * Load duplicates of plugins that have been removed.
     * Since the duplicates belong to other packages this must not be awaited within a package task.
     */
    private _retryDuplicatePlugins(removedPluginNames: Array<string>) {
        const candidates = this._duplicatePlugins.filter(({plugin}) => removedPluginNames.includes(plugin.name));
        for (const duplicate of candidates) {
            const {potentialPackage, plugin} = duplicate;
            this._enqueuePackageTask(potentialPackage, async () => {
                if (!this._duplicatePlugins.includes(duplicate)) {
                    return;
                }
                this._duplicatePlugins = this._duplicatePlugins.filter((d) => d !== duplicate);
                this._logger.info(`Retry to load plugin ${plugin.name} from ${plugin.pluginPackage.pluginPackageUrl} because its duplicate has been removed`);
                await this._loadPlugin(potentialPackage, plugin);
            });
        }
    }

    private _findPlugin(name: string): [InternalPotentialPackage, MashroomPluginImpl] | null {
        const potentialPackage = this._potentialPackages.find((pp) => pp.plugins?.find((p) => p.name === name));
        if (!potentialPackage) {
            return null;
        }
        const plugin = potentialPackage.plugins!.find((p) => p.name === name)!;
        return [potentialPackage, plugin];
    }

    private async _reRegisterLoadedPlugins(pluginType: MashroomPluginType) {
        const isAffected = (plugin: MashroomPlugin) => plugin.type === pluginType && (plugin.status === 'loaded' || this._runningLoads.has(plugin));
        const affectedPackages = this._potentialPackages.filter((pp) => pp.plugins?.some(isAffected));
        for (const potentialPackage of affectedPackages) {
            // This waits until plugins currently loading (with the previous loader) are finished.
            // The status is not changed to 'processing', because updates would be ignored in the meantime.
            await this._enqueuePackageTask(potentialPackage, async () => {
                for (const plugin of potentialPackage.plugins ?? []) {
                    const outdated = plugin.type === pluginType && plugin.status === 'loaded' &&
                        this._loadedBy.get(plugin)?.registration !== this._loaderRegistrations.get(pluginType);
                    if (outdated && potentialPackage.plugins?.includes(plugin)) {
                        this._logger.debug(`Re-registering loaded plugin ${plugin.name} of type ${String(pluginType)}`);
                        await this._loadPlugin(potentialPackage, plugin);
                    }
                }
            });
        }
    }

    private async _checkPluginsNoLoader() {
        const unloadedPlugins = [...this._pluginsNoLoader];
        for (const unloadedPlugin of unloadedPlugins) {
            if (this._pluginsNoLoader.indexOf(unloadedPlugin) === -1) {
                // If the re-load of a plugin takes a long time another call of
                // _checkPluginsNoLoader() could have loaded this already
                continue;
            }
            this._removeFromPluginsNoLoader(unloadedPlugin);

            await this._retryLoadPlugin(unloadedPlugin);
        }
    }

    private async _checkPluginsMissingRequirements() {
        const unloadedPlugins = [...this._pluginsMissingRequirements];
        for (const unloadedPlugin of unloadedPlugins) {
            if (this._pluginsMissingRequirements.indexOf(unloadedPlugin) === -1) {
                // If the reload of a plugin takes a long time, another call of
                // __checkPluginsMissingRequirements() could have loaded this already
                continue;
            }
            this._removeFromPluginsMissingRequirements(unloadedPlugin);

            this._logger.info(`Retry to load plugin with missing requirements: ${unloadedPlugin.name}`);
            await this._retryLoadPlugin(unloadedPlugin);
        }

        // When we were able to load plugins with missing requirements,
        // they might fulfill the requirements of other plugins now
        if (unloadedPlugins.length > this._pluginsMissingRequirements.length) {
            await this._checkPluginsMissingRequirements();
        }
    }

    private async _retryLoadPlugin(plugin: MashroomPlugin) {
        const existing = this._findPlugin(plugin.name);
        if (!existing || existing[1] !== plugin) {
            this._logger.debug(`Not retrying to load plugin ${plugin.name} because it has been removed or replaced in the meantime`);
            return;
        }
        const [potentialPackage, pluginImpl] = existing;
        await this._loadPlugin(potentialPackage, pluginImpl);
    }

    private _removeFromPluginsNoLoader(plugin: MashroomPlugin) {
        const idx = this._pluginsNoLoader.indexOf(plugin);
        if (idx !== -1) {
            this._pluginsNoLoader.splice(idx, 1);
        }
    }

    private _removeFromPluginsMissingRequirements(plugin: MashroomPlugin) {
        const idx = this._pluginsMissingRequirements.indexOf(plugin);
        if (idx !== -1) {
            this._pluginsMissingRequirements.splice(idx, 1);
        }
    }

    private _isPackageInDevMode(packageUrl: URL): boolean {
        if (packageUrl.protocol !== 'file:') {
            return false;
        }
        const packagePath = fileURLToPath(packageUrl);
        return this._pluginContextHolder.getPluginContext().serverConfig
            .pluginPackageFolders.some((ppf) => isWithinFolder(ppf.path, packagePath) && !!ppf.devMode);
    }

    private async _checkPluginPackagesNoDefinitionBuilderFound() {
        for (const potentialPackage of [...this._potentialPackages]) {
            // Packages currently processed check themselves if there are new definition builders
            if (this._isRegistered(potentialPackage) && potentialPackage.status === 'processed' && potentialPackage.processedOnce &&
                !potentialPackage.definitionBuilderName && !potentialPackage.plugins) {
                this._logger.info(`Retrying building definition for package ${potentialPackage.url}`);
                await this._runPackageTask(potentialPackage, () => this._updatePackage(potentialPackage));
            }
        }
    }

    private async _retryPotentialPackagesWithErrors() {
        for (const potentialPackage of this._potentialPackages) {
            // updateRetries contains the number of failed attempts, including the initial one which is not a retry
            if (this._isRegistered(potentialPackage) && potentialPackage.status === 'processed' &&
                potentialPackage.updateErrors && potentialPackage.updateRetries <= this._maxRetries) {
                this._logger.info(`Retrying building definition for package ${potentialPackage.url} - retry ${potentialPackage.updateRetries} of ${this._maxRetries}`);
                await this._runPackageTask(potentialPackage, () => this._updatePackage(potentialPackage));
            }
        }
    }
}
