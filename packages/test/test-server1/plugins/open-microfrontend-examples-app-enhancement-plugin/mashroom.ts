import type {MashroomPlugins} from '@mashroom/mashroom-json-schemas/type-definitions';

const pluginDefinition: MashroomPlugins = {
    plugins: [
        {
            name: 'OpenMicrofrontends Examples App Enhancement Plugin',
            type: 'portal-app-enhancement',
            bootstrap: './appEnhancementPlugin.ts',
        },
    ]
}

export default pluginDefinition;
