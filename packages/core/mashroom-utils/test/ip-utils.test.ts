
import {once} from 'events';
import express from 'express';
import {getClientIP, clientIPMatch} from '../src/ip-utils';

import type {AddressInfo} from 'net';

describe('ip-utils.getClientIP', () => {

    it('resolves the IP address', () => {
        const req: any = {
           ip: '1.2.3.4',
        };

        const clientIP = getClientIP(req);

        expect(clientIP).toBeTruthy();
        expect(clientIP).toBe('1.2.3.4');
    });

});

describe('ip-utils.getClientIP with untrusted headers', () => {

    const spoofedHeaders = {
        'x-client-ip': '10.0.0.1',
        'x-forwarded-for': '10.0.0.1',
        'x-real-ip': '10.0.0.1',
        'cf-connecting-ip': '10.0.0.1',
        forwarded: 'for=10.0.0.1',
    };

    const requestIPFromServer = async (trustProxy: boolean | number, headers: Record<string, string>): Promise<string> => {
        const app = express();
        app.set('trust proxy', trustProxy);
        app.get('/', (req, res) => {
            res.json({ip: getClientIP(req)});
        });
        const server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        try {
            const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, {headers});
            return ((await response.json()) as any).ip;
        } finally {
            server.close();
        }
    };

    it('ignores all headers if no proxy is trusted', async () => {
        expect(await requestIPFromServer(false, spoofedHeaders)).toBe('127.0.0.1');
    });

    it('only considers the entry in x-forwarded-for added by the trusted proxy', async () => {
        expect(await requestIPFromServer(1, {...spoofedHeaders, 'x-forwarded-for': '10.0.0.1, 9.9.9.9'})).toBe('9.9.9.9');
    });

    it('uses the socket address for raw requests', () => {
        const req: any = {
            headers: spoofedHeaders,
            socket: {
                remoteAddress: '9.9.9.9',
            },
        };
        expect(getClientIP(req)).toBe('9.9.9.9');
        expect(clientIPMatch(req, '10.**')).toBe(false);
    });

    it('converts IPv4 addresses mapped to IPv6', () => {
        const req: any = {
            ip: '::ffff:9.9.9.9',
        };
        expect(getClientIP(req)).toBe('9.9.9.9');
        expect(clientIPMatch(req, '9.**')).toBe(true);
    });

    it('returns null if the address is unknown', () => {
        const req: any = {};
        expect(getClientIP(req)).toBeNull();
    });

});

describe('ip-utils.clientIPMatch', () => {

    it('matches ipv4 addresses', () => {
        const req: any = {
            ip: '1.2.3.4',
        };

        expect(clientIPMatch(req, '1.2.3.4')).toBe(true);
        expect(clientIPMatch(req, '1.2.3.5')).toBe(false);
        expect(clientIPMatch(req, '1.2.3.?')).toBe(true);
        expect(clientIPMatch(req, '1.2.3.*')).toBe(true);
        expect(clientIPMatch(req, '1.**')).toBe(true);
        expect(clientIPMatch(req, '2.**')).toBe(false);
        expect(clientIPMatch(req, ['1.2.3.4', '1.2.3.5'])).toBe(true);
    });

    it('matches ipv6 addresses', () => {
        const req: any = {
            ip: '2001:0db8:85a3:08d3:1319:8a2e:0370:7344',
        };

        expect(clientIPMatch(req, '2001:0db8:85a3:08d3:1319:8a2e:0370:7344')).toBe(true);
        expect(clientIPMatch(req, '2001:0db8:85a3:08d3:1318:8a2e:0370:7344')).toBe(false);
        expect(clientIPMatch(req, '2001:0db8:85a3:08d3:1319:*:*:7344')).toBe(true);
        expect(clientIPMatch(req, '2001:0db8:**')).toBe(true);
    });

});

