
import ipFilter from 'ip-filter';

import type {IncomingMessage} from 'http';
import type {Request} from 'express';

const IPV4_MAPPED_IPV6_PREFIX = /^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i;

/*
 * Never evaluate HTTP headers such as X-Forwarded-For here, because clients can set them to arbitrary values.
 * In Express requests request.ip already considers the forwarded headers according to the "trust proxy" setting.
 */
export const getClientIP = (request: Request | IncomingMessage): string | null => {
    const ip = ('ip' in request && request.ip) || request.socket?.remoteAddress;
    // On dual-stack sockets IPv4 addresses are mapped (e.g. ::ffff:127.0.0.1)
    return ip ? ip.replace(IPV4_MAPPED_IPV6_PREFIX, '') : null;
};

export const clientIPMatch = (request: Request | IncomingMessage, patterns: string | Array<string>): boolean => {
    const clientIp = getClientIP(request);
    return !!clientIp && !!ipFilter(clientIp, patterns);
};
