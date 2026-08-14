// Mock Fast2SMS gateway for E2E tests. Captures every request it receives and
// appends a line to LOG_FILE (default: os.tmpdir()/forlok-mock-gateway.log).
//   node tests/mock-gateway.js [port] [logFile]

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const port = Number(process.argv[2] || 5099);
const logFile = process.argv[3] || path.join(os.tmpdir(), 'forlok-mock-gateway.log');

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const entry = JSON.stringify({ at: new Date().toISOString(), url: req.url, auth: req.headers.authorization || null, body: body ? JSON.parse(body) : null });
    fs.appendFileSync(logFile, entry + '\n');
    console.log('GATEWAY', entry);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ return: true, request_id: 'mock-e2e', message: 'OTP sent successfully' }));
  });
});

server.listen(port, '127.0.0.1', () => console.log(`mock gateway on 127.0.0.1:${port} -> ${logFile}`));