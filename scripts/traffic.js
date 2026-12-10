const target = process.env.RELAY_URL || 'http://127.0.0.1:8000';
const count = Math.max(1, Math.min(Number.parseInt(process.env.COUNT || '20', 10), 1000));
const amount = Math.max(1, Math.min(Number.parseInt(process.env.AMOUNT || '15000', 10), 1_000_000));

async function main() {
  let successes = 0;
  let failures = 0;
  for (let i = 0; i < count; i += 1) {
    const response = await fetch(`${target}/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    if (response.ok) successes += 1;
    else failures += 1;
  }
  console.log(`Sent ${count} synthetic payments: ${successes} successful, ${failures} failed.`);
}

main().catch((error) => {
  console.error(`Traffic generation failed: ${error.message}`);
  process.exitCode = 1;
});
