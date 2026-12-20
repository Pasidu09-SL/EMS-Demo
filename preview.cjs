const fs = require('node:fs'),
  http = require('node:http'),
  path = require('node:path');
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.endsWith('/') && !path.extname(url.pathname)) {
    res.writeHead(308, { Location: url.pathname + '/' + url.search });
    res.end();
    return;
  }
  const file = path.resolve(
    __dirname,
    'out',
    '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''),
  );
  const mime = {
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.html': 'text/html',
    '.txt': 'text/plain',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
  };
  if (
    !file.startsWith(path.join(__dirname, 'out') + path.sep) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader('content-type', mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

module.exports = server;
if (require.main === module)
  server.listen(3100, '127.0.0.1', () => console.log('Open http://127.0.0.1:3100/login/'));
