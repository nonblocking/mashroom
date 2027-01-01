import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';
import serverInfo from './tools/server-info';
import listRegisteredPortalApps from './tools/apps/list-registered-portal-apps';
import registerRemotePortalApp from './tools/apps/register-remote-portal-app';
import unregisterRemotePortalApp from './tools/apps/unregister-remote-portal-app';
import addPortalAppToPage from './tools/apps/add-portal-app-to-page';
import removePortalAppFromPage from './tools/apps/remove-portal-app-from-page';
import movePortalAppOnPage from './tools/apps/move-portal-app-on-page';
import listPortalLayouts from './tools/layouts/list-portal-layouts';
import getPortalLayoutTemplate from './tools/layouts/get-portal-layout-template';
import addPortalPage from './tools/pages/add-portal-page';
import deletePortalPage from './tools/pages/delete-portal-page';
import portalPageDetails from './tools/pages/get-portal-page-details';
import listPortalPages from './tools/pages/list-portal-pages';
import updatePortalPage from './tools/pages/update-portal-page';
import addPortalSite from './tools/sites/add-portal-site';
import deletePortalSite from './tools/sites/delete-portal-site';
import listPortalSites from './tools/sites/list-portal-sites';
import updatePortalSite from './tools/sites/update-portal-site';
import listPortalThemes from './tools/themes/list-portal-themes';
import type {Request} from 'express';

export default (req: Request) => {

    const server = new McpServer(
        {
            name: 'mashroom-mcp-server',
            version: '1.0.0',
            websiteUrl: 'https://www.mashroom-server.com',
        },
        {
            capabilities: {
                logging: {},
            },
        }
    );

    server.registerTool(
        'server-info',
        {
            title: 'Mashroom Server Info Tool',
            description: 'Mashroom Server info such as version and default language',
            inputSchema: {
            }
        },
        serverInfo(req.pluginContext),
    );

    server.registerTool(
        'list-portal-sites',
        {
            title: 'List Portal Sites Tool',
            description: 'List all sites configured in Mashroom Portal',
            inputSchema: {
            }
        },
        listPortalSites(req),
    );

    server.registerTool(
        'add-portal-site',
        {
            title: 'Add New Portal Site Tool',
            description: 'Add a new Site with an empty home Page to the Mashroom Portal',
            inputSchema: {
                siteId: z.string().optional().describe('A desired Site ID (optional)'),
                title: z.string().describe('The Site title'),
                titleTranslations: z.record(z.string(), z.string()).optional().describe('The Site title translations (languageCode: title) (optional)'),
                path: z.string().describe('The Site path. Must start with a slash, must not contain any other slash and must be unique.'),
                defaultLayout: z.string().optional().describe('The Site default layout. Layout name as returned by list-portal-layouts (optional)'),
                defaultTheme: z.string().optional().describe('The Site default theme. Theme name as returned by list-portal-themes (optional)'),
            }
        },
        addPortalSite(req),
    );

    server.registerTool(
        'update-portal-site',
        {
            title: 'Update Portal Site Tool',
            description: 'Update Portal Site properties',
            inputSchema: {
                siteId: z.string().describe('The Site ID'),
                newTitle: z.string().optional().describe('The new title (optional)'),
                newTitleTranslations: z.record(z.string(), z.string()).optional().describe('The new title translations (languageCode: title) (optional)'),
                newPath: z.string().optional().describe('The new Site path (optional)'),
                newDefaultLayout: z.string().optional().describe('The new Site default layout. Layout name as returned by list-portal-layouts (optional)'),
                newDefaultTheme: z.string().optional().describe('The new Site default theme. Theme name as returned by list-portal-themes (optional)'),
            }
        },
        updatePortalSite(req),
    );

    server.registerTool(
        'delete-portal-site',
        {
            title: 'Delete Portal Site Tool',
            description: 'Deletes a Portal Site and all its Pages',
            inputSchema: {
                siteId: z.string().describe('The Site ID'),
            }
        },
        deletePortalSite(req),
    );

    server.registerTool(
        'list-portal-pages',
        {
            title: 'List Portal Pages Tool',
            description: 'List all configured pages in Mashroom Portal',
            inputSchema: {
                siteId: z.string().optional().describe('Filter pages by Site ID (optional)')
            }
        },
        listPortalPages(req),
    );

    server.registerTool(
        'portal-page-details',
        {
            title: 'Portal Page Details Tool',
            description: 'Details for a given Page',
            inputSchema: {
                pageId: z.string().describe('The Page ID')
            }
        },
        portalPageDetails(req),
    );

    server.registerTool(
        'add-portal-page',
        {
            title: 'Add New Portal Page Tool',
            description: 'Add a new Page to the Mashroom Portal',
            inputSchema: {
                siteId: z.string().describe('The Site ID'),
                pageId: z.string().optional().describe('A desired Page ID (optional)'),
                parentPageId: z.string().optional().describe('The ID of the parent Page (optional)'),
                insertAfterPageId: z.string().optional().describe('Insert the new Page behind the given Page ID (optional, default: insert at the beginning)'),
                title: z.string().describe('The Page title'),
                titleTranslations: z.record(z.string(), z.string()).optional().describe('The Page title translations (languageCode: title) (optional)'),
                description: z.string().optional().describe('The Page description (optional)'),
                hidden: z.boolean().optional().describe('Hide the Page in the navigation (optional)'),
                route: z.string().describe('The Page route. Must start with a slash.'),
                clientSideRouting: z.boolean().optional().describe('Enable client-side routing for this Page (optional)'),
                layout: z.string().optional().describe('The Page layout. Layout name as returned by list-portal-layouts (optional)'),
                theme: z.string().optional().describe('The Page theme. Theme name as returned by list-portal-themes (optional)'),
            }
        },
        addPortalPage(req),
    );

    server.registerTool(
        'update-portal-page',
        {
            title: 'Update Portal Page Tool',
            description: 'Update Portal Page properties',
            inputSchema: {
                pageId: z.string().describe('A Page ID'),
                newTitle: z.string().optional().describe('The new title (optional)'),
                newTitleTranslations: z.record(z.string(), z.string()).optional().describe('The new title translations (languageCode: title) (optional)'),
                newHidden: z.boolean().optional().describe('Hide the Page in the navigation (optional)'),
                newRoute: z.string().optional().describe('The new Page route (optional)'),
                newClientSideRouting: z.boolean().optional().describe('Enable client-side routing for this Page (optional)'),
                newLayout: z.string().optional().describe('The new Page layout. Layout name as returned by list-portal-layouts (optional)'),
                newTheme: z.string().optional().describe('The new Page theme. Theme name as returned by list-portal-themes (optional)'),
            }
        },
        updatePortalPage(req),
    );

    server.registerTool(
        'delete-portal-page',
        {
            title: 'Delete Portal Page Tool',
            description: 'Deletes a Portal Page and all its sub pages',
            inputSchema: {
                pageId: z.string().describe('A Page ID'),
            }
        },
        deletePortalPage(req),
    );

    server.registerTool(
        'list-portal-themes',
        {
            title: 'List Registered Portal Themes Tool',
            description: 'List all Themes currently registered in Mashroom Portal',
            inputSchema: {
            }
        },
        listPortalThemes(req),
    );

    server.registerTool(
        'list-portal-layouts',
        {
            title: 'List Registered Portal Layouts Tool',
            description: 'List all Layouts currently registered in Mashroom Portal',
            inputSchema: {
            }
        },
        listPortalLayouts(req),
    );

    server.registerTool(
        'get-portal-layout-template',
        {
            title: 'Get Portal Layout Template Tool',
            description: 'Get the HTML template for the given Portal Layout',
            inputSchema: {
                layoutName: z.string().describe('The Portal Layout name as returned by list-portal-layouts'),
            }
        },
        getPortalLayoutTemplate(req),
    );

    server.registerTool(
        'list-registered-portal-apps',
        {
            title: 'List Registered Portal Apps Tool',
            description: 'List all Apps currently registered in Mashroom Portal',
            inputSchema: {
            }
        },
        listRegisteredPortalApps(req),
    );

    server.registerTool(
        'register-remote-portal-app',
        {
            title: 'Register Remote Portal App Tool',
            description: 'Register a remote App running on some server with Mashroom Portal',
            inputSchema: {
                url: z.string().describe('The full URL of the remote App'),
                waitFor: z.number().optional().describe('Number of seconds to wait for a successful registration (optional, default: 20)'),
            }
        },
        registerRemotePortalApp(req),
    );

    server.registerTool(
        'unregister-remote-portal-app',
        {
            title: 'Unregister Remote Portal App Tool',
            description: 'Unregister a remote App registered with Mashroom Portal',
            inputSchema: {
                url: z.string().describe('The full URL of the remote App'),
            }
        },
        unregisterRemotePortalApp(req),
    );

    server.registerTool(
        'add-portal-app-to-page',
        {
            title: 'Add Portal App to Page Tool',
            description: 'Add an already registered App to a specific Page and area',
            inputSchema: {
                appName: z.string().describe('The App name'),
                pageId: z.string().describe('The Page ID'),
                areaId: z.string().describe('The Area ID'),
                position: z.number().optional().describe('The position within the Area (optional, default: 0)'),
                overrideAppConfig: z.object({}).optional().describe('Override the App config (optional)'),
            }
        },
        addPortalAppToPage(req),
    );

    server.registerTool(
        'remove-portal-app-from-page',
        {
            title: 'Remove Portal App from Page Tool',
            description: 'Remove an existing App instance from a Page',
            inputSchema: {
                appName: z.string().describe('The App name'),
                appInstanceId: z.string().describe('The App Instance ID'),
                pageId: z.string().describe('The Page ID'),
            }
        },
        removePortalAppFromPage(req),
    );

    server.registerTool(
        'move-portal-app-on-page',
        {
            title: 'Move Portal App on Page Tool',
            description: 'Move an existing App instance to a different area or position on a Page',
            inputSchema: {
                appName: z.string().describe('The App name'),
                appInstanceId: z.string().describe('The App Instance ID'),
                pageId: z.string().describe('The Page ID'),
                newAreaId: z.string().describe('The new Area ID'),
                newPosition: z.number().optional().describe('The new position within the Area (optional, default: 0)'),
            }
        },
        movePortalAppOnPage(req),
    );

    return server;
};

