// Entry point for cPanel Node.js App (Phusion Passenger / CloudLinux lsnode)
try {
  process.chdir(__dirname);
} catch {}

process.env.VDOWN_PRODUCTION = '1';
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

require('./server-dist.cjs');
