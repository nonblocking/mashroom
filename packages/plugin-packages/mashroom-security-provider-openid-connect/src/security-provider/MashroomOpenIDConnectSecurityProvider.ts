
import { buildAuthorizationUrl, randomPKCECodeVerifier, calculatePKCECodeChallenge, randomState, randomNonce, refreshTokenGrant, buildEndSessionUrl} from 'openid-client';
import toTokenSet from '../to-token-set';
import saveSession from '../save-session';
import {OICD_AUTH_DATA_SESSION_KEY, OICD_REQUEST_DATA_SESSION_KEY_PREFIX, OICD_USER_SESSION_KEY} from '../constants';
import determineConfiguration from '../determine-configuration';
import determineRoles from '../determine-roles';
import getUserInfo from '../get-user-info';

import type {Configuration, IDToken} from 'openid-client';
import type {Request, Response} from 'express';
import type {MashroomLogger} from '@mashroom/mashroom/type-definitions';
import type {
    MashroomSecurityAuthenticationResult,
    MashroomSecurityLoginResult,
    MashroomSecurityProvider,
    MashroomSecurityUser,
} from '@mashroom/mashroom-security/type-definitions';
import type {CallbackConfiguration, ClientConfiguration, OpenIDConnectAuthData, OpenIDConnectAuthRequestData} from '../../type-definitions';

export default class MashroomOpenIDConnectSecurityProvider implements MashroomSecurityProvider {

    constructor(private _clientConfiguration: ClientConfiguration, private _scope: string, private _extraAuthParams: any = {},
                private _callbackConfiguration?: CallbackConfiguration) {
    }

    async canAuthenticateWithoutUserInteraction(): Promise<boolean> {
        return false;
    }

    async authenticate(request: Request, response: Response, authenticationHints: any = {}): Promise<MashroomSecurityAuthenticationResult> {
        const {loggerFactory, serverInfo: { devMode }} = request.pluginContext;
        const logger = loggerFactory('mashroom.security.provider.openid.connect');
        const {originalUrl} = request;

        logger.debug('Starting new OpenID Connect authentication flow');

        const openIdClientConfig = await determineConfiguration(this._clientConfiguration, devMode, logger);
        if (!openIdClientConfig) {
            return {
                status: 'error',
            };
        }

        const serverMetadata = openIdClientConfig.serverMetadata();

        const authReqData: OpenIDConnectAuthRequestData = {
            state: randomState(),
            backUrl: originalUrl,
        };

        const authorizationParameters: Record<string, string> = {
            redirect_uri: this._clientConfiguration.redirectUrl,
            scope: this._scope,
            state: authReqData.state,
            ...this._extraAuthParams,
            ...authenticationHints,
        };

        // Only possible if we get an ID Token
        if (this._clientConfiguration.mode !== 'OAuth2' && authorizationParameters.scope.split(' ').includes('openid')) {
            authReqData.nonce = randomNonce();
            authorizationParameters.nonce = authReqData.nonce;
        }

        let code_challenge = undefined;
        let code_challenge_method = undefined;
        if (this._clientConfiguration.usePKCE) {
            const code_verifier = randomPKCECodeVerifier();
            authReqData.codeVerifier = code_verifier;
            if (!serverMetadata.code_challenge_methods_supported || serverMetadata.code_challenge_methods_supported.includes('S256')) {
                logger.debug('Using PKCE code challenge method: S256');
                code_challenge = await calculatePKCECodeChallenge(code_verifier);
                code_challenge_method = 'S256';
                authorizationParameters.code_challenge = code_challenge;
                authorizationParameters.code_challenge_method = code_challenge_method;
            } else {
                logger.debug('Using PKCE code challenge method: plain');
                authorizationParameters.code_challenge = code_verifier;
            }
        }

        const requestDataKey = `${OICD_REQUEST_DATA_SESSION_KEY_PREFIX}${authReqData.state}`;
        request.session[requestDataKey] = authReqData;

        // Make sure the session is in the store because the IDP could redirect back very quickly
        await saveSession(request, logger);

        const authorizationUrl = buildAuthorizationUrl(openIdClientConfig, authorizationParameters);
        logger.debug('Redirecting to:', authorizationUrl);

        response.redirect(authorizationUrl.toString());

        return {
            status: 'deferred',
        };
    }

    async checkAuthentication(request: Request): Promise<void> {
        const {loggerFactory, serverInfo: { devMode }} = request.pluginContext;
        const logger = loggerFactory('mashroom.security.provider.openid.connect');

        let user = this.getUser(request);
        const authData: OpenIDConnectAuthData | undefined = request.session[OICD_AUTH_DATA_SESSION_KEY];
        if (!authData) {
            return;
        }

        if (!this.shouldRefreshToken(authData)) {
            return;
        }

        const refreshToken = authData.tokenSet.refresh_token;
        if (!refreshToken) {
            logger.warn(`No refresh token given. Authentication will expire at ${new Date((authData.tokenSet.expires_at || 0) * 1000)} and cannot be extended`);
            return;
        }

        try {
            const openIdClientConfig = await determineConfiguration(this._clientConfiguration, devMode, logger);
            if (!openIdClientConfig) {
                return;
            }

            const refreshResponse = await refreshTokenGrant(openIdClientConfig, refreshToken);
            const claims = refreshResponse.claims();
            const currentIdToken = authData.tokenSet.id_token;
            const currentSubject = this._getSubject(currentIdToken);
            if (claims && currentSubject && claims.sub !== currentSubject) {
                throw new Error('The refreshed ID Token belongs to a different subject');
            }

            authData.lastTokenCheck = Date.now();
            authData.tokenSet = {
                ...toTokenSet(refreshResponse, logger),
                // The ID Token is optional in refresh responses
                id_token: refreshResponse.id_token ?? currentIdToken,
            };
            if (!authData.tokenSet.refresh_token) {
                // Keep refresh token
                authData.tokenSet.refresh_token = refreshToken;
            }
            request.session[OICD_AUTH_DATA_SESSION_KEY] = authData;

            await this._refreshRoles(request, openIdClientConfig, refreshResponse.access_token, claims, claims?.sub ?? currentSubject, logger);

            // Make sure the session so subsequent request don't trigger a new refresh
            await saveSession(request, logger);

            user = this.getUser(request);
            logger.debug(`Token refreshed for user ${user?.username}. Valid until: ${new Date((authData.tokenSet.expires_at || 0) * 1000)}. Claims:`);

        } catch (e) {
            logger.info(`Refreshing token failed. Signing out user: ${user?.username}`, e);
            delete request.session[OICD_AUTH_DATA_SESSION_KEY];
        }
    }

    getAuthenticationExpiration(request: Request): number | null | undefined {
        const authData: OpenIDConnectAuthData | undefined = request.session[OICD_AUTH_DATA_SESSION_KEY];
        if (authData?.tokenSet.expires_at) {
            return authData.tokenSet.expires_at * 1000;
        }

        return undefined;
    }

    async revokeAuthentication(request: Request): Promise<void> {
        const {loggerFactory, serverInfo: { devMode }} = request.pluginContext;
        const logger = loggerFactory('mashroom.security.provider.openid.connect');

        const authData: OpenIDConnectAuthData | undefined = request.session[OICD_AUTH_DATA_SESSION_KEY];

        // Always sign out locally, even if the identity provider is not available
        delete request.session[OICD_USER_SESSION_KEY];
        delete request.session[OICD_AUTH_DATA_SESSION_KEY];

        if (!authData?.tokenSet) {
            return;
        }
        const openIdClientConfig = await determineConfiguration(this._clientConfiguration, devMode, logger);
        if (!openIdClientConfig) {
            logger.warn('Identity provider session could not be revoked because the configuration is not available');
            return;
        }

        const abortController = new AbortController();
        const abortTimeout = setTimeout(() => abortController.abort(), this._clientConfiguration.httpRequestTimeoutMs);
        try {
            logger.debug('Revoking identity provider session');
            const endSessionUrl = buildEndSessionUrl(openIdClientConfig, {
                id_token_hint: authData.tokenSet.id_token ?? '',
            });
            await fetch(endSessionUrl, {
                signal: abortController.signal,
            });
        } catch (e) {
            logger.error('Revoking identity provider session failed!', e);
        } finally {
            clearTimeout(abortTimeout);
        }
    }

    async login(): Promise<MashroomSecurityLoginResult> {
        return {
            success: false,
            failureReason: 'Login not supported'
        };
    }

    getUser(request: Request): MashroomSecurityUser | null {
        if (!request.session) {
            return null;
        }
        const user: MashroomSecurityUser | undefined = request.session[OICD_USER_SESSION_KEY];
        const authData: OpenIDConnectAuthData | undefined = request.session[OICD_AUTH_DATA_SESSION_KEY];

        if (!user || !authData || !authData.tokenSet) {
            return null;
        }

        if (authData.tokenSet.expires_at && authData.tokenSet.expires_at * 1000 < Date.now()) {
            return null;
        }

        return {
            ...user,
            secrets: {
                accessToken: authData.tokenSet.access_token,
                idToken: authData.tokenSet.id_token,
            },
        };
    }

    /*
     * Update the roles of the current user, because they could have been changed in the identity provider.
     * The current roles are kept if the new ones cannot be determined reliably.
     */
    private async _refreshRoles(request: Request, openIdClientConfig: Configuration, accessToken: string, claims: IDToken | undefined,
                                subject: string | undefined, logger: MashroomLogger): Promise<void> {
        const user: MashroomSecurityUser | undefined = request.session[OICD_USER_SESSION_KEY];
        if (!user || !this._callbackConfiguration?.rolesClaimName) {
            return;
        }
        const {rolesClaimName, adminRoles} = this._callbackConfiguration;

        let userInfo;
        let userInfoFailed = false;
        try {
            userInfo = await getUserInfo(openIdClientConfig, accessToken, subject);
        } catch (e) {
            logger.warn('Fetching user info failed', e);
            userInfoFailed = true;
        }

        let roles = determineRoles(claims, userInfo, rolesClaimName, adminRoles);
        if (!roles && claims && !userInfoFailed) {
            // Same sources as during login, so the user has no roles anymore
            roles = [];
        }
        if (roles) {
            request.session[OICD_USER_SESSION_KEY] = {
                ...user,
                roles,
            };
        } else {
            logger.debug(`Roles of user ${user.username} could not be refreshed, keeping the current ones`);
        }
    }

    private _getSubject(idToken: string | undefined): string | undefined {
        try {
            // No need to verify the token again, it comes from the session
            return idToken && JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf-8')).sub;
        } catch {
            // Encrypted
            return undefined;
        }
    }

    /*
     * We need to refresh the token periodically, otherwise the session would just expire after some time
     * To avoid too much load at the Identity Provider we do that only from time to time, when a third of the
     * expiration time (which is usually a few minutes) has elapsed
     */
    private shouldRefreshToken(authData: OpenIDConnectAuthData): boolean {
        const {lastTokenCheck, tokenSet: {expires_at} = {}} = authData;
        let checkPeriod;
        if (!expires_at) {
            // If the token doesn't expire, check it every 30sec
            checkPeriod = 30000;
        } else {
            checkPeriod = (expires_at * 1000 - lastTokenCheck) / 3;
        }

        return Date.now() - lastTokenCheck > checkPeriod;
    }
}
