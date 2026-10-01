const cp = require('child_process');
const http = require('http');
const path = require('path');

function waitForServer(port = 3000, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      const req = http.get(`http://127.0.0.1:${port}/api/config`, (res) => {
        if (res.statusCode === 200) {
          resolve();
        } else {
          setTimeout(check, 300);
        }
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Server did not start within ${timeoutMs}ms`));
        } else {
          setTimeout(check, 300);
        }
      });
      req.end();
    }
    check();
  });
}

async function main() {
  console.log('[Runner] Starting Jaga Server (node dist/server.cjs)...');
  const server = cp.spawn('node', ['dist/server.cjs'], {
    cwd: path.resolve(__dirname, '..'),
    stdio: ['ignore', 'inherit', 'inherit']
  });

  server.on('exit', (code, signal) => {
    console.log(`[Runner] Server process exited (code=${code}, signal=${signal})`);
  });

  try {
    await waitForServer(3000, 20000);
    console.log('[Runner] Jaga server is up and listening on port 3000!\n');

    console.log('================================================================');
    console.log('PHASE 1: RUNNING ALL SECURITY HARDENING TESTS (TEST 1 - 5)');
    console.log('================================================================');
    const secSuite = cp.spawnSync('node', ['scripts/run_all_security_tests.cjs'], {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'inherit'
    });

    if (secSuite.status !== 0) {
      throw new Error(`Security test suite failed with exit code ${secSuite.status}`);
    }

    console.log('\n================================================================');
    console.log('PHASE 2: RUNNING END-TO-END FLOW TESTS (B2C & B2B FLOWS)');
    console.log('================================================================');
    const e2eSuite = cp.spawnSync('node', ['scripts/test_e2e_flows.cjs'], {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf-8'
    });

    console.log(e2eSuite.stdout);
    if (e2eSuite.status !== 0) {
      console.error(e2eSuite.stderr);
      throw new Error(`E2E flow test suite failed with exit code ${e2eSuite.status}`);
    }

    console.log('\n================================================================');
    console.log('ALL PHASES SUCCEEDED WITH 100% PASS RATE');
    console.log('================================================================');
  } catch (err) {
    console.error('[Runner] Error during test execution:', err);
    process.exit(1);
  } finally {
    console.log('[Runner] Shutting down Jaga server process...');
    server.kill();
  }
}

main();
