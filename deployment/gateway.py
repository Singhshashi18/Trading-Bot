"""Public gateway with no password layer. Each caller's own API token is checked by the backend; private upstreams stay on loopback."""
import asyncio
import os
from aiohttp import web, ClientSession, ClientTimeout, WSMsgType

HOP = {'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailers', 'transfer-encoding', 'upgrade', 'content-length', 'host'}

async def proxy(request):
    api = request.path.startswith('/api/')
    target = ('http://127.0.0.1:20301' if api else 'http://127.0.0.1:20302') + request.rel_url.path_qs
    headers = {k: v for k, v in request.headers.items() if k.lower() not in HOP}
    async with ClientSession(timeout=ClientTimeout(total=60), auto_decompress=False) as client:
        if request.headers.get('Upgrade', '').lower() == 'websocket':
            requested = request.headers.get('Sec-WebSocket-Protocol', '')
            protocols = [p.strip() for p in requested.split(',') if p.strip()] if api else []
            async with client.ws_connect(target, protocols=protocols) as upstream:
                downstream = web.WebSocketResponse(protocols=['trading-v1'])
                await downstream.prepare(request)
                async def pump(source, dest):
                    async for msg in source:
                        if msg.type == WSMsgType.TEXT: await dest.send_str(msg.data)
                        elif msg.type == WSMsgType.BINARY: await dest.send_bytes(msg.data)
                        elif msg.type == WSMsgType.ERROR: break
                    await dest.close()
                await asyncio.gather(pump(upstream, downstream), pump(downstream, upstream))
                return downstream
        async with client.request(request.method, target, data=await request.read(), headers=headers, allow_redirects=False) as response:
            return web.Response(status=response.status, body=await response.read(), headers={k:v for k,v in response.headers.items() if k.lower() not in HOP})

app = web.Application(client_max_size=1024**2)
app.router.add_route('*', '/{path:.*}', proxy)
web.run_app(app, host='0.0.0.0', port=20303, access_log=None)
