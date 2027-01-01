import {htmlUtils} from '@mashroom/mashroom-utils';

import type {MashroomPortalAppErrorRenderModel} from '../../../type-definitions';

export default ({errorMessage, messages, title}: MashroomPortalAppErrorRenderModel) => {
    let errorHtml;
    if (errorMessage) {
        errorHtml = htmlUtils.escapeHtml(errorMessage);
    } else {
        // The message itself is part of the server config and can contain HTML
        const rawMessage = messages('portalAppLoadingFailed') || 'Portal app ${name} is temporarily not available';
        errorHtml = rawMessage.replace('${name}', () => htmlUtils.escapeHtml(title));
    }
    return `
        <div class="mashroom-portal-app-loading-error">
            <span>${errorHtml}</span>
        </div>
    `;
};
