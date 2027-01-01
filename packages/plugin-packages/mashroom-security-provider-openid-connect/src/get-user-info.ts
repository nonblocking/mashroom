import {fetchUserInfo, skipSubjectCheck} from 'openid-client';

import type {Configuration, UserInfoResponse} from 'openid-client';

/*
 * Returns null if the issuer has no userinfo_endpoint, throws an error if the request fails or the user info belongs to a different subject.
 * The subject is only unknown if there is no ID Token (OAuth2).
 */
export default async (config: Configuration, accessToken: string, expectedSubject: string | undefined): Promise<UserInfoResponse | null> => {
    if (!config.serverMetadata().userinfo_endpoint) {
        return null;
    }
    return fetchUserInfo(config, accessToken, expectedSubject ?? skipSubjectCheck);
};
