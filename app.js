// Entry point for cPanel Node.js App (Phusion Passenger / CloudLinux lsnode)
try {
  process.chdir(__dirname);
} catch {}

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

(async () => {
  try {
    await import('./server.mjs');
  } catch (err) {
    console.error('Failed to start VDOWN server:', err);
    process.exit(1);
  }
})();
