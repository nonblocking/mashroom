
import fs from 'fs';
import path from 'path';
import {ipUtils, configFileUtils} from '@mashroom/mashroom-utils';

import type {Request} from 'express';
import type {MashroomLogger, MashroomLoggerFactory} from '@mashroom/mashroom/type-definitions';
import type {MashroomSecurityRoles, MashroomSecurityUser,} from '../../type-definitions';
import type {
    HttpMethod,
    MashroomSecurityACLChecker as MashroomSecurityACLCheckerType,
    MashroomSecurityACLHTTPMethods,
    MashroomSecurityACLPermission,
    MashroomSecurityACLPermissionRuleComplex,
    MashroomSecurityACLPermissionRules,
} from '../../type-definitions/internal';

type ACLPathRuleRegexp = {
    regexp: RegExp;
    pathRule: MashroomSecurityACLHTTPMethods;
}

export default class MashroomSecurityACLChecker implements MashroomSecurityACLCheckerType {

    private _pathRuleList: Array<ACLPathRuleRegexp> | undefined | null;
    private _aclPath: string;

    constructor(aclPath: string, serverRootFolder: string, loggerFactory: MashroomLoggerFactory) {
        this._aclPath = aclPath;
        if (!path.isAbsolute(this._aclPath)) {
            this._aclPath = path.resolve(serverRootFolder, this._aclPath);
        }
        this._pathRuleList = null;
        const logger = loggerFactory('mashroom.security.acl');
        logger.info(`Configured ACL definition: ${this._aclPath}`);
    }

    async allowed(req: Request, user: MashroomSecurityUser | undefined | null): Promise<boolean> {
        const logger: MashroomLogger = req.pluginContext.loggerFactory('mashroom.security.acl');

        const path = req.path;
        const method = req.method as HttpMethod;
        const username = user ? user.username : 'anonymous';
        const clientIP = ipUtils.getClientIP(req);

        logger.debug(`ACL check: url: ${path}, method: ${method}, clientIP: ${clientIP},  user: ${username}`);

        const pathRuleList = await this._getPathRuleList(logger);
        if (pathRuleList.length === 0) {
            return true;
        }

        const effectivePaths = this._getEffectivePaths(path);
        if (!effectivePaths) {
            logger.warn(`ACL check: Access denied because of malformed or ambiguous path: '${path}'`);
            return false;
        }

        const allowed = effectivePaths.every((effectivePath) => {
            const matchingRule = pathRuleList.find((r) => r.regexp.test(effectivePath));
            return !matchingRule || this._checkAllowed(matchingRule.pathRule, method, user, req);
        });
        if (!allowed) {
            logger.debug(`ACL check: Access denied for user '${username}' at url '${path}' with method: '${method}'`);
        }
        return allowed;
    }

    /*
     * Get the decoded path(s) that need to be checked, or null if the path is malformed.
     * Encoded slashes are ambiguous: Express treats them as part of a segment, but backends might treat them as separator.
     * So, in that case both variants are returned and both must be permitted.
     */
    private _getEffectivePaths(path: string): Array<string> | null {
        let decodedPath;
        let decodedPathKeepSlashes;
        try {
            decodedPath = decodeURIComponent(path);
            decodedPathKeepSlashes = path.split(/%2f/i).map((part) => decodeURIComponent(part)).join('%2F');
        } catch {
            return null;
        }
        // Browsers resolve dot segments, so they only occur in manipulated requests
        if (decodedPath.split(/[/\\]/).some((segment) => segment === '.' || segment === '..')) {
            return null;
        }
        return [...new Set([decodedPathKeepSlashes, decodedPath].map((p) => this._normalizeSlashes(p)))];
    }

    private _normalizeSlashes(path: string): string {
        return path.replace(/\/{2,}/g, '/').replace(/\/$/, '');
    }

    private _checkAllowed(httpMethods: MashroomSecurityACLHTTPMethods, method: HttpMethod, user: MashroomSecurityUser | undefined | null, req: Request): boolean {
        let permission: MashroomSecurityACLPermission = httpMethods[method];
        if (!permission) {
            permission = httpMethods['*'];
        }
        if (!permission) {
            return false;
        }

        const allowMatch = this._checkRulesMatch(user, permission.allow, req);
        const denyMatch = this._checkRulesMatch(user, permission.deny, req);

        return allowMatch && !denyMatch;
    }

    private _checkRulesMatch(user: MashroomSecurityUser | undefined | null, rules: MashroomSecurityACLPermissionRules | undefined | null, req: Request): boolean {
        if (!rules) {
            return false;
        }
        if (typeof (rules) === 'string' && rules === 'any') {
            return true;
        }
        if (Array.isArray(rules) && user) {
            const roles: MashroomSecurityRoles = rules;
            return roles.some((r) => user.roles.find((ur) => ur === r));
        }
        if ('roles' in rules || 'ips' in rules) {
            const complexRules = rules as MashroomSecurityACLPermissionRuleComplex;
            const roleMatch = user && complexRules.roles && Array.isArray(complexRules.roles) && complexRules.roles.some((r) => user.roles.find((ur) => ur === r));
            const ipMatch = complexRules.ips && Array.isArray(complexRules.ips) && ipUtils.clientIPMatch(req, complexRules.ips);
            return !!(roleMatch || ipMatch);
        }
        return false;
    }

    private async _getPathRuleList(logger: MashroomLogger): Promise<Array<ACLPathRuleRegexp>> {
        if (this._pathRuleList) {
            return this._pathRuleList;
        }

        if (fs.existsSync(this._aclPath)) {
            const pathRuleList = [];

            const acl = await configFileUtils.loadConfigFile(this._aclPath);
            for (const pathPattern in acl) {
                if (pathPattern in acl && !pathPattern.startsWith('$')) {
                    const pathRule = acl[pathPattern];
                    if (pathPattern.startsWith('/')) {
                        const regexp = this._pathToRegExp(pathPattern);
                        pathRuleList.push({
                            pathRule,
                            regexp,
                        });
                    } else {
                        logger.error('Ignoring invalid path pattern: ', pathPattern);
                    }
                }
            }
            this._pathRuleList = pathRuleList;
        } else {
            logger.warn(`No ACL definition found: ${this._aclPath}. Disabling path based security.`);
        }

        return this._pathRuleList || [];
    }

    private _pathToRegExp(pathPattern: string): RegExp {
        let normalizedPattern = pathPattern;
        try {
            // Request paths are decoded as well
            normalizedPattern = decodeURIComponent(pathPattern);
        } catch {
            // Not encoded, use as is
        }
        const pattern = this._normalizeSlashes(normalizedPattern).replace(/\/\*\*|\*\*|\*|[\\^$.+?()[\]{}|/]/g, (token) => {
            switch (token) {
                case '/**':
                    return '(\\/.*)?';
                case '**':
                    return '.*';
                case '*':
                    return '[^/]*';
                default:
                    return `\\${token}`;
            }
        });
        // s: The decoded path could contain line breaks
        return new RegExp(`^${pattern}$`, 'is');
    }
}
