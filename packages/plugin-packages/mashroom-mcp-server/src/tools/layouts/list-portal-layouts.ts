import {determineLayoutAreaIds} from '../utils';
import type {Request} from 'express';
import type {CallToolResult} from '@modelcontextprotocol/sdk/types';
import type {MashroomPortalService} from '@mashroom/mashroom-portal/type-definitions';

export default (req: Request) => async (): Promise<CallToolResult> => {
    const {pluginContext} = req;
    const {services, loggerFactory} = pluginContext;
    const logger = loggerFactory('mashroom.mcp');
    const portalService = services.portal!.service as MashroomPortalService;

    logger.info('Executing list-portal-layouts');

    const layouts = portalService.getLayouts();

    const lines = await Promise.all(layouts.map(async (layout, idx) => {
        const layoutAreaIds = await determineLayoutAreaIds(layout, pluginContext);
        return `${idx + 1}. Layout Name: "${layout.name}", Layout Area IDs: ${layoutAreaIds.join(', ')}, Plugin Description: "${layout.description ?? '-'}"`;
    }));

    return {
        content: [
            {
                type: 'text',
                text: `
Portal Layouts (${lines.length}):

${lines.join('\n')}
                `,
            },
        ],
    };
};
