
import {containsDotSegments} from '../utils/path-utils';
import {isAdmin} from '../utils/security-utils';

import type {Request, Response} from 'express';
import type {MashroomCacheControlService} from '@mashroom/mashroom-browser-cache/type-definitions';
import type {MashroomAvailablePortalTheme} from '../../../type-definitions';
import type {MashroomPortalPluginRegistry} from '../../../type-definitions/internal';

export default class PortalThemeController {

    constructor(private _pluginRegistry: MashroomPortalPluginRegistry) {
    }

    async getPortalThemeResource(req: Request, res: Response): Promise<void> {
        const logger = req.pluginContext.loggerFactory('mashroom.portal');
        const cacheControlService: MashroomCacheControlService = req.pluginContext.services.browserCache?.cacheControl;

        try {
            const themeName = req.params.themeName as string;
            const resourcePathSegments = req.params.resourcePath as unknown as Array<string>;
            const resourcePath = resourcePathSegments.join('/');

            if (containsDotSegments(resourcePath)) {
                logger.error('Rejecting theme resource request with dot segments in the path:', resourcePath);
                res.sendStatus(404);
                return;
            }

            const theme = this._getPortalTheme(themeName);
            if (!theme) {
                logger.warn(`Theme not found: ${themeName}`);
                res.sendStatus(404);
                return;
            }

            const resourceFile = `${theme.resourcesRootPath}/${resourcePath}`;
            logger.debug(`Sending theme resource: ${resourceFile}`);

            if (cacheControlService) {
                cacheControlService.addCacheControlHeader('SHARED', req, res);
            }

            // Errors are only passed to the callback, sendFile() doesn't throw if the file can't be sent
            res.sendFile(resourceFile, {
                dotfiles: 'allow',
            }, (err: any) => {
                if (!err) {
                    return;
                }
                if (err.code === 'ECONNABORTED') {
                    logger.debug(`Request aborted by client: ${resourceFile}`);
                    return;
                }
                logger.error(`Cannot load theme resource: ${resourceFile}`, err);
                if (!res.headersSent) {
                    if (cacheControlService) {
                        cacheControlService.removeCacheControlHeader(res);
                    }
                    res.sendStatus(err.code === 'EISDIR' ? 404 : err.status ?? 500);
                }
            });

        } catch (e: any) {
            logger.error(e);
            if (cacheControlService) {
                cacheControlService.removeCacheControlHeader(res);
            }
            res.sendStatus(500);
        }
    }

    async getAvailablePortalThemes(req: Request, res: Response): Promise<void> {
        const logger = req.pluginContext.loggerFactory('mashroom.portal');

        try {
            if (!isAdmin(req)) {
                res.sendStatus(403);
                return;
            }

            const availableThemes: Array<MashroomAvailablePortalTheme> = this._pluginRegistry.themes.map((t) => ({
                name: t.name,
                description: t.description,
                lastReloadTs: t.lastReloadTs
            }));

            res.json(availableThemes);

        } catch (e: any) {
            logger.error(e);
            res.sendStatus(500);
        }
    }

    private _getPortalTheme(themeName: string) {
        return this._pluginRegistry.themes.find((th) => th.name === themeName);
    }
}
