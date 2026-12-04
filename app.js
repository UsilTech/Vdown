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

function getNewestMtimeMs(targetPath) {
  try {
    const stat = fs.statSync(targetPath);
    if (!stat.isDirectory()) return stat.mtimeMs;
    let newest = stat.mtimeMs;
    for (const entry of fs.readdirSync(targetPath)) {
      const childMtime = getNewestMtimeMs(path.join(targetPath, entry));
      if (childMtime > newest) newest = childMtime;
    }
    return newest;
  } catch {
    return 0;
  }
}

const distIndex = path.join(__dirname, 'dist', 'index.html');
const serverBundle = path.join(__dirname, 'server-dist.cjs');

const distMtime = getNewestMtimeMs(distIndex);
const frontendSourceMtime = Math.max(
  getNewestMtimeMs(path.join(__dirname, 'src')),
  getNewestMtimeMs(path.join(__dirname, 'public')),
  getNewestMtimeMs(path.join(__dirname, 'index.html')),
  getNewestMtimeMs(path.join(__dirname, 'vite.config.ts'))
);

if (!fs.existsSync(distIndex) || frontendSourceMtime > distMtime) {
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

const bundleMtime = getNewestMtimeMs(serverBundle);
const serverSourceMtime = Math.max(
  getNewestMtimeMs(path.join(__dirname, 'server.ts')),
  getNewestMtimeMs(path.join(__dirname, 'src', 'types.ts'))
);

if (!fs.existsSync(serverBundle) || serverSourceMtime > bundleMtime) {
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
