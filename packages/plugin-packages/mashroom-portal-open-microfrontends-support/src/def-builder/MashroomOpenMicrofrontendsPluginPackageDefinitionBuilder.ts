import {URL} from 'url';
import fetchRemoteJSONorYAML from './fetchRemoteJSONorYAML';
import mapOpenMicrofrontendsToPortalApp2 from './mapOpenMicrofrontendsToPortalApp2';
import type {
    MashroomLogger,
    MashroomLoggerFactory, MashroomPluginPackageDefinitionAndMeta,
    MashroomPluginPackageDefinitionBuilder,
    MashroomPluginScannerHints
} from '@mashroom/mashroom/type-definitions';

const KNOWN_OPEN_MICROFRONTENDS_DESCRIPTOR_PATHS = ['/microfrontends.yaml', '/microfrontends.json'];
const SCANNER_HINT_DESCRIPTION_PATH = 'open-microfrontends.org/description-path';

export default class MashroomOpenMicrofrontendsPluginPackageDefinitionBuilder implements MashroomPluginPackageDefinitionBuilder {

    #logger: MashroomLogger;

    constructor(loggerFactory: MashroomLoggerFactory) {
        this.#logger = loggerFactory('mashroom.portal.open-microfrontends');
    }

    get name(): string {
        return 'Mashroom Open Microfrontends Plugin Package Definition Builder';
    }

    async buildDefinition(packageUrl: URL, scannerHints: MashroomPluginScannerHints): Promise<Array<MashroomPluginPackageDefinitionAndMeta> | null> {
        if (packageUrl.protocol === 'file:') {
            // Ignore local packages
            return null;
        }

        this.#logger.debug(`Checking for an OpenMicrofrontends: ${packageUrl}`);

        // If there is a scanner hint that suggest that this is a native Mashroom remote package, skip it
        if (Object.keys(scannerHints).find((hint) => hint.startsWith('mashroom-server.com/'))) {
            this.#logger.debug(`Ignoring package because ${scannerHints.pluginDefinitionPath} doesn't look like a OpenMicrofrontends compatible service`);
            return null;
        }

        // There might be a hint where to look for the description
        const descriptionPathHint: string | undefined = scannerHints[SCANNER_HINT_DESCRIPTION_PATH];
        const descriptorPaths = descriptionPathHint ?
            [descriptionPathHint, ...KNOWN_OPEN_MICROFRONTENDS_DESCRIPTOR_PATHS.filter((path) => path !== descriptionPathHint)] :
            KNOWN_OPEN_MICROFRONTENDS_DESCRIPTOR_PATHS;

        let descriptor: any;
        for (const path of descriptorPaths) {
            try {
                descriptor = await fetchRemoteJSONorYAML(new URL(path, packageUrl), this.#logger);
                if (descriptor) {
                    break;
                }
            } catch (e) {
                this.#logger.error(`Fetching OpenMicrofrontends descriptor ${path} from ${packageUrl} failed!`, e);
            }
            if (path === descriptionPathHint) {
                this.#logger.warn(`No OpenMicrofrontends description found at the configured path ${path} of ${packageUrl}. Trying the default paths.`);
            }
        }

        if (!descriptor || !('openMicrofrontends' in descriptor)) {
            this.#logger.debug(`No OpenMicrofrontends descriptor found for ${packageUrl}`);
            return null;
        }

        return [await mapOpenMicrofrontendsToPortalApp2(packageUrl, scannerHints, descriptor, this.#logger)];
    }

}
