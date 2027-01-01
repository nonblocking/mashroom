
import {setCallbackConfiguration, setClientConfiguration} from '../callback/mashroom-openid-connect-callback-route';
import MashroomOpenIDConnectSecurityProvider from './MashroomOpenIDConnectSecurityProvider';
import type {CallbackConfiguration, ClientConfiguration} from '../../type-definitions';
import type {MashroomSecurityProviderPluginBootstrapFunction} from '@mashroom/mashroom-security/type-definitions';

const bootstrap: MashroomSecurityProviderPluginBootstrapFunction = async (pluginName, pluginConfig) => {
    const {
        mode,
        issuerDiscoveryUrl,
        issuerMetadata,
        scope,
        clientId,
        clientSecret,
        redirectUrl,
        extraAuthParams,
        extraDataMapping,
        usePKCE,
        rolesClaimName,
        adminRoles,
        httpRequestTimeoutMs,
    } = pluginConfig;

    const clientConfiguration: ClientConfiguration = {
        mode,
        issuerDiscoveryUrl,
        issuerMetadata,
        clientId,
        clientSecret,
        redirectUrl,
        httpRequestTimeoutMs,
        usePKCE,
    };

    const callbackConfiguration: CallbackConfiguration = {
        rolesClaimName,
        adminRoles,
        extraDataMapping,
    };

    setCallbackConfiguration(callbackConfiguration);

    setClientConfiguration(clientConfiguration);

    return new MashroomOpenIDConnectSecurityProvider(clientConfiguration, scope, extraAuthParams, callbackConfiguration);
};

export default bootstrap;
