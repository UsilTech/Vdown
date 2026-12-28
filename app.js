// Entry point for cPanel Node.js App (Phusion Passenger / CloudLinux lsnode)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

try {
  process.chdir(__dirname);
} catch {}

process.env.VDOWN_PRODUCTION = '1';
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

function updateHashForPath(hash, targetPath, contents) {
  try {
    const stat = fs.statSync(targetPath);
    if (!stat.isDirectory()) {
      hash.update(path.relative(__dirname, targetPath));
      hash.update('\0');
      if (contents) {
        hash.update(fs.readFileSync(targetPath));
      } else {
        hash.update(String(stat.size));
      }
      hash.update('\0');
      return;
    }
    const entries = fs.readdirSync(targetPath).sort();
    for (const entry of entries) {
      updateHashForPath(hash, path.join(targetPath, entry), contents);
    }
  } catch {}
}

function computeHash(specs) {
  const hash = crypto.createHash('sha256');
  for (const [targetPath, contents] of specs) {
    updateHashForPath(hash, targetPath, contents);
  }
  return hash.digest('hex');
}

function readHashFile(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8').trim();
  } catch {
    return '';
  }
}

const distDir = path.join(__dirname, 'dist');
const distIndex = path.join(distDir, 'index.html');
const distHashFile = path.join(distDir, '.build-hash');
const serverBundle = path.join(__dirname, 'server-dist.cjs');
const serverHashFile = path.join(__dirname, 'server-dist.cjs.hash');

const frontendHash = computeHash([
  [path.join(__dirname, 'src'), true],
  [path.join(__dirname, 'index.html'), true],
  [path.join(__dirname, 'vite.config.ts'), true],
  [path.join(__dirname, 'public'), false],
]);

if (!fs.existsSync(distIndex) || readHashFile(distHashFile) !== frontendHash) {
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
  try {
    fs.writeFileSync(distHashFile, frontendHash, 'utf8');
  } catch {}
}

const serverHash = computeHash([
  [path.join(__dirname, 'server.ts'), true],
  [path.join(__dirname, 'src', 'types.ts'), true],
]);

if (!fs.existsSync(serverBundle) || readHashFile(serverHashFile) !== serverHash) {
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
  try {
    fs.writeFileSync(serverHashFile, serverHash, 'utf8');
  } catch {}
}

require(serverBundle);

