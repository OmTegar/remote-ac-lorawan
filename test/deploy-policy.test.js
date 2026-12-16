const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const gateScript = path.resolve(__dirname, '../scripts/vercel-ignore.js');

function runGate(branch, databaseUrl) {
  const env = { ...process.env };
  if (branch === undefined) delete env.VERCEL_GIT_COMMIT_REF;
  else env.VERCEL_GIT_COMMIT_REF = branch;
  if (databaseUrl) env.DATABASE_URL = databaseUrl;
  else delete env.DATABASE_URL;
  return spawnSync(process.execPath, [gateScript], { env, encoding: 'utf8' });
}

test('Vercel allows main and only configured development previews', () => {
  assert.equal(runGate('main').status, 1);
  assert.equal(runGate('development').status, 0);
  assert.equal(runGate('development', 'postgresql://preview.example/test').status, 1);
  assert.equal(runGate('feature/example').status, 0);
  assert.equal(runGate(undefined).status, 0);
});
