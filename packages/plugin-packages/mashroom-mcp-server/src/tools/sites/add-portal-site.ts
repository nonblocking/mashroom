import {randomUUID} from 'node:crypto';
import {determineServerUrl, resolveLayout, toI18NString, validateSitePath, validateTheme} from '../utils';
import type {Request} from 'express';
import type {CallToolResult} from '@modelcontextprotocol/sdk/types';
import type {MashroomPortalService} from '@mashroom/mashroom-portal/type-definitions';

type Input = {
    readonly siteId?: string;
    readonly title: string;
    readonly titleTranslations?: Record<string, string>;
    readonly path: string;
    readonly defaultLayout?: string;
    readonly defaultTheme?: string;
}

const errorResult = (text: string): CallToolResult => ({
    content: [
        {
            type: 'text',
            text,
        },
    ],
});

export default (req: Request) => async ({ siteId, title, titleTranslations, path, defaultLayout, defaultTheme }: Input): Promise<CallToolResult> => {
    const {pluginContext} = req;
    const {services, loggerFactory} = pluginContext;
    const logger = loggerFactory('mashroom.mcp');
    const portalService = services.portal!.service as MashroomPortalService;

    logger.info('Executing add-portal-site');

    const pathError = validateSitePath(path);
    if (pathError) {
        return errorResult(pathError);
    }

    if (siteId && await portalService.getSite(siteId)) {
        return errorResult(`Error: A site with ID "${siteId}" already exists.`);
    }

    const existingSite = await portalService.findSiteByPath(path);
    if (existingSite) {
        return errorResult(`Error: The path "${path}" is already used by the site with ID "${existingSite.siteId}".`);
    }

    let defaultLayoutFullName: string | undefined;
    if (defaultLayout) {
        const {layout: resolvedLayout, error} = resolveLayout(defaultLayout, pluginContext);
        if (!resolvedLayout) {
            return errorResult(error);
        }
        defaultLayoutFullName = resolvedLayout.name;
    }

    if (defaultTheme) {
        const themeError = validateTheme(defaultTheme, pluginContext);
        if (themeError) {
            return errorResult(themeError);
        }
    }

    const effectiveSiteId = siteId || randomUUID();
    const homePageId = randomUUID();

    // Like in the Admin UI a new site always gets a home page, otherwise it could not be opened
    await portalService.insertPage({
        pageId: homePageId,
    });
    await portalService.insertSite({
        siteId: effectiveSiteId,
        title: toI18NString(title, titleTranslations, pluginContext),
        path,
        defaultLayout: defaultLayoutFullName,
        defaultTheme,
        pages: [{
            pageId: homePageId,
            title: 'Home',
            friendlyUrl: '/',
        }],
    });

    return {
        content: [
            {
                type: 'text',
                text: `New site created with ID "${effectiveSiteId}". Site URL: ${determineServerUrl(req)}${path}. A home page with ID "${homePageId}" and route "/" has been created as well.`,
            },
        ],
    };
};
