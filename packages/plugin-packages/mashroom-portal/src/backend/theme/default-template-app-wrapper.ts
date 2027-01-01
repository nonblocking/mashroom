import {htmlUtils} from '@mashroom/mashroom-utils';

import type {MashroomPortalAppWrapperRenderModel} from '../../../type-definitions';

const {escapeHtml} = htmlUtils;

export default ({appId, pluginName, safePluginName, title, appSSRHtml}: MashroomPortalAppWrapperRenderModel) => (`
    <div data-mr-app-id="${escapeHtml(appId)}" data-mr-app-name="${escapeHtml(pluginName)}" class="mashroom-portal-app-wrapper portal-app-${escapeHtml(safePluginName)}">
        <div class="mashroom-portal-app-header">
            <div data-mr-app-content="title" class="mashroom-portal-app-header-title">${escapeHtml(title)}</div>
        </div>
        <div data-mr-app-content="app" class="mashroom-portal-app-host">
           ${appSSRHtml ? appSSRHtml : '<div class="mashroom-portal-app-loading"><span/></div>'}
        </div>
    </div>
`);
