const target = process.env.RELAY_URL || 'http://127.0.0.1:8000';
const secret = process.env.SIMULATE_FAILURE_SECRET;
const action = process.argv[2];
const valid = ['timeout', 'errors', 'app', 'off', 'fallback', 'recover', 'reset'];

if (!secret) throw new Error('Set SIMULATE_FAILURE_SECRET in the environment first.');
if (!valid.includes(action)) throw new Error(`Usage: node scripts/control.js <${valid.join('|')}>`);

const requests = {
  timeout: ['/admin/simulate-failure', { mode: 'gateway_timeout' }],
  errors: ['/admin/simulate-failure', { mode: 'gateway_errors' }],
  app: ['/admin/simulate-failure', { mode: 'app_errors' }],
  off: ['/admin/simulate-failure', { mode: 'off' }],
  fallback: ['/admin/fallback', { enabled: true }],
  recover: ['/admin/fallback', { enabled: false }],
  reset: ['/admin/reset', {}],
};

async function main() {
  const [path, body] = requests[action];
  const response = await fetch(`${target}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Simulate-Secret': secret },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`Control request failed with HTTP ${response.status}: ${result.error || 'unknown error'}`);
  console.log(`Demo control applied: ${action}.`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
