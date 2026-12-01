// CommonJS loader bridge for cPanel Phusion Passenger / CloudLinux lsnode
// Ensures cwd matches the app root, sets production mode, and imports server.js
try {
  process.chdir(__dirname);
} catch {}

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

(async () => {
  try {
    await import('./server.js');
  } catch (err) {
    console.error('Failed to start VDOWN server:', err);
    process.exit(1);
  }
})();
