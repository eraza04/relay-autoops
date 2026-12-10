const { setTimeout: sleep } = require('node:timers/promises');

const target = 'https://relay-autoops-eraza04-20261210.azurewebsites.net';
const secret = process.env.SIMULATE_FAILURE_SECRET;

async function request(path, options = {}) {
  return fetch(new URL(path, target), {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
}

async function setMode(mode) {
  const response = await request('/admin/simulate-failure', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-simulate-secret': secret },
    body: JSON.stringify({ mode }),
  });
  if (!response.ok) throw new Error(`Simulation control returned HTTP ${response.status}.`);
}

async function main() {
  if (!secret) throw new Error('Set the demo app’s secret in the environment.');
  const healthy = await request('/health');
  if (!healthy.ok || (await healthy.json()).status !== 'healthy') {
    throw new Error('The deployed Relay app must be healthy before inducing an incident.');
  }

  let failures = 0;
  try {
    await setMode('gateway_timeout');
    for (let index = 0; index < 10; index += 1) {
      const response = await request('/payments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ amount: 15000 }),
      });
      if (response.status === 502 && (await response.json()).reason === 'timeout') failures += 1;
      await sleep(250);
    }
  } finally {
    await setMode('off');
  }
  const restored = await request('/health');
  console.log(JSON.stringify({ gatewayTimeoutPayments: failures, restoredHealthHttp: restored.status }));
  if (failures <= 5 || !restored.ok) throw new Error('Baseline failure or restoration did not meet the expected result.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
