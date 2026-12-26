// A shelf on this computer where a studio that lives in the browser puts its finished pictures, sounds and films, so the Fraymus Bridge can carry them. Needs nothing installed.
// Files lie in <home>/.fraymus/shelf/<studio>, or in FRAYMUS_SHELF/<studio>. Nothing leaves this computer, and only a person on the studio's own page can remove one.
// Copy of bridge/shelf/bridge-shelf.mjs in the team repo. Change it there.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

const HAND = new URL('./bridge-hand.js', import.meta.url), MOST = 64 * 1024 * 1024, MANY = 300, ID = /^[\w-]{8,64}$/, is = (b, s, at = 0) => b.subarray(at, at + s.length).equals(Buffer.from(s, 'latin1'))
const KNOWN = [['image/png', 'png', (b) => is(b, '\x89PNG')], ['image/jpeg', 'jpg', (b) => is(b, '\xff\xd8\xff')], ['image/gif', 'gif', (b) => is(b, 'GIF8')], ['image/webp', 'webp', (b) => is(b, 'RIFF') && is(b, 'WEBP', 8)], ['audio/wav', 'wav', (b) => is(b, 'RIFF') && is(b, 'WAVE', 8)], ['audio/ogg', 'ogg', (b) => is(b, 'OggS')], ['audio/flac', 'flac', (b) => is(b, 'fLaC')], ['audio/mpeg', 'mp3', (b) => is(b, 'ID3') || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)], ['audio/mp4', 'm4a', (b) => is(b, 'ftypM4A', 4)], ['video/mp4', 'mp4', (b) => is(b, 'ftyp', 4)], ['video/webm', 'webm', (b) => is(b, '\x1a\x45\xdf\xa3')]]
const no = (status, message) => Object.assign(Error(message), { status })

// studio: its short name. page: { right, takes: { image: { to, says, accept } } } for bridge-hand.js
export function shelf(studio, page, dir = join(process.env.FRAYMUS_SHELF ?? join(homedir(), '.fraymus', 'shelf'), studio)) {
  mkdirSync(dir, { recursive: true, mode: 0o700 }); const file = (id, end) => join(dir, `${id}.${end}`)
  const list = () => readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => { try { return [JSON.parse(readFileSync(join(dir, f), 'utf8'))] } catch { return [] } }).sort((a, b) => b.when - a.when)
  function put(id, name, bytes, from) {
    const k = KNOWN.find(([, , fits]) => fits(bytes)); if (!k) throw no(415, 'Only a picture, a sound or a film goes on the shelf'); const all = list(); if (all.length >= MANY) throw no(507, `The shelf holds ${MANY} things. Remove some first`); if (all.some((x) => x.id === id)) throw no(409, 'That is on the shelf already')
    const clean = String(name ?? '').replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Untitled', x = { id, name: clean.toLowerCase().endsWith(`.${k[1]}`) ? clean : `${clean}.${k[1]}`, mime: k[0], kind: k[0].split('/')[0], size: bytes.length, when: Date.now(), from }
    writeFileSync(file(id, 'bin'), bytes, { mode: 0o600 }); writeFileSync(file(id, 'json'), JSON.stringify(x), { mode: 0o600 }); return x
  }
  const body = async (req) => { const parts = []; let n = 0; for await (const c of req) { n += c.length; if (n > MOST) throw no(413, 'That is over 64 MB'); parts.push(c) } return Buffer.concat(parts) }
  return {
    dir, list, put,
    // Written into the page, since a studio's own rules may allow no other script
    dress: (html) => { const s = String(html), tag = `<script data-set='${JSON.stringify(page).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;')}'>${readFileSync(HAND, 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`, at = s.lastIndexOf('</body>'); return at < 0 ? s + tag : s.slice(0, at) + tag + s.slice(at) },
    // Answers what is about the shelf and says true; anything else is the studio's own
    async answer(req, res) {
      const url = new URL(req.url, 'http://x'), path = url.pathname, m = /^\/api\/shelf(?:\/([\w-]+)(\/data)?)?$/.exec(path); if (!m) return false
      const send = (status, data, type = 'application/json') => { const b = type === 'application/json' ? Buffer.from(JSON.stringify(data)) : data; res.writeHead(status, { 'content-type': type, 'content-length': b.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin' }); res.end(b); return true }
      try {
        const { host, origin } = req.headers, port = req.socket.localPort; if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(host) || (origin && origin !== `http://${host}`)) throw no(403, 'Only this computer')
        if (req.headers['x-fraymus-shelf'] !== '1') throw no(403, 'The shelf is for the studio and the bridge'); const [, id, data] = m
        if (!id) { if (req.method !== 'GET') throw no(405, 'Only to read'); return send(200, { shelf: studio, works: list() }) }
        if (req.method === 'POST' && id === 'new' && !data) { if (!origin) throw no(403, 'Only from the studio itself'); return send(200, put(randomUUID(), url.searchParams.get('name'), await body(req), 'here')) }
        if (!ID.test(id)) throw no(400, 'That is not an id'); if (req.method === 'PUT' && !data) return send(200, put(id, url.searchParams.get('name'), await body(req), 'bridge'))
        const x = list().find((y) => y.id === id); if (!x) throw no(404, 'That is not on the shelf'); if (req.method === 'GET') return data ? send(200, readFileSync(file(id, 'bin')), x.mime) : send(200, x)
        if (req.method === 'DELETE' && !data) { if (!origin) throw no(403, 'Only a person on the studio\'s page can remove it'); rmSync(file(id, 'bin'), { force: true }); rmSync(file(id, 'json')); return send(200, { removed: id }) } throw no(405, 'The shelf can\'t do that')
      } catch (e) { return send(e.status ?? 500, { error: e.status ? e.message : 'The shelf could not do that' }) }
    },
  }
}
