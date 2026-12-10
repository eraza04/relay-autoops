const http = require('node:http');
let appInsights;
try { appInsights = require('applicationinsights'); } catch { /* Azure telemetry is optional for the local demo. */ }
if (appInsights && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
  appInsights.setup(process.env.APPLICATIONINSIGHTS_CONNECTION_STRING).setAutoCollectRequests(false).setAutoCollectDependencies(false).setAutoCollectExceptions(true).start();
}

const port = Number(process.env.PORT || 8000);
const host = process.env.HOST || '127.0.0.1';
const secret = process.env.SIMULATE_FAILURE_SECRET || '';
const peakPaymentsPerMinute = 500;
const averagePaymentRupees = 15000;
const state = { mode: 'off', fallback: false, events: [] };

function record(name, properties = {}) {
  state.events.push({ name, time: new Date().toISOString(), ...properties });
  if (state.events.length > 1000) state.events.shift();
  if (appInsights && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
    const dimensions = Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, String(value)]));
    appInsights.defaultClient.trackEvent({ name, properties: dimensions });
  }
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) });
  res.end(body);
}

function trackRequest(req, res) {
  const startedAt = process.hrtime.bigint();
  let recorded = false;
  const finish = (status) => {
    if (recorded) return;
    recorded = true;
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const path = new URL(req.url, 'http://localhost').pathname;
    if (appInsights && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
      appInsights.defaultClient.trackRequest({
        name: `${req.method} ${path}`,
        url: `http://localhost${path}`,
        duration: durationMs,
        resultCode: String(status),
        success: status < 400,
        properties: { 'http.request.method': req.method },
      });
    }
    if (status >= 500) record('server_error', { statusCode: status, operation: `${req.method} ${path}` });
  };
  const writeHead = res.writeHead.bind(res);
  res.writeHead = (status, ...args) => { finish(status); return writeHead(status, ...args); };
  res.on('close', () => finish(res.statusCode));
}

function readJson(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 4096) req.destroy();
    });
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); }
    });
  });
}

function page() {
  const counts = Object.fromEntries(['payment_success', 'payment_failed', 'app_error'].map((name) => [name, state.events.filter((e) => e.name === name).length]));
  const successes = counts.payment_success;
  const failures = counts.payment_failed;
  const total = successes + failures;
  const rate = total ? (successes / total * 100) : 100;
  const failedValue = state.events.filter((e) => e.name === 'payment_failed').reduce((sum, e) => sum + e.amount, 0);
  const gatewayErrors = failures - counts.app_error;
  const degraded = state.mode !== 'off' && !state.fallback;
  const statusLabel = state.fallback ? 'Fallback active · payments queued' : degraded ? 'Degraded · simulated failures active' : 'All systems operational';
  const rows = state.events.slice(-12).reverse().map((e) => `<tr><td>${e.time.slice(11, 19)}</td><td>${e.name.replaceAll('_', ' ')}</td><td>Rs ${(e.amount || 0).toLocaleString('en-PK')}</td><td>${e.reason || '—'}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Relay | AutoOps demo</title><style>
:root{--ink:#14242d;--muted:#5d6d72;--paper:#f4f6f3;--line:#dce4df;--green:#197257;--red:#bd493f}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.5 system-ui,Segoe UI,sans-serif}header{background:#122d32;color:#fff;padding:26px max(22px,calc((100vw - 1120px)/2));display:flex;justify-content:space-between;align-items:center}.brand{font-size:21px;font-weight:750;letter-spacing:.02em}.brand span{color:#79d4a7}header small{color:#c4d5d3}main{max-width:1120px;margin:30px auto;padding:0 22px}.intro{display:flex;justify-content:space-between;align-items:end;gap:20px;margin-bottom:20px}h1{font-size:30px;margin:0 0 4px}p{margin:0;color:var(--muted)}.status{border-radius:999px;background:#e0efe8;color:var(--green);padding:8px 13px;font-weight:700}.status.bad{background:#fae7e3;color:var(--red)}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.card{background:white;border:1px solid var(--line);border-radius:12px;padding:17px;box-shadow:0 2px 10px #14242d08}.metric label{display:block;color:var(--muted);font-size:13px}.metric strong{font-size:27px;display:block;margin-top:5px}.metric em{font-style:normal;font-size:12px;color:var(--muted)}.wide{grid-column:span 2}h2{font-size:17px;margin:0 0 14px}.buttons{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px}button{border:1px solid var(--line);background:#fff;color:var(--ink);padding:9px 12px;border-radius:8px;font:inherit;cursor:pointer}button:hover{border-color:var(--green)}button.primary{background:var(--green);color:white;border-color:var(--green)}input{padding:9px;border:1px solid var(--line);border-radius:8px;width:100%;margin:5px 0 8px;font:inherit}.row{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;margin:9px 0}.note{font-size:12px;color:var(--muted)}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:9px 5px;text-align:left;border-bottom:1px solid var(--line)}th{color:var(--muted);font-weight:600}code{background:#eef2ef;padding:2px 5px;border-radius:4px}@media(max-width:760px){.grid{grid-template-columns:repeat(2,1fr)}.wide{grid-column:span 2}.intro{align-items:start;flex-direction:column}header{padding:18px 22px}}</style></head><body>
<header><div class="brand">relay<span>•</span>autoops</div><small>Payment reliability demo · synthetic data</small></header><main><div class="intro"><div><h1>Payment operations</h1><p>Salary day simulation · mock gateway only</p></div><div class="status ${degraded ? 'bad' : ''}">${statusLabel}</div></div>
${state.fallback ? '<div class="card">Fallback mode is on. Payments are queued as delayed in this demo.</div>' : ''}<section class="grid"><div class="card metric"><label>Payment success rate</label><strong>${rate.toFixed(1)}%</strong><em>Target ≥ 95%</em></div><div class="card metric"><label>Successful payments</label><strong>${successes}</strong><em>Since app start</em></div><div class="card metric"><label>Failed payment value</label><strong>Rs ${failedValue.toLocaleString('en-PK')}</strong><em>Recorded failed attempts</em></div><div class="card metric"><label>Failure mode</label><strong style="font-size:20px">${state.mode.replaceAll('_', ' ')}</strong><em>App errors: ${counts.app_error} · Gateway: ${gatewayErrors}</em></div>
<div class="card wide"><h2>Simulate customer payments</h2><div class="row"><label for="amount">Fake transfer amount (PKR)</label><input id="amount" type="number" min="1" max="1000000" value="15000"></div><div class="buttons"><button class="primary" onclick="pay()">Send one payment</button><button onclick="traffic()">Send 20 payments</button></div><p class="note">All names and payment references are synthetic. No external gateway is called.</p></div>
<div class="card wide"><h2>Mock gateway controls</h2><div class="buttons"><button onclick="mode('gateway_timeout')">Gateway timeout</button><button onclick="mode('gateway_errors')">60% gateway errors</button><button onclick="mode('app_errors')">App errors</button><button onclick="mode('off')">Clear failures</button></div><div class="row"><label>Recovery simulation</label><button onclick="fallback()">${state.fallback ? 'Disable fallback' : 'Switch on fallback'}</button></div><p class="note">Control endpoints require <code>X-Simulate-Secret</code>; only mock behavior changes.</p></div>
<div class="card wide"><h2>Business impact assumption</h2><p><b>${peakPaymentsPerMinute} payments/minute × Rs ${averagePaymentRupees.toLocaleString('en-PK')} average payment = Rs ${(peakPaymentsPerMinute * averagePaymentRupees).toLocaleString('en-PK')} at risk per failed minute.</b></p><p class="note">Illustrative project assumption, not actual bank data or measured loss.</p></div><div class="card wide"><h2>Recent activity</h2><table><thead><tr><th>UTC</th><th>Event</th><th>Amount</th><th>Reason</th></tr></thead><tbody>${rows || '<tr><td colspan="4">No payments yet. Send a demo payment above.</td></tr>'}</tbody></table></div></section></main>
<script>
let controlSecret = '';
let fallbackEnabled = ${state.fallback};

async function request(path, body, protectedControl = false) {
  const headers = { 'Content-Type': 'application/json' };
  if (protectedControl) {
    controlSecret ||= window.prompt('Enter the demo control secret:') || '';
    if (!controlSecret) return false;
    headers['X-Simulate-Secret'] = controlSecret;
  }
  const response = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body) });
  if (protectedControl && response.status === 401) controlSecret = '';
  if (protectedControl && !response.ok) {
    alert((await response.json()).error || 'Control request failed.');
  }
  return response.ok;
}

async function refreshDashboard() {
  const response = await fetch('/', { cache: 'no-store' });
  if (!response.ok) return;
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const main = page.querySelector('main');
  if (!main) return;
  const amount = document.getElementById('amount').value;
  document.querySelector('main').replaceWith(main);
  document.getElementById('amount').value = amount;
}

async function pay() {
  await request('/payments', { amount: Number(document.getElementById('amount').value) });
  await refreshDashboard();
}

async function traffic() {
  for (let i = 0; i < 20; i++) await request('/payments', { amount: 15000 });
  await refreshDashboard();
}

async function mode(value) {
  if (await request('/admin/simulate-failure', { mode: value }, true)) await refreshDashboard();
}

async function fallback() {
  const enabled = !fallbackEnabled;
  if (await request('/admin/fallback', { enabled }, true)) {
    fallbackEnabled = enabled;
    await refreshDashboard();
  }
}
</script></body></html>`;
}

const server = http.createServer(async (req, res) => {
  trackRequest(req, res);
  const path = new URL(req.url, 'http://localhost').pathname;
  if (req.method === 'GET' && path === '/') {
    const body = page(); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': Buffer.byteLength(body) }); res.end(body); return;
  }
  if (req.method === 'GET' && path === '/health') {
    const appHealthy = state.mode !== 'app_errors';
    const gatewayHealthy = !state.mode.startsWith('gateway_');
    const healthy = appHealthy && gatewayHealthy;
    sendJson(res, healthy ? 200 : 503, { status: healthy ? 'healthy' : 'unhealthy', app: appHealthy ? 'healthy' : 'degraded', mockGateway: gatewayHealthy ? 'healthy' : 'degraded' });
    return;
  }
  if (req.method === 'GET' && path === '/telemetry') { sendJson(res, 200, { events: state.events }); return; }
  if (req.method !== 'POST') { sendJson(res, 404, { error: 'not found' }); return; }
  const body = await readJson(req);
  if (path.startsWith('/admin/') && (!secret || req.headers['x-simulate-secret'] !== secret)) { sendJson(res, 401, { error: 'control secret required' }); return; }
  if (path === '/admin/simulate-failure') {
    if (!['gateway_timeout', 'gateway_errors', 'app_errors', 'off'].includes(body.mode)) { sendJson(res, 400, { error: 'invalid failure mode' }); return; }
    state.mode = body.mode; record('failure_mode_changed', { mode: state.mode }); sendJson(res, 200, { mode: state.mode }); return;
  }
  if (path === '/admin/fallback') { state.fallback = Boolean(body.enabled); record('fallback_changed', { enabled: state.fallback }); sendJson(res, 200, { fallback: state.fallback }); return; }
  if (path === '/admin/reset') { state.mode = 'off'; state.fallback = false; state.events.length = 0; sendJson(res, 200, { status: 'reset' }); return; }
  if (path === '/payments') {
    const parsed = Number.parseInt(body.amount, 10);
    const amount = Math.max(1, Math.min(Number.isFinite(parsed) ? parsed : averagePaymentRupees, 1000000));
    record('payment_attempt', { amount, dependency: 'mock-gateway' });
    if (state.fallback) { record('payment_success', { amount, dependency: 'mock-gateway', reason: 'queued_fallback' }); sendJson(res, 202, { status: 'queued', amount, reason: 'payments delayed' }); return; }
    if (state.mode === 'app_errors') { record('app_error', { amount, reason: 'simulated_app_error', dependency: 'application' }); record('payment_failed', { amount, reason: 'app_error', dependency: 'application' }); sendJson(res, 500, { status: 'failed', reason: 'app_error' }); return; }
    if (state.mode === 'gateway_timeout' || (state.mode === 'gateway_errors' && Math.random() < 0.6)) {
      const reason = state.mode === 'gateway_timeout' ? 'timeout' : 'gateway_error';
      const started = performance.now();
      if (reason === 'timeout') await new Promise((resolve) => setTimeout(resolve, 3000));
      if (appInsights && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) appInsights.defaultClient.trackDependency({ target: 'mock-gateway', name: 'payment', data: reason, duration: performance.now() - started, resultCode: '502', success: false, dependencyTypeName: 'mock-gateway' });
      record('payment_failed', { amount, reason, dependency: 'mock-gateway' });
      sendJson(res, 502, { status: 'failed', reason });
      return;
    }
    if (appInsights && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) appInsights.defaultClient.trackDependency({ target: 'mock-gateway', name: 'payment', data: 'payment', duration: 50, resultCode: '200', success: true, dependencyTypeName: 'mock-gateway' });
    record('payment_success', { amount, dependency: 'mock-gateway' }); sendJson(res, 200, { status: 'success', amount, reference: `DEMO-${Date.now()}` }); return;
  }
  sendJson(res, 404, { error: 'not found' });
});

if (!secret) throw new Error('Set SIMULATE_FAILURE_SECRET to a non-empty local demo secret before starting.');
server.listen(port, host, () => console.log(`Relay demo listening on http://${host}:${port}`));
