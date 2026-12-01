// CommonJS loader bridge for cPanel Phusion Passenger / CloudLinux lsnode
// Sets production mode if unset and dynamically imports the bundled ESM server (server.js)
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
