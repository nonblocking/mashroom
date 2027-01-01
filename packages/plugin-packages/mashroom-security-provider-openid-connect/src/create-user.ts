import {randomUUID} from 'crypto';
import determineRoles from './determine-roles';

import type {MashroomLogger} from '@mashroom/mashroom/type-definitions';
import type {IDToken, UserInfoResponse} from 'openid-client';
import type {MashroomSecurityUser} from '@mashroom/mashroom-security/type-definitions';

export default (
    claims: IDToken | undefined,
    userInfo: UserInfoResponse | undefined | null,
    rolesClaimName: string | undefined | null,
    adminRoles: Array<string> = [],
    extraDataMapping: Record<string, string> | undefined | null,
    logger: MashroomLogger,
): MashroomSecurityUser => {
    // The user data can be part of the ID Token (claims object) or the userInfo object. In OAuth2 mode there are no claims.
    let username = (userInfo && (userInfo.preferred_username || userInfo.sub || userInfo.email)) ||
        claims?.preferred_username as string | undefined || claims?.sub || claims?.email as string | undefined;
    if (!username) {
        // The username must be unique, otherwise all these users would share the same identity
        username = `unknown-${randomUUID()}`;
        logger.warn(`User is authenticated but no claims or user info available! Using generated username: ${username}`);
    }

    let extraData: any = null;
    if (extraDataMapping) {
        extraData = {};
        Object.keys(extraDataMapping).forEach((extraDataPropName) => {
            const claimName = extraDataMapping[extraDataPropName];
            extraData[extraDataPropName] = userInfo?.[claimName] || claims?.[claimName] || null;
        });
    }

    return {
        username,
        displayName: (userInfo ? userInfo.name : claims?.name as string | undefined) || username,
        email: userInfo ? userInfo.email : claims?.email as string | undefined,
        pictureUrl: userInfo ? userInfo.picture : null,
        extraData,
        roles: determineRoles(claims, userInfo, rolesClaimName, adminRoles) ?? [],
        secrets: null,
    };
};
