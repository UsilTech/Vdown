// Entry point for cPanel Node.js App (Phusion Passenger / CloudLinux lsnode)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

try {
  process.chdir(__dirname);
} catch {}

process.env.VDOWN_PRODUCTION = '1';
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

const distIndex = path.join(__dirname, 'dist', 'index.html');
const serverBundle = path.join(__dirname, 'server-dist.cjs');

if (!fs.existsSync(distIndex)) {
  const localViteBin = path.join(__dirname, 'node_modules', 'vite', 'bin', 'vite.js');
  const viteBin = fs.existsSync(localViteBin)
    ? localViteBin
    : path.join(path.dirname(require.resolve('vite')), '..', '..', 'bin', 'vite.js');

  execFileSync(process.execPath, [viteBin, 'build'], {
    cwd: __dirname,
    stdio: 'inherit',
    env: {
      ...process.env,
      MALLOC_ARENA_MAX: '2',
      RAYON_NUM_THREADS: '1',
      TOKIO_WORKER_THREADS: '1',
      GOMAXPROCS: '1',
      UV_THREADPOOL_SIZE: '2',
      NODE_OPTIONS: '--max-old-space-size=512',
    },
  });
}

if (!fs.existsSync(serverBundle)) {
  process.env.MALLOC_ARENA_MAX = process.env.MALLOC_ARENA_MAX || '2';
  process.env.GOMAXPROCS = process.env.GOMAXPROCS || '1';
  require('esbuild').buildSync({
    entryPoints: [path.join(__dirname, 'server.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    outfile: serverBundle,
  });
}

require(serverBundle);
