import type {IDToken, UserInfoResponse} from 'openid-client';

const ROLE_ADMINISTRATOR = 'Administrator';

/*
 * Get the roles from the user info or the ID Token claims.
 * Returns undefined if none of them contains the roles claim.
 */
export default (
    claims: IDToken | undefined | null,
    userInfo: UserInfoResponse | undefined | null,
    rolesClaimName: string | undefined | null,
    adminRoles: Array<string> = [],
): Array<string> | undefined => {
    if (!rolesClaimName) {
        return undefined;
    }
    const roles = [userInfo?.[rolesClaimName], claims?.[rolesClaimName]].find((r) => Array.isArray(r)) as Array<string> | undefined;
    return roles?.concat(roles.some((r) => adminRoles.includes(r)) ? [ROLE_ADMINISTRATOR] : []);
};
