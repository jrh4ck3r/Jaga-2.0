// scripts/test_with_server.cjs
const cp = require('child_process');
const http = require('http');
const path = require('path');

function waitForServer(port = 3000, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        resolve();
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
  console.log('[Test Runner] Starting server process (node dist/server.cjs)...');
  const server = cp.spawn('node', ['dist/server.cjs'], {
    cwd: path.resolve(__dirname, '..'),
    stdio: ['ignore', 'inherit', 'inherit']
  });

  server.on('exit', (code, signal) => {
    console.log(`[Test Runner] Server process exited (code=${code}, signal=${signal})`);
  });

  try {
    await waitForServer(3000, 15000);
    console.log('[Test Runner] Server is up and accepting connections!\n');

    console.log('[Test Runner] Running sticker lookup test suite...');
    const testProcess = cp.spawnSync('node', ['scripts/test_sticker_lookup.cjs'], {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'inherit'
    });

    if (testProcess.status !== 0) {
      console.error(`[Test Runner] Tests failed with exit status ${testProcess.status}`);
      process.exit(testProcess.status || 1);
    } else {
      console.log('\n[Test Runner] All tests passed successfully!');
    }
  } catch (err) {
    console.error('[Test Runner] Error during execution:', err);
    process.exit(1);
  } finally {
    console.log('[Test Runner] Shutting down server process...');
    server.kill();
  }
}

main();
