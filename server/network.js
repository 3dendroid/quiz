// Адрес, который зашивается в QR-код: IP ноутбука в домашней сети.
const os = require('os');

function lanIp() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const addr of list || []) {
      if (addr.family === 'IPv4' && !addr.internal) return addr.address;
    }
  }
  return 'localhost';
}

function lanUrl(port) {
  return process.env.PUBLIC_URL || `http://${lanIp()}:${port}`;
}

module.exports = { lanUrl };
