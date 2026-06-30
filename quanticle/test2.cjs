const http = require('http');

const req = http.request(
  'http://localhost:3000/api/generate-notebook',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  },
  (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => console.log('Status:', res.statusCode, 'Body:', data));
  }
);
req.write(JSON.stringify({ prompt: 'Simulate Brownian motion in 2D' }));
req.end();
