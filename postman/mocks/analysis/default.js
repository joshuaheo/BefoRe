// Local test stand-in for AnalyzeRequest / AnalyzeResponse at upstream 600e01b.
// Synthetic scenarios model transport behavior, never Gemini classification quality.
const http = require('node:http');
let scenario = 'success';
let observed = null;
const server = http.createServer(async (req, res) => {
  const send = (status, body) => { res.writeHead(status, {'Content-Type':'application/json'}); res.end(JSON.stringify(body)); };
  const url = new URL(req.url, 'http://127.0.0.1');
  let body = req.body;
  if (body === undefined && req.method === 'POST') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try { body = JSON.parse(raw || '{}'); } catch { return send(400,{}); }
  }
  if (req.method === 'POST' && url.pathname === '/__test/scenario') {
    scenario = body.name; return send(200,{scenario});
  }
  if (req.method === 'GET' && url.pathname === '/__test/observed') return send(200,observed);
  if (req.method !== 'POST' || url.pathname !== '/api/analyze') return send(501,{error:'Not modeled'});
  observed = {body,hasDemoToken:!!req.headers['x-demo-token']};
  if (!body || !Array.isArray(body.items) || !body.items.length || body.items.length > 10) return send(400,{});
  const selected = scenario;
  if (selected.startsWith('status-')) return send(Number(selected.slice(7)),{});
  if (selected === 'slow') await new Promise(resolve=>setTimeout(resolve,250));
  if (selected === 'malformed') { res.writeHead(200,{'Content-Type':'text/html'}); return res.end('<html>not JSON</html>'); }
  const results = body.items.map(item=>({
    id:item.id, analysisStatus:'SUCCEEDED', reviewPriority:'LOW', categories:[],
    reason:'Synthetic HTTP contract test', evidence:[], analysisScope:'Synthetic stand-in only',
    policyVersion:body.policyVersion, statusDetail:null,
  }));
  if (selected === 'missing') results.pop();
  if (selected === 'duplicate') results[1] = results[0];
  if (selected === 'foreign') results[0].id = 'unknown-id';
  if (selected === 'bad-status') results[0].analysisStatus = 'UNKNOWN';
  return send(200,{policyVersion:selected==='policy'?'unknown-policy':body.policyVersion,results});
});
server.listen(process.env.PORT);
