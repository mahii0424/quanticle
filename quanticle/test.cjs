const http = require('http');

const req = http.request(
  'http://localhost:3000/api/research-task',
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
req.write(JSON.stringify({ taskType: 'systematic-review', input: 'PCR' }));
req.end();
