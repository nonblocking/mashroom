import {resolve} from 'path';
import listPortalLayouts from '../../../src/tools/layouts/list-portal-layouts';
import type {MashroomPortalLayout} from '@mashroom/mashroom-portal/type-definitions';

// Two plugins with the same layout key
const layouts: Array<Partial<MashroomPortalLayout>> = [{
    name: 'Plugin A 2 Columns',
    layoutId: '2 Columns',
    layoutPath: resolve(__dirname, '../../data', 'test_layout.html'),
}, {
    name: 'Plugin B 2 Columns',
    description: 'Other layouts',
    layoutId: '2 Columns',
    layoutPath: resolve(__dirname, '../../data', 'test_layout2.html'),
}, {
    name: 'Plugin B Unique',
    layoutId: 'Unique',
    layoutPath: resolve(__dirname, '../../data', 'test_layout2.html'),
}];

const req: any = {
    pluginContext: {
        loggerFactory: () => console,
        services: {
            portal: {
                service: {
                    getLayouts: () => layouts,
                }
            },
        }
    }
};

describe('list-portal-layouts', () => {

    it('returns the full names and the correct areas of all layouts', async () => {
        const result = await listPortalLayouts(req)();

        expect(result.content).toEqual([{
            type: 'text',
            text: `\nPortal Layouts (3):\n\n1. Layout Name: "Plugin A 2 Columns", Layout Area IDs: app-area1, app-area2, Plugin Description: "-"\n2. Layout Name: "Plugin B 2 Columns", Layout Area IDs: other-area1, Plugin Description: "Other layouts"\n3. Layout Name: "Plugin B Unique", Layout Area IDs: other-area1, Plugin Description: "-"\n                `,
        }]);
    });
});
