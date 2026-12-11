const http = require('node:http');
const { createHmac, randomUUID, sign, timingSafeEqual } = require('node:crypto');
let appInsights;
try { appInsights = require('applicationinsights'); } catch { /* Azure telemetry is optional for the local demo. */ }
if (appInsights && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
  appInsights.setup(process.env.APPLICATIONINSIGHTS_CONNECTION_STRING).setAutoCollectRequests(false).setAutoCollectDependencies(false).setAutoCollectExceptions(true).start();
}

const port = Number(process.env.PORT || 8000);
const host = process.env.HOST || '127.0.0.1';
const secret = process.env.SIMULATE_FAILURE_SECRET || '';
function validPresenterToken(token) {
  if (!secret || typeof token !== 'string' || !/^\d{10}\.[a-f0-9]{64}$/.test(token)) return false;
  const [expires, signature] = token.split('.');
  const now = Math.floor(Date.now() / 1000);
  if (Number(expires) <= now || Number(expires) > now + 86400) return false;
  const expected = createHmac('sha256', secret).update('relay-presenter:' + expires).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
const peakPaymentsPerMinute = 500;
const averagePaymentRupees = 15000;
const state = { mode: 'off', fallback: false, events: [], incidents: new Map() };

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

const activityTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

const sheetTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23',
});
const sheetId = process.env.RELAY_SHEETS_ID;
const sheetsEmail = process.env.RELAY_SHEETS_CLIENT_EMAIL;
const sheetsKey = process.env.RELAY_SHEETS_PRIVATE_KEY?.replaceAll('\\n', '\n');
const sheetRows = [];
let sheetFlushScheduled = false;
let sheetAccess;

async function sheetsToken() {
  const now = Math.floor(Date.now() / 1000);
  if (sheetAccess?.expires > now + 60) return sheetAccess.token;
  const endpoint = 'https://oauth2.googleapis.com/token';
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const claims = encode({
    iss: sheetsEmail, aud: endpoint, scope: 'https://www.googleapis.com/auth/spreadsheets', iat: now, exp: now + 3600,
  });
  const unsigned = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + claims;
  const assertion = unsigned + '.' + sign('RSA-SHA256', Buffer.from(unsigned), sheetsKey).toString('base64url');
  const response = await fetch(endpoint, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Google token request returned HTTP ' + response.status);
  const result = await response.json();
  sheetAccess = { token: result.access_token, expires: now + Number(result.expires_in) };
  return sheetAccess.token;
}

async function flushSheetRows() {
  const values = sheetRows.splice(0, 100);
  try {
    const range = encodeURIComponent('Payments!A:E');
    const url = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(sheetId)
      + '/values/' + range + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS';
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + await sheetsToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ values }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Sheets append returned HTTP ' + response.status);
  } catch (error) {
    console.warn('Relay Sheets export failed for ' + values.length + ' payments: ' + error.message);
  } finally {
    if (sheetRows.length) setTimeout(flushSheetRows, 2000);
    else sheetFlushScheduled = false;
  }
}

function exportPayment(reference, amount, status, reason = '') {
  if (!sheetId || !sheetsEmail || !sheetsKey) return;
  if (sheetRows.length >= 1000) {
    console.warn('Relay Sheets export queue full');
    return;
  }
  sheetRows.push([reference, sheetTime.format(new Date()), amount, status, reason]);
  if (!sheetFlushScheduled) {
    sheetFlushScheduled = true;
    setTimeout(flushSheetRows, 2000);
  }
}

function page() {
  const queued = state.events.filter((e) => e.name === 'payment_success' && e.reason === 'queued_fallback');
  const settled = state.events.filter((e) => e.name === 'payment_success' && e.reason !== 'queued_fallback');
  const counts = Object.fromEntries(['payment_failed', 'app_error'].map((name) => [name, state.events.filter((e) => e.name === name).length]));
  const successes = settled.length;
  const failures = counts.payment_failed;
  const total = successes + failures;
  const rate = total ? (successes / total * 100) : null;
  const rateLabel = rate === null ? (queued.length ? 'Not verified' : 'No payment attempts') : `${rate.toFixed(1)}%`;
  const failedValue = state.events.filter((e) => e.name === 'payment_failed').reduce((sum, e) => sum + e.amount, 0);
  const gatewayErrors = failures - counts.app_error;
  const degraded = state.mode !== 'off' && !state.fallback;
  const statusLabel = state.fallback ? 'Fallback active' : degraded ? 'Service degraded' : 'All systems operational';
  const modeLabels = { off: 'Normal', gateway_timeout: 'Gateway timeout', gateway_errors: 'Gateway errors', app_errors: 'Application errors' };
  const modeLabel = modeLabels[state.mode];
  const rows = state.events.slice(-12).reverse().map((event) => {
    const isQueued = event.reason === 'queued_fallback';
    const outcome = isQueued ? 'Queued' : event.name === 'payment_success' ? 'Settled' :
      event.name === 'payment_failed' ? (event.reason || 'Failed').replaceAll('_', ' ') :
      event.name === 'payment_attempt' ? 'Submitted' : '—';
    const tone = isQueued ? 'amber' : event.name === 'payment_success' ? 'green' :
      event.name === 'payment_failed' ? 'red' : 'neutral';
    return `<tr><td class="time">${activityTime.format(new Date(event.time))}</td><td>${event.name.replaceAll('_', ' ')}</td><td class="amount">${event.amount ? 'Rs ' + event.amount.toLocaleString('en-PK') : '—'}</td><td><span class="pill ${tone}">${outcome}</span></td></tr>`;
  }).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Relay · Payment operations</title>
<style>
:root{color-scheme:light;--ink:#17233b;--muted:#55647e;--line:#e0e7f2;--bg:#f2f5fb;--blue:#284ed2;--green:#087951;--red:#a93046;--amber:#8a560c}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,"Segoe UI",sans-serif}
header{background:#101b36;color:#fff}
.top,main{max-width:1232px;margin:auto;padding-inline:clamp(16px,4vw,44px)}
.top{min-height:66px;display:flex;align-items:center;gap:13px}
.mark{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:#6177ff;color:white;font-size:23px;font-weight:850}
.brand{font-size:20px;font-weight:750;letter-spacing:-.04em}
.brand-context{margin-left:auto;font-size:12px;color:#b8c6df}
main{padding-block:28px 48px}
.hero{isolation:isolate;position:relative;overflow:hidden;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;min-height:180px;margin-bottom:18px;padding:clamp(22px,4vw,36px);border-radius:22px;background:linear-gradient(115deg,#15234b,#203b8e);color:white}
.hero::after{content:"";position:absolute;z-index:-1;width:450px;height:450px;right:-108px;top:-185px;border:1px solid #ffffff25;border-radius:50%;box-shadow:0 0 0 40px #ffffff09,0 0 0 85px #ffffff08,0 0 0 130px #ffffff07}
h1,h2,p{margin:0}
h1{font-size:clamp(30px,5vw,48px);letter-spacing:-.055em;line-height:1.05;margin-bottom:10px}
h2{font-size:19px;letter-spacing:-.025em}
.hero p{color:#cfdbf6}
.status{display:inline-flex;align-items:center;gap:8px;background:#e2faee;color:#126243;border-radius:99px;padding:8px 12px;font-size:13px;font-weight:750;width:max-content;max-width:100%}
.status::before{content:"";width:8px;height:8px;flex:none;border-radius:50%;background:currentColor}
.status.bad{color:#8a253b;background:#ffe6ed}.status.amber{color:#724700;background:#fff0c8}
.banner{border:1px solid #eed697;background:#fff5df;color:#684405;border-radius:12px;padding:12px 16px;margin-bottom:16px}
.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px}
.card{min-width:0;background:white;border:1px solid var(--line);border-radius:16px;padding:20px;box-shadow:0 2px 6px #233e7508}
.metric{display:grid;gap:5px}.label,.note,.section-note{color:var(--muted);font-size:13px}
.metric strong{font-size:clamp(20px,3vw,32px);letter-spacing:-.04em;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.metric .label{font-weight:650}.metric:first-child strong{color:var(--blue)}
.workspace{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:16px;margin-bottom:16px}
.section-note{margin-top:4px}
.field{display:grid;grid-template-columns:auto minmax(90px,160px);justify-content:start;align-items:center;gap:12px;margin-top:18px;font-weight:650}
input,button{font:inherit;color:inherit;border:1px solid #cdd8ec;border-radius:9px;min-height:44px}
input{width:100%;padding:8px 12px;background:#f7f9fd}
button{background:#fff;padding:8px 14px;font-weight:650;cursor:pointer}
button:hover{background:#edf2ff;border-color:#7f94d8}
button[aria-pressed="true"]{background:#edf2ff;color:#1e3ba0;border-color:#8da3f3}
button.primary{background:var(--blue);border-color:var(--blue);color:white}
button.primary:hover{background:#213eaa}
button:focus-visible,input:focus-visible{outline:3px solid #4669e5;outline-offset:2px}
button:disabled{opacity:.6;cursor:wait}
.buttons{display:flex;flex-wrap:wrap;gap:8px;margin-top:13px}
.fallback-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.feedback{margin-top:8px;color:var(--green);font-size:13px;font-weight:650}
.feedback:empty{margin:0}.feedback.error{color:var(--red)}
.details{display:flex;flex-wrap:wrap;gap:5px 14px;margin-top:12px;color:var(--muted);font-size:12px}
.table-card{padding:0;overflow:hidden}
.table-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:4px 12px;padding:17px 20px}
.table-wrap{overflow:auto}
table{width:100%;border-collapse:collapse;min-width:420px;font-size:13px}
th,td{text-align:left;padding:11px 20px;border-top:1px solid var(--line)}
th{background:#f7f9fd;color:var(--muted);font-weight:650}
td:nth-child(2),.pill{text-transform:capitalize}
.time,.amount{white-space:nowrap;font-variant-numeric:tabular-nums}
.pill{display:inline-block;border-radius:99px;padding:3px 9px;font-size:12px;font-weight:700;white-space:nowrap}
.pill.green{background:#e8f7ee;color:var(--green)}.pill.amber{background:#fff3d9;color:var(--amber)}.pill.red{background:#ffeef1;color:var(--red)}.pill.neutral{background:#eef2fa;color:#435677}
.exposure{margin:14px 4px 0;color:var(--muted);font-size:13px}
@media(max-width:760px){.workspace{grid-template-columns:1fr}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.hero{align-items:flex-start;flex-direction:column;min-height:auto}}
@media(max-width:440px){.card{padding:14px}.table-card{padding:0}.table-head,th,td{padding-inline:12px}.metrics{gap:8px}.brand-context{font-size:11px}}
</style>
</head>
<body>
<header><div class="top"><span class="mark" aria-hidden="true">R</span><span class="brand">Relay</span><span class="brand-context">Payment operations</span></div></header>
<main>
  <section class="hero" aria-labelledby="overview">
    <div><h1 id="overview">Payments overview</h1><p>Monitor settlement, gateway health, and recovery.</p></div>
    <div class="status ${state.fallback ? 'amber' : degraded ? 'bad' : ''}" role="status">${statusLabel}</div>
  </section>
  ${state.fallback ? '<p class="banner">New payments are queued while fallback is active. Settlement is pending.</p>' : ''}
  <section class="metrics" aria-label="Payment performance">
    <div class="card metric"><span class="label">Settlement rate</span><strong>${rateLabel}</strong><span class="note">Target 95%</span></div>
    <div class="card metric"><span class="label">Settled payments</span><strong>${successes}</strong><span class="note">Since session start</span></div>
    <div class="card metric"><span class="label">Pending settlement</span><strong>${queued.length}</strong><span class="note">Queued during fallback</span></div>
    <div class="card metric"><span class="label">Failed payment value</span><strong>Rs ${failedValue.toLocaleString('en-PK')}</strong><span class="note">${failures} failed attempts</span></div>
  </section>
  <div class="workspace">
    <section class="card" aria-labelledby="payments">
      <h2 id="payments">Send payments</h2>
      <p class="section-note">The batch sends 20 payments of Rs 15,000 each.</p>
      <div class="field"><label for="amount">Amount in PKR</label><input id="amount" type="number" min="1" max="1000000" value="15000" inputmode="numeric"></div>
      <div class="buttons"><button class="primary" onclick="pay()">Send one payment</button><button onclick="traffic()">Send 20 payments</button></div>
      <p id="feedback" class="feedback" role="status" aria-live="polite"></p>
    </section>
    <section class="card" aria-labelledby="controls">
      <h2 id="controls">Incident controls</h2>
      <p class="section-note">Current mode: <strong>${modeLabel}</strong></p>
      <div class="buttons">
        <button aria-pressed="${state.mode === 'gateway_timeout'}" onclick="mode('gateway_timeout')">Gateway timeout</button>
        <button aria-pressed="${state.mode === 'gateway_errors'}" onclick="mode('gateway_errors')">60% gateway errors</button>
        <button aria-pressed="${state.mode === 'app_errors'}" onclick="mode('app_errors')">Application errors</button>
        <button onclick="mode('off')">Clear failures</button>
      </div>
      <div class="fallback-row" data-fallback="${state.fallback}"><span><strong>Fallback queue</strong> <span class="note">· ${state.fallback ? 'On' : 'Off'}</span></span><button onclick="fallback()">${state.fallback ? 'Disable fallback' : 'Enable fallback'}</button></div>
      <p class="details"><span>Gateway errors: ${gatewayErrors}</span><span>Application errors: ${counts.app_error}</span></p>
      <p id="controlFeedback" class="feedback" role="status" aria-live="polite"></p>
    </section>
  </div>
  <section class="card table-card" aria-labelledby="activity">
    <div class="table-head"><h2 id="activity">Recent activity</h2><span class="note">Latest 12 · Pakistan Standard Time</span></div>
    <div class="table-wrap">
      <table><thead><tr><th scope="col">PKT</th><th scope="col">Event</th><th scope="col">Amount</th><th scope="col">Outcome</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4">No activity yet.</td></tr>'}</tbody></table>
    </div>
  </section>
  <p class="exposure"><strong>Estimated exposure:</strong> Rs ${(peakPaymentsPerMinute * averagePaymentRupees).toLocaleString('en-PK')} per failed minute, assuming ${peakPaymentsPerMinute} payments per minute at Rs ${averagePaymentRupees.toLocaleString('en-PK')} each.</p>
</main>
<script>
const presenterLinkToken = new URLSearchParams(location.hash.slice(1)).get('presenter');
if (presenterLinkToken) {
  sessionStorage.setItem('relayPresenterToken', presenterLinkToken);
  history.replaceState(null, '', location.pathname + location.search);
}
let fallbackEnabled = ${state.fallback};
let busy = false;

function setBusy(value, message = '') {
  busy = value;
  document.querySelectorAll('button').forEach((button) => { button.disabled = value; });
  const feedback = document.getElementById('feedback');
  if (feedback && message) { feedback.classList.remove('error'); feedback.textContent = message; }
}

async function request(path, body, protectedControl = false) {
  const headers = { 'Content-Type': 'application/json' };
  if (protectedControl) {
    const token = sessionStorage.getItem('relayPresenterToken');
    if (!token) throw new Error('Open your presenter link to use the incident controls.');
    headers['X-Relay-Presenter'] = token;
  }
  let response;
  try { response = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body) }); }
  catch { throw new Error('Could not reach Relay. Please try again.'); }
  if (protectedControl && response.status === 401) {
    sessionStorage.removeItem('relayPresenterToken');
    throw new Error('Your presenter link expired. Open a new link to continue.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok && !(path === '/payments' && result.status === 'failed')) {
    throw new Error(result.error || ('Request failed (' + response.status + ').'));
  }
  return result;
}

async function refreshDashboard() {
  const response = await fetch('/', { cache: 'no-store' });
  if (!response.ok) return;
  const freshPage = new DOMParser().parseFromString(await response.text(), 'text/html');
  const main = freshPage.querySelector('main');
  if (!main) return;
  const amount = document.getElementById('amount').value;
  fallbackEnabled = main.querySelector('[data-fallback]')?.dataset.fallback === 'true';
  document.querySelector('main').replaceWith(main);
  document.getElementById('amount').value = amount;
}

async function pay() {
  if (busy) return;
  setBusy(true, 'Sending payment…');
  try {
    const result = await request('/payments', { amount: Number(document.getElementById('amount').value) });
    await refreshDashboard();
    const feedback = document.getElementById('feedback');
    if (result.status === 'failed') {
      feedback.classList.add('error');
      feedback.textContent = 'Payment failed. Reference: ' + result.reference;
    } else {
      const message = result.status === 'queued' ? 'Payment queued. Settlement is pending.' : 'Payment completed.';
      feedback.textContent = message + ' Reference: ' + result.reference;
    }
  }
  catch (error) { const target = document.getElementById('feedback'); target.classList.add('error'); target.textContent = error.message; }
  finally { setBusy(false); }
}

async function traffic() {
  if (busy) return;
  setBusy(true, 'Sending payment 1 of 20…');
  let completed = 0;
  try {
    for (let i = 0; i < 20; i++) { document.getElementById('feedback').textContent = 'Sending payment ' + (i + 1) + ' of 20…'; await request('/payments', { amount: 15000 }); completed++; }
    await refreshDashboard();
    document.getElementById('feedback').textContent = 'Batch complete: ' + completed + ' of 20 requests sent. Review settled, failed, and queued totals above.';
  } catch (error) {
    await refreshDashboard();
    const target = document.getElementById('feedback');
    target.classList.add('error');
    target.textContent = 'Stopped after ' + completed + ' of 20 requests: ' + error.message;
  }
  finally { setBusy(false); }
}

async function mode(value) {
  if (busy) return;
  setBusy(true);
  try { if (await request('/admin/simulate-failure', { mode: value }, true)) { await refreshDashboard(); document.getElementById('controlFeedback').textContent = value === 'off' ? 'Failures cleared. Disable fallback to resume settlement.' : 'Failure mode active.'; } }
  catch (error) { const target = document.getElementById('controlFeedback'); target.classList.add('error'); target.textContent = error.message; }
  finally { setBusy(false); }
}

async function fallback() {
  if (busy) return;
  const enabled = !fallbackEnabled;
  setBusy(true);
  try { if (await request('/admin/fallback', { enabled }, true)) { fallbackEnabled = enabled; await refreshDashboard(); document.getElementById('controlFeedback').textContent = enabled ? 'Fallback enabled. New attempts will be queued as delayed.' : 'Fallback disabled. New payments use the current gateway mode.'; } }
  catch (error) { const target = document.getElementById('controlFeedback'); target.classList.add('error'); target.textContent = error.message; }
  finally { setBusy(false); }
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
    const healthy = appHealthy && (gatewayHealthy || state.fallback);
    sendJson(res, healthy ? 200 : 503, { status: healthy ? 'healthy' : 'unhealthy', app: appHealthy ? 'healthy' : 'degraded', mockGateway: gatewayHealthy ? 'healthy' : 'degraded', paymentMode: state.fallback ? 'fallback' : 'normal' });
    return;
  }
  if (req.method === 'GET' && path === '/telemetry') { sendJson(res, 200, { events: state.events }); return; }
  if (req.method !== 'POST') { sendJson(res, 404, { error: 'not found' }); return; }
  const body = await readJson(req);
  const demoControl = path === '/admin/simulate-failure' || path === '/admin/fallback';
  const presenterAuthorized = demoControl && validPresenterToken(req.headers['x-relay-presenter']);
  if (path.startsWith('/admin/') && !presenterAuthorized && (!secret || req.headers['x-simulate-secret'] !== secret)) { sendJson(res, 401, { error: 'control authorization required' }); return; }
  if (path === '/admin/simulate-failure') {
    if (!['gateway_timeout', 'gateway_errors', 'app_errors', 'off'].includes(body.mode)) { sendJson(res, 400, { error: 'invalid failure mode' }); return; }
    state.mode = body.mode; record('failure_mode_changed', { mode: state.mode }); sendJson(res, 200, { mode: state.mode }); return;
  }
  if (path === '/admin/fallback') { state.fallback = Boolean(body.enabled); record('fallback_changed', { enabled: state.fallback }); sendJson(res, 200, { fallback: state.fallback }); return; }
  if (path === '/admin/incident-event') {
    const allowed = ['incident_opened', 'recovery_started', 'recovery_mitigated', 'incident_closed', 'recovery_completed'];
    if (!allowed.includes(body.eventType) || typeof body.alertId !== 'string' || body.alertId.length > 512) { sendJson(res, 400, { error: 'invalid incident event' }); return; }
    const now = new Date();
    const incident = state.incidents.get(body.alertId) || { alertId: body.alertId, openedAt: null, failureStartTime: null, recoveryStartedAt: null, recoveredAt: null, closedAt: null };
    if (body.eventType === 'incident_opened') {
      incident.openedAt ||= now.toISOString();
      const failureWindowStart = now.getTime() - 30 * 60 * 1000;
      const firstFailure = state.events.find((e) => e.name === 'payment_failed' && Date.parse(e.time) >= failureWindowStart && Date.parse(e.time) <= now.getTime());
      incident.failureStartTime ||= firstFailure ? firstFailure.time : incident.openedAt;
      state.incidents.set(body.alertId, incident);
      record('incident_opened', { alertId: body.alertId, failureStartTime: incident.failureStartTime, detectedTime: incident.openedAt });
    } else if (body.eventType === 'recovery_started') {
      if (!incident.openedAt) { sendJson(res, 409, { error: 'incident has not been opened' }); return; }
      incident.recoveryStartedAt ||= now.toISOString();
      state.incidents.set(body.alertId, incident);
      record('recovery_started', { alertId: body.alertId, actionTime: incident.recoveryStartedAt });
    } else if (body.eventType === 'recovery_mitigated') {
      if (!incident.recoveryStartedAt) { sendJson(res, 409, { error: 'recovery action has not been recorded' }); return; }
      if (incident.mitigatedAt) { sendJson(res, 202, { status: 'already-recorded' }); return; }
      if (incident.recoveredAt) { sendJson(res, 409, { error: 'incident is already verified recovered' }); return; }
      const baseline = Date.parse(incident.recoveryStartedAt);
      const successes = state.events.filter((e) => e.name === 'payment_success' && e.reason !== 'queued_fallback' && Date.parse(e.time) >= baseline);
      const queued = state.events.filter((e) => e.name === 'payment_success' && e.reason === 'queued_fallback' && Date.parse(e.time) >= baseline);
      const failed = state.events.filter((e) => e.name === 'payment_failed' && Date.parse(e.time) >= baseline);
      const attempts = successes.length + failed.length;
      const observedPayments = attempts + queued.length;
      const settlementRatePercent = attempts ? 100 * successes.length / attempts : 0;
      if (queued.length === 0 || settlementRatePercent >= 95) { sendJson(res, 409, { error: 'fallback mitigation requires queued payments and unsettled verification' }); return; }
      const mitigatedAt = now.toISOString();
      incident.mitigatedAt = mitigatedAt;
      state.incidents.set(body.alertId, incident);
      record('recovery_mitigated', {
        alertId: body.alertId, failureStartTime: incident.failureStartTime, detectedTime: incident.openedAt,
        recoveryStartedAt: incident.recoveryStartedAt, mitigatedAt,
        mttdSeconds: Math.max(0, Math.floor((Date.parse(incident.openedAt) - Date.parse(incident.failureStartTime)) / 1000)),
        acceptanceRatePercent: observedPayments ? 100 * (successes.length + queued.length) / observedPayments : 0,
        settlementRatePercent, settledCount: successes.length, queuedCount: queued.length, failedCount: failed.length,
      });
    } else if (body.eventType === 'recovery_completed') {
      if (!incident.recoveryStartedAt) { sendJson(res, 409, { error: 'recovery action has not been recorded' }); return; }
      const baseline = Date.parse(incident.recoveryStartedAt);
      const successes = state.events.filter((e) => e.name === 'payment_success' && e.reason !== 'queued_fallback' && Date.parse(e.time) >= baseline);
      const queued = state.events.filter((e) => e.name === 'payment_success' && e.reason === 'queued_fallback' && Date.parse(e.time) >= baseline);
      const failed = state.events.filter((e) => e.name === 'payment_failed' && Date.parse(e.time) >= baseline);
      const attempts = successes.length + failed.length;
      const observedPayments = attempts + queued.length;
      const healthyAt = now.toISOString();
      const acceptanceRatePercent = observedPayments ? 100 * (successes.length + queued.length) / observedPayments : 0;
      const settlementRatePercent = attempts ? 100 * successes.length / attempts : 0;
      if (settlementRatePercent < 95) { sendJson(res, 409, { error: 'settled payment verification has not passed' }); return; }
      incident.recoveredAt = healthyAt;
      state.incidents.set(body.alertId, incident);
      record('recovery_completed', {
        alertId: body.alertId, failureStartTime: incident.failureStartTime, detectedTime: incident.openedAt, recoveryStartedAt: incident.recoveryStartedAt, healthyTime: healthyAt,
        mttdSeconds: Math.max(0, Math.floor((Date.parse(incident.openedAt) - Date.parse(incident.failureStartTime)) / 1000)),
        mttrSeconds: Math.max(0, Math.floor((now.getTime() - Date.parse(incident.failureStartTime)) / 1000)),
        acceptanceRatePercent: observedPayments ? 100 * (successes.length + queued.length) / observedPayments : 0,
        settlementRatePercent,
        settledCount: successes.length, queuedCount: queued.length, failedCount: failed.length,
      });
    } else {
      if (incident.closedAt) { sendJson(res, 202, { status: 'already-recorded' }); return; }
      if (!incident.recoveredAt) { sendJson(res, 409, { error: 'incident cannot close before verified recovery' }); return; }
      incident.closedAt = now.toISOString();
      state.incidents.set(body.alertId, incident);
      record('incident_closed', { alertId: body.alertId, failureStartTime: incident.failureStartTime, detectedTime: incident.openedAt, healthyTime: incident.recoveredAt });
    }
    sendJson(res, 202, { status: 'recorded' });
    return;
  }
  if (path === '/admin/reset') { state.mode = 'off'; state.fallback = false; state.events.length = 0; sendJson(res, 200, { status: 'reset' }); return; }
  if (path === '/payments') {
    const parsed = Number.parseInt(body.amount, 10);
    const amount = Math.max(1, Math.min(Number.isFinite(parsed) ? parsed : averagePaymentRupees, 1000000));
    const reference = 'DEMO-' + randomUUID();
    function finishPayment(statusCode, result, sheetStatus, reason) {
      exportPayment(reference, amount, sheetStatus, reason);
      sendJson(res, statusCode, { ...result, reference });
    }
    record('payment_attempt', { amount, reference, dependency: 'mock-gateway' });
    if (state.fallback) { record('payment_success', { amount, reference, dependency: 'mock-gateway', reason: 'queued_fallback' }); finishPayment(202, { status: 'queued', amount, reason: 'payments delayed' }, 'Pending', 'Fallback active'); return; }
    if (state.mode === 'app_errors') { record('app_error', { amount, reference, reason: 'simulated_app_error', dependency: 'application' }); record('payment_failed', { amount, reference, reason: 'app_error', dependency: 'application' }); finishPayment(500, { status: 'failed', reason: 'app_error' }, 'Failed', 'Application error'); return; }
    if (state.mode === 'gateway_timeout' || (state.mode === 'gateway_errors' && Math.random() < 0.6)) {
      const reason = state.mode === 'gateway_timeout' ? 'timeout' : 'gateway_error';
      const started = performance.now();
      if (reason === 'timeout') await new Promise((resolve) => setTimeout(resolve, 3000));
      if (appInsights && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) appInsights.defaultClient.trackDependency({ target: 'mock-gateway', name: 'payment', data: reason, duration: performance.now() - started, resultCode: '502', success: false, dependencyTypeName: 'mock-gateway' });
      record('payment_failed', { amount, reason, reference, dependency: 'mock-gateway' });
      finishPayment(502, { status: 'failed', reason }, 'Failed', reason);
      return;
    }
    if (appInsights && process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) appInsights.defaultClient.trackDependency({ target: 'mock-gateway', name: 'payment', data: 'payment', duration: 50, resultCode: '200', success: true, dependencyTypeName: 'mock-gateway' });
    record('payment_success', { amount, reference, dependency: 'mock-gateway' });
    finishPayment(200, { status: 'success', amount }, 'Settled');
    return;
  }
  sendJson(res, 404, { error: 'not found' });
});

if (!secret) throw new Error('Set SIMULATE_FAILURE_SECRET to a non-empty local demo secret before starting.');
server.listen(port, host, () => console.log(`Relay demo listening on http://${host}:${port}`));
