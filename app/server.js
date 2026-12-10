const http = require('node:http');
const { createHmac, timingSafeEqual } = require('node:crypto');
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
  const statusLabel = state.fallback ? 'Fallback active · new payments queued' : degraded ? 'Degraded · simulated failures active' : 'All systems operational';
  const modeLabel = state.mode === 'off' ? 'No simulated failure' : state.mode.replaceAll('_', ' ');
  const rows = state.events.slice(-12).reverse().map((e) => `<tr><td>${activityTime.format(new Date(e.time))}</td><td>${e.name.replaceAll('_', ' ')}</td><td>Rs ${(e.amount || 0).toLocaleString('en-PK')}</td><td>${e.reason === 'queued_fallback' ? 'Queued · delayed' : e.reason || (e.name === 'payment_success' ? 'Settled' : e.name === 'payment_attempt' ? 'Submitted' : '—')}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Relay | AutoOps demo</title><style>
:root{--ink:#14242d;--muted:#5d6d72;--paper:#f4f6f3;--line:#dce4df;--green:#197257;--red:#bd493f}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.5 system-ui,Segoe UI,sans-serif}header{background:#122d32;color:#fff;padding:20px max(22px,calc((100vw - 1120px)/2));display:flex;justify-content:space-between;align-items:center}.brand{font-size:21px;font-weight:750;letter-spacing:.02em}.brand span{color:#79d4a7}header small{color:#c4d5d3}main{max-width:1120px;margin:28px auto;padding:0 22px}.intro{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:20px}h1{font-size:clamp(26px,4vw,34px);line-height:1.15;margin:0 0 6px}p{margin:0;color:var(--muted)}.status{border-radius:999px;background:#e0efe8;color:var(--green);padding:8px 13px;font-weight:700;max-width:100%}.status.bad{background:#fae7e3;color:var(--red)}.banner{background:#fff5dc;border:1px solid #efd79a;border-radius:12px;padding:14px 17px;margin:0 0 16px}.steps{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 18px}.step{font-size:13px;font-weight:650;color:var(--muted);padding:7px 10px;border:1px solid var(--line);border-radius:999px;background:#fff}.step.active{color:var(--green);border-color:#91c4aa;background:#e8f4ed}.grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:14px}.card{background:white;border:1px solid var(--line);border-radius:12px;padding:18px;box-shadow:0 2px 10px #14242d08;min-width:0}.metric{grid-column:span 3}.metric label{display:block;color:var(--muted);font-size:13px}.metric strong{font-size:clamp(22px,3vw,29px);display:block;margin-top:5px;overflow-wrap:anywhere}.metric em{font-style:normal;font-size:12px;color:var(--muted)}.wide{grid-column:span 6}.primary-flow{border-top:4px solid var(--green)}h2{font-size:18px;margin:0 0 5px}.section-note{margin-bottom:12px;font-size:13px}.buttons{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}button{border:1px solid #cbd6d0;background:#fff;color:var(--ink);padding:10px 13px;border-radius:8px;font:inherit;font-weight:650;cursor:pointer;min-height:44px}button:hover{border-color:var(--green);background:#f4faf6}button:focus-visible,input:focus-visible{outline:3px solid #e0a634;outline-offset:2px}button:disabled{opacity:.6;cursor:wait}button.primary{background:var(--green);color:white;border-color:var(--green)}button.primary:hover{background:#105d45}input{padding:10px;border:1px solid #aebcb5;border-radius:8px;width:100%;margin:5px 0 8px;font:inherit;min-height:44px}.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(150px,1fr);gap:10px;align-items:center;margin:9px 0}.note{font-size:12px;color:var(--muted)}.feedback{min-height:24px;color:var(--green);font-weight:650}.feedback.error{color:var(--red)}.metric-foot{display:block;margin-top:4px}table{width:100%;border-collapse:collapse;font-size:13px;min-width:520px}th,td{padding:10px 7px;text-align:left;border-bottom:1px solid var(--line)}th{color:var(--muted);font-weight:650;background:#f7f9f7}code{background:#eef2ef;padding:2px 5px;border-radius:4px}.table-wrap{overflow-x:auto}.impact{background:#f7faf8}.mobile-full{grid-column:span 12}@media(max-width:850px){.metric{grid-column:span 6}.wide{grid-column:span 12}}@media(max-width:520px){main{padding:0 14px;margin:20px auto}header{padding:16px 14px;align-items:flex-start;gap:12px;flex-direction:column}.intro{align-items:flex-start;flex-direction:column}.metric{grid-column:span 12}.row{grid-template-columns:1fr}.step{font-size:12px}.card{padding:15px}}</style></head><body>
<header><div class="brand">relay<span>·</span>autoops</div><small>Payment reliability demo · synthetic data</small></header><main><div class="intro"><div><h1>Salary day payment operations</h1><p>Follow the incident: send payments, simulate a gateway issue, switch to fallback, then restore.</p></div><div class="status ${degraded ? 'bad' : ''}" role="status" aria-live="polite">${statusLabel}</div></div>
${state.fallback ? '<div class="banner"><strong>Fallback is protecting new payment attempts.</strong> They are accepted into the demo queue and are not counted as settled payments. Clear the simulated failure, then disable fallback to restore normal processing.</div>' : ''}<nav class="steps" aria-label="Demo progress"><span class="step ${total === 0 ? 'active' : ''}">1 · Send payments</span><span class="step ${state.mode !== 'off' ? 'active' : ''}">2 · Simulate failure</span><span class="step ${state.fallback ? 'active' : ''}">3 · Enable fallback</span><span class="step ${state.mode === 'off' && !state.fallback ? 'active' : ''}">4 · Restore</span></nav><section class="grid" aria-label="Payment demo dashboard"><div class="card metric"><label>Settled payment success rate</label><strong>${rateLabel}</strong><em>Settled versus failed only · target ≥ 95%</em></div><div class="card metric"><label>Settled payments</label><strong>${successes}</strong><em>Completed successfully since app start</em></div><div class="card metric"><label>Queued for later</label><strong>${queued.length}</strong><em>Accepted during fallback; not settled yet</em></div><div class="card metric"><label>Failed value recorded</label><strong>Rs ${failedValue.toLocaleString('en-PK')}</strong><em>Historical failed attempts · session total</em></div>
<div class="card wide primary-flow"><h2>1. Send customer payments</h2><p class="section-note">Use a synthetic transfer amount. The batch sends 20 demo payments at Rs 15,000 each.</p><div class="row"><label for="amount">Transfer amount (PKR)</label><input id="amount" type="number" min="1" max="1000000" value="15000" inputmode="numeric"></div><div class="buttons"><button class="primary" onclick="pay()">Send one payment</button><button onclick="traffic()">Send 20 payments</button></div><p id="feedback" class="feedback" role="status" aria-live="polite"></p><p class="note">Synthetic data only. No external payment gateway is called.</p></div>
<div class="card wide"><h2>2. Simulate an incident and recover</h2><p class="section-note">Break the mock gateway, enable fallback, then clear failures and turn fallback off.</p><div class="buttons"><button onclick="mode('gateway_timeout')">Simulate gateway timeout</button><button onclick="mode('gateway_errors')">Simulate 60% gateway errors</button><button onclick="mode('app_errors')">Simulate app errors</button><button onclick="mode('off')">Clear simulated failures</button></div><div class="row"><span><strong>Fallback protection</strong><br><span class="note">Queues new attempts while the service recovers.</span></span><button onclick="fallback()">${state.fallback ? 'Disable fallback' : 'Enable fallback'}</button></div><p id="controlFeedback" class="feedback" role="status" aria-live="polite"></p><p class="note">Protected controls use <code>X-Simulate-Secret</code> and only affect mock behavior.</p></div>
<div class="card wide impact"><h2>Estimated exposure assumption</h2><p><b>${peakPaymentsPerMinute} payments per minute × Rs ${averagePaymentRupees.toLocaleString('en-PK')} average amount = Rs ${(peakPaymentsPerMinute * averagePaymentRupees).toLocaleString('en-PK')} at risk per failed minute.</b></p><p class="note">Illustrative assumption, not actual bank data or measured loss.</p></div><div class="card mobile-full"><h2>Current simulation status</h2><p><strong>Failure mode:</strong> ${modeLabel}</p><p><strong>Fallback:</strong> ${state.fallback ? 'On · new attempts queued' : 'Off'}</p><p class="note metric-foot">App errors: ${counts.app_error} · Gateway errors: ${gatewayErrors}</p><p class="note metric-foot">Counters above show recorded session totals, not a live rate.</p></div><div class="card mobile-full"><h2>Recent activity <span class="note">(latest 12 · Pakistan Standard Time)</span></h2><div class="table-wrap"><table><thead><tr><th scope="col">PKT</th><th scope="col">Event</th><th scope="col">Amount</th><th scope="col">Outcome</th></tr></thead><tbody>${rows || '<tr><td colspan="4">No activity yet. Start with a demo payment above.</td></tr>'}</tbody></table></div></div></section></main>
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
    if (!token) throw new Error('Open your presenter link to use the demo controls.');
    headers['X-Relay-Presenter'] = token;
  }
  let response;
  try { response = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body) }); }
  catch { throw new Error('Could not reach the demo server. Check that it is running and try again.'); }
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
      feedback.textContent = 'Payment failed. See recent activity for the cause.';
    } else {
      feedback.textContent = result.status === 'queued' ? 'Payment queued. Settlement is pending.' : 'Payment completed.';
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
  try { if (await request('/admin/simulate-failure', { mode: value }, true)) { await refreshDashboard(); document.getElementById('controlFeedback').textContent = value === 'off' ? 'Simulated failures cleared. Disable fallback too if you want normal processing restored.' : 'Failure simulation is active. Send payments to see its effect.'; } }
  catch (error) { const target = document.getElementById('controlFeedback'); target.classList.add('error'); target.textContent = error.message; }
  finally { setBusy(false); }
}

async function fallback() {
  if (busy) return;
  const enabled = !fallbackEnabled;
  setBusy(true);
  try { if (await request('/admin/fallback', { enabled }, true)) { fallbackEnabled = enabled; await refreshDashboard(); document.getElementById('controlFeedback').textContent = enabled ? 'Fallback enabled. New attempts will be queued as delayed.' : 'Fallback disabled. New attempts use the current mock gateway mode.'; } }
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
