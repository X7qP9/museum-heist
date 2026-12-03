/* Runs the production build and records its exit code. */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const child = spawn('npm.cmd', ['run', 'build'], { stdio: 'inherit', shell: true });

child.on('exit', (code, signal) => {
  const result = code === null ? `signal:${signal}` : String(code);
  fs.writeFileSync(path.join(__dirname, '..', 'build-exit.txt'), result);
  process.exit(code === null ? 1 : code);
});
