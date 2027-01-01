import type {Request} from 'express';
import type {CallToolResult} from '@modelcontextprotocol/sdk/types';
import type {MashroomPortalService} from '@mashroom/mashroom-portal/type-definitions';

export default (req: Request) => async ({ siteId }: { siteId: string }): Promise<CallToolResult> => {
    const {pluginContext} = req;
    const {services, loggerFactory} = pluginContext;
    const logger = loggerFactory('mashroom.mcp');
    const portalService = services.portal!.service as MashroomPortalService;

    logger.info('Executing delete-portal-site');

    const site = await portalService.getSite(siteId);
    if (!site) {
        return {
            content: [
                {
                    type: 'text',
                    text: `Error: No site with ID "${siteId}" found.`,
                },
            ],
        };
    }

    // This also removes the pages, App instances and permissions of the site
    await portalService.deleteSite(req, siteId);

    return {
        content: [
            {
                type: 'text',
                text: `Site with ID "${siteId}" and all its pages deleted.`,
            },
        ],
    };
};
