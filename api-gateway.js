const http = require('http');
const httpProxy = require('http-proxy');

const PORT = process.env.GATEWAY_PORT || 4000;

// Service routing configuration
const ROUTES = {
  '/auth': 'http://localhost:3001',
  '/property': 'http://localhost:3005',
  '/booking': 'http://localhost:3007',
  '/host-it-yourself': 'http://localhost:3013',
};

// Create proxy server
const proxy = httpProxy.createProxyServer({});

// Handle proxy errors
proxy.on('error', (err, req, res) => {
  console.error(`[Proxy Error] ${req.method} ${req.url}:`, err.message);
  res.writeHead(502, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Service unavailable', message: err.message }));
});

// Log proxied requests
proxy.on('proxyReq', (proxyReq, req) => {
  console.log(`[Proxy] ${req.method} ${req.url} -> ${proxyReq.agent?.protocol}//${proxyReq.host}${proxyReq.path}`);
});

const server = http.createServer((req, res) => {
  // Add CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-booking-engine-key, x-host-user-id, authentication');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Find matching route
  const matchedRoute = Object.keys(ROUTES).find((route) => req.url.startsWith(route));

  if (matchedRoute) {
    const target = ROUTES[matchedRoute];
    console.log(`[Gateway] ${req.method} ${req.url} -> ${target}`);
    proxy.web(req, res, { target, changeOrigin: true });
  } else {
    console.log(`[Gateway] No route found for: ${req.url}`);
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Route not found', path: req.url }));
  }
});

server.listen(PORT, () => {
  console.log(`
================================================================================
  API Gateway running on http://localhost:${PORT}
================================================================================

  Route Configuration:
${Object.entries(ROUTES).map(([path, target]) => `    ${path.padEnd(15)} -> ${target}`).join('\n')}

  Usage:
    - Set BACKEND_API_ENDPOINT=http://localhost:${PORT} in your CMS .env
    - For ngrok: ngrok http ${PORT}

================================================================================
  `);
});
