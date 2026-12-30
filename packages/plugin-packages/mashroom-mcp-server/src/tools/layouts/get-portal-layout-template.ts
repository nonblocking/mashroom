import {getLayoutTemplate, resolveLayout} from '../utils';
import type {Request} from 'express';
import type {CallToolResult} from '@modelcontextprotocol/sdk/types';

export default (req: Request) => async ({ layoutName }: { layoutName: string }): Promise<CallToolResult> => {
    const {pluginContext} = req;
    const {loggerFactory} = pluginContext;
    const logger = loggerFactory('mashroom.mcp');

    logger.info('Executing get-portal-layout-template');

    const {layout, error} = resolveLayout(layoutName, pluginContext);
    if (!layout) {
        return {
            content: [
                {
                    type: 'text',
                    text: error,
                },
            ],
        };
    }

    const layoutTemplate = await getLayoutTemplate(layout, pluginContext);

    if (!layoutTemplate) {
        return {
            content: [
                {
                    type: 'text',
                    text: `Error: The template of layout "${layout.name}" could not be read`,
                },
            ],
        };
    }

    return {
        content: [
            {
                type: 'text',
                text: `
Portal Layout "${layout.name}":

${layoutTemplate}
                `,
            },
        ],
    };
};
