import {getEnhancementPluginWithOverwriteProxyTargetUrl} from '../../../src/backend/utils/app-enhancement-utils';

describe('app-enhancement-utils', () => {

    it('considers the order property of the plugin', async () => {
        const pluginRegistry: any = {
            portalAppEnhancements: [{
                name: '1',
                order: 100,
                plugin: {
                    applyTo: () => true,
                    overwriteProxyTargetUrl: () => {},
                }
            }, {
                name: '2',
                order: 200,
                plugin: {
                    applyTo: () => true,
                }
            }, {
                name: '3',
                order: 10,
                plugin: {
                    applyTo: () => true,
                    overwriteProxyTargetUrl: () => {},
                }
            }]
        };

        const plugin = getEnhancementPluginWithOverwriteProxyTargetUrl('Portal App 1', pluginRegistry);

        expect(plugin).toBeTruthy();
        expect(plugin!.name).toBe('3');
    });

});
