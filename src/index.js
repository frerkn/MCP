// 麦当劳 + 瑞幸 MCP 通用 CORS 代理
// 关键: 透传所有 header (User-Agent / Accept-Encoding 等), mcd.cn 看缺这些就软拒绝

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id, WWW-Authenticate, Content-Type, Content-Length',
    'Access-Control-Max-Age': '86400',
};

const BLOCKED = new Set([
    'host', 'connection', 'content-length', 'transfer-encoding', 'upgrade',
    'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor',
    'x-forwarded-proto', 'x-forwarded-for', 'x-real-ip',
]);

export default {
    async fetch(request) {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }

        const url = new URL(request.url);
        const target = url.searchParams.get('target');
        if (!target) {
            return new Response(JSON.stringify({ error: '缺 ?target= 参数' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
            });
        }

        const fwdHeaders = new Headers();
        for (const [name, value] of request.headers.entries()) {
            if (!BLOCKED.has(name.toLowerCase())) fwdHeaders.set(name, value);
        }

        let upstream;
        try {
            upstream = await fetch(target, {
                method: request.method,
                headers: fwdHeaders,
                body: (request.method === 'GET' || request.method === 'HEAD') ? undefined : request.body,
            });
        } catch (e) {
            return new Response(JSON.stringify({ error: e.message }), {
                status: 502,
                headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
            });
        }

        const respHeaders = new Headers(CORS_HEADERS);
        for (const name of ['content-type', 'mcp-session-id', 'www-authenticate', 'cache-control']) {
            const v = upstream.headers.get(name);
            if (v) respHeaders.set(name, v);
        }
        return new Response(upstream.body, { status: upstream.status, headers: respHeaders });
    },
};
