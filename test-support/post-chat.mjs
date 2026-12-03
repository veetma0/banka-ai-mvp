import { Readable } from 'node:stream';

// Dispatch through the real request handler without opening a listening port.
export function postChat(server, input, cookie = '') {
  const req = Readable.from([Buffer.from(JSON.stringify(input))]);
  Object.assign(req, {
    method: 'POST', url: '/api/chat',
    headers: {host: 'localhost', 'content-type': 'application/json', cookie},
    socket: {remoteAddress: '127.0.0.1'},
  });
  return new Promise(resolve => {
    const headers = {};
    server.emit('request', req, {
      setHeader(name, value) { headers[name] = value; },
      writeHead(status) { this.status = status; this.headersSent = true; },
      end(value) {
        resolve({status: this.status, data: JSON.parse(value), cookie: headers['Set-Cookie']?.split(';')[0]});
      },
    });
  });
}
