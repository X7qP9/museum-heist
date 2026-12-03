/* Runs the smoke suite and records its exit code for the caller. */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const child = spawn(process.execPath, [path.join(__dirname, 'smoke.cjs')], { stdio: 'inherit' });

child.on('exit', (code, signal) => {
  const result = code === null ? `signal:${signal}` : String(code);
  fs.writeFileSync(path.join(__dirname, '..', 'smoke-exit.txt'), result);
  process.exit(code === null ? 1 : code);
});
