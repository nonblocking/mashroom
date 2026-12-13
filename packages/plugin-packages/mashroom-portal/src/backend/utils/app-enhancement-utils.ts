import type {MashroomPortalPluginRegistry} from '../../../type-definitions/internal';
import type {MashroomPortalAppEnhancement, MashroomPortalAppEnhancementPlugin} from '../../../type-definitions';

type MashroomPortalAppEnhancementWithPlugin = MashroomPortalAppEnhancement & {
    readonly plugin: MashroomPortalAppEnhancementPlugin;
}

const getSortedPortalAppEnhancementPlugins = (pluginRegistry: MashroomPortalPluginRegistry, portalAppName: string): Array<MashroomPortalAppEnhancementWithPlugin> => {
  return pluginRegistry.portalAppEnhancements
      .filter((p) => !!p.plugin && (!p.plugin.applyTo || p.plugin.applyTo(portalAppName)))
      .toSorted((p1, p2) => p1.order - p2.order)
      .map((p) => p as MashroomPortalAppEnhancementWithPlugin);
};

export const getEnhancementPluginsWithEnhancePortalAppSetup = (portalAppName: string, pluginRegistry: MashroomPortalPluginRegistry): Array<MashroomPortalAppEnhancementWithPlugin> => {
    return getSortedPortalAppEnhancementPlugins(pluginRegistry, portalAppName)
        .filter((p) => p.plugin!.enhancePortalAppSetup) ?? null;
};

export const getEnhancementPluginWithOverwriteProxyTargetUrl = (portalAppName: string, pluginRegistry: MashroomPortalPluginRegistry): MashroomPortalAppEnhancementWithPlugin | null => {
    return getSortedPortalAppEnhancementPlugins(pluginRegistry, portalAppName)
        .find((p) => p.plugin!.overwriteProxyTargetUrl) ?? null;
};

export const getEnhancementPluginWithAddProxyRequestHeaders = (portalAppName: string, pluginRegistry: MashroomPortalPluginRegistry): MashroomPortalAppEnhancementWithPlugin | null => {
    return getSortedPortalAppEnhancementPlugins(pluginRegistry, portalAppName)
        .find((p) => p.plugin!.addProxyRequestHeaders) ?? null;
};

export const getEnhancementPluginWithAddSSRRouteRequestHeaders = (portalAppName: string, pluginRegistry: MashroomPortalPluginRegistry): MashroomPortalAppEnhancementWithPlugin | null => {
    return getSortedPortalAppEnhancementPlugins(pluginRegistry, portalAppName)
        .find((p) => p.plugin!.addSSRRouteRequestHeaders) ?? null;
};

export const getEnhancementPluginWithDetermineRolePermissions = (portalAppName: string, pluginRegistry: MashroomPortalPluginRegistry): MashroomPortalAppEnhancementWithPlugin | null => {
    return getSortedPortalAppEnhancementPlugins(pluginRegistry, portalAppName)
        .find((p) => p.plugin!.determineRolePermissions) ?? null;
};

export const getEnhancementPluginWithRewriteImportMap = (portalAppName: string, pluginRegistry: MashroomPortalPluginRegistry): MashroomPortalAppEnhancementWithPlugin | null => {
    return getSortedPortalAppEnhancementPlugins(pluginRegistry, portalAppName)
        .find((p) => p.plugin!.rewriteImportMap) ?? null;
};
