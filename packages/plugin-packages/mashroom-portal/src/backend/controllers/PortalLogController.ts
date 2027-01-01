
import {portalAppContext} from '../utils/logging-utils';
import {getSitePath} from '../utils/path-utils';
import {isSitePathPermitted} from '../utils/security-utils';

import type {Request, Response} from 'express';

import type {ClientLogMessage, MashroomPortalPluginRegistry} from '../../../type-definitions/internal';

const MAX_MESSAGES_PER_REQUEST = 100;
const MAX_MESSAGE_LENGTH = 10000;
const MAX_PATH_LENGTH = 1000;

// Escape line breaks and other control characters, otherwise it would be possible to fake log entries
const sanitize = (value: string, maxLength: number): string => {
    const shortened = value.length > maxLength ? `${value.substring(0, maxLength)}...` : value;
    return shortened.replace(/[\p{Cc}\u2028\u2029]/gu, (char) => {
        switch (char) {
            case '\n': return '\\n';
            case '\r': return '\\r';
            case '\t': return '\\t';
            default: return `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`;
        }
    });
};

const isValidLogMessage = (logMessage: any): logMessage is ClientLogMessage => {
    return typeof logMessage?.message === 'string' && typeof logMessage.path === 'string';
};

export default class PortalLogController {

    constructor(private _pluginRegistry: MashroomPortalPluginRegistry) {
    }

    async log(req: Request, res: Response): Promise<void> {
        const logger = req.pluginContext.loggerFactory('mashroom.portal.client');

        try {
            const sitePath = getSitePath(req);
            if (!await isSitePathPermitted(req, sitePath)) {
                logger.warn(`Ignoring client log messages because the user is not allowed to access site: ${sitePath}`);
                res.sendStatus(403);
                return;
            }

            const body: any = req.body;
            const logMessages: Array<unknown> = body;

            if (!logMessages || !Array.isArray(logMessages)) {
                logger.error('Received invalid log messages from client');
                res.sendStatus(400);
                return;
            }

            const validLogMessages = logMessages.slice(0, MAX_MESSAGES_PER_REQUEST).filter(isValidLogMessage);
            if (validLogMessages.length < logMessages.length) {
                logger.warn(`Ignoring ${logMessages.length - validLogMessages.length} client log messages because they are invalid or more than ${MAX_MESSAGES_PER_REQUEST} have been sent at once`);
            }

            for (const logMessage of validLogMessages) {
                const message = sanitize(logMessage.message, MAX_MESSAGE_LENGTH);
                const path = sanitize(logMessage.path, MAX_PATH_LENGTH);
                let sourceAppInfo = `[Path: ${path}]`;
                logger.addContext({
                    portalPath: path,
                });
                if (logMessage.portalAppName) {
                    const portalApp = this._getPortalApp(logMessage.portalAppName);
                    if (portalApp) {
                        logger.addContext(portalAppContext(portalApp));
                        sourceAppInfo += ` [App: ${portalApp.name} v${portalApp.version}]`;
                    }
                }

                switch (logMessage.level) {
                    case 'error':
                        logger.error(message, sourceAppInfo);
                        break;
                    case 'warn':
                        logger.warn(message, sourceAppInfo);
                        break;
                    case 'info':
                        logger.info(message, sourceAppInfo);
                        break;
                    default:
                    case 'debug':
                        logger.debug(message, sourceAppInfo);
                        break;
                }
            }

            res.end();

        } catch (e: any) {
            logger.error(e);
            res.sendStatus(500);
        }
    }

    private _getPortalApp(pluginName: string) {
        return this._pluginRegistry.portalApps.find((pa) => pa.name === pluginName);
    }

}
