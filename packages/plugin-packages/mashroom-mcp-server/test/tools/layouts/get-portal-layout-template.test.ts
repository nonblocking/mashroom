import {resolve} from 'path';
import getPortalLayoutTemplate from '../../../src/tools/layouts/get-portal-layout-template';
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

const getText = async (layoutName: string) => {
    const result = await getPortalLayoutTemplate(req)({ layoutName });
    return (result.content[0] as any).text;
};

describe('get-portal-layout-template', () => {

    it('returns the template for the full name', async () => {
        expect(await getText('Plugin A 2 Columns')).toContain('id="app-area1"');
        expect(await getText('Plugin B 2 Columns')).toContain('id="other-area1"');
    });

    it('accepts a unique layout key', async () => {
        expect(await getText('Unique')).toContain('Portal Layout "Plugin B Unique":');
    });

    it('rejects an ambiguous layout key', async () => {
        expect(await getText('2 Columns')).toBe('Error: Layout "2 Columns" is ambiguous. Use one of the full names: "Plugin A 2 Columns", "Plugin B 2 Columns"');
    });

    it('returns an error for an unknown layout', async () => {
        expect(await getText('foo')).toBe('Error: No layout "foo" found. Available layouts: "Plugin A 2 Columns", "Plugin B 2 Columns", "Plugin B Unique"');
    });
});
