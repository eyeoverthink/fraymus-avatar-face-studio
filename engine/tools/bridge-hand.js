// The studio's hand on the Fraymus Bridge. The studio's own local server puts this on its page; the page itself and its builds are not changed.
// A picture, a sound or a film that is exported or saved here also goes on the shelf, a folder on this computer. What came over the bridge waits there, one press away.
// Copy of bridge/shelf/bridge-hand.js in the team repo. Change it there.
(() => {
  const set = JSON.parse(document.currentScript.dataset.set), HEAD = { 'x-fraymus-shelf': '1' }, KINDS = { png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', wav: 'audio', mp3: 'audio', ogg: 'audio', m4a: 'audio', flac: 'audio', mp4: 'video', webm: 'video' }
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e }
  const ask = async (path, how = {}) => { const r = await fetch(path, { ...how, headers: { ...HEAD, ...how.headers } }); if (!r.ok) throw Error((await r.json().catch(() => ({}))).error ?? `The shelf said no (${r.status})`); return r }
  const host = el('div'), root = host.attachShadow({ mode: 'open' }), tag = el('button', 'Shelf'), box = el('section'), said = el('p'), came = el('ul'), made = el('ul'), style = el('style')
  host.id = 'fraymus-shelf'; tag.type = 'button'; tag.setAttribute('aria-expanded', 'false'); said.setAttribute('role', 'status'); box.hidden = true; box.setAttribute('aria-label', 'The bridge shelf')
  style.textContent = `:host{all:initial}*{box-sizing:border-box}button{font:600 17px/1 "Barlow Condensed",sans-serif;cursor:pointer;border-radius:7px;border:2px solid #ffb35c;background:#ffb35c;color:#17142a;padding:8px 11px;min-height:38px}button.quiet{background:none;color:#f6ead0;border-color:#5a5280}button:focus-visible{outline:3px solid #fff;outline-offset:2px}button:disabled{opacity:.6;cursor:default}
.tag{position:fixed;z-index:2147483000;top:22px;right:${+set.right || 24}px;background:#17142a;color:#f6ead0;box-shadow:0 3px 10px #0006}section{position:fixed;z-index:2147483000;top:70px;right:${Math.max(16, (+set.right || 24) - 120)}px;width:min(400px,calc(100vw - 32px));max-height:min(560px,calc(100vh - 100px));overflow:auto;background:#17142a;color:#f6ead0;border:2px solid #ffb35c;border-radius:12px;padding:16px;font:400 16px/1.4 Barlow,system-ui,sans-serif;box-shadow:0 12px 40px #0009}section[hidden]{display:none}
h2{font:600 21px/1.1 "Barlow Condensed",sans-serif;margin:14px 0 8px}h2:first-of-type{margin-top:0}p{margin:0 0 6px;color:#cfc4e6}p.bad{color:#ffb0a0}ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}li{background:#241f3d;border-radius:8px;padding:9px 10px;display:grid;grid-template-columns:1fr auto auto;gap:4px 8px;align-items:center}li b{font-weight:500;overflow-wrap:anywhere}li small{grid-column:1/-1;color:#b9aed6;font-size:14px}
@media(max-width:1100px){.tag{top:auto;bottom:14px;right:auto;left:14px}section{top:auto;bottom:62px;right:auto;left:16px}}`
  tag.className = 'tag'; const h1 = el('h2', 'Came over the bridge'), h2 = el('h2', 'Made here'); box.append(said, h1, came, h2, made); root.append(style, tag, box)
  const tell = (words, bad) => { said.textContent = words; said.className = bad ? 'bad' : '' }

  // "host >>> #asset" looks inside the page's own shadow
  const find = (way) => { if (!way.startsWith('>>>')) return document.querySelector(way); for (const e of document.body.children) { const x = e !== host && e.shadowRoot?.querySelector(way.slice(3).trim()); if (x) return x } return null }
  async function use(x, button) {
    const to = set.takes[x.kind], input = to && find(to.to); if (!input) return tell('This studio has no place for that yet.', true)
    button.disabled = true
    try { const blob = await (await ask(`/api/shelf/${x.id}/data`)).blob(), bag = new DataTransfer(); bag.items.add(new File([blob], x.name, { type: x.mime })); if (to.accept) input.accept = to.accept; input.files = bag.files; input.dispatchEvent(new Event('change', { bubbles: true })); tell(`${x.name} is handed to the studio. ${to.says}`) } catch (e) { tell(e.message, true) }
    button.disabled = false
  }
  const row = (x) => { const li = el('li'), off = el('button', 'Remove', 'quiet'); li.append(el('b', x.name)); if (x.from !== 'here' && set.takes[x.kind]) { const u = el('button', 'Use it'); u.onclick = () => use(x, u); li.append(u) } else li.append(el('span'))
    off.onclick = async () => { if (off.textContent === 'Remove') { off.textContent = 'Sure?'; return setTimeout(() => { off.textContent = 'Remove' }, 4000) } try { await ask(`/api/shelf/${x.id}`, { method: 'DELETE' }); await look() } catch (e) { tell(e.message, true) } }
    li.append(off, el('small', `${{ image: 'Picture', audio: 'Sound', video: 'Film' }[x.kind]}, ${(x.size / 1048576).toFixed(1)} MB, ${new Date(x.when).toLocaleString()}`)); return li }
  let before = ''
  async function look() {
    try { const all = (await (await ask('/api/shelf')).json()).works, now = all.map((x) => x.id).join(); if (now === before) return; before = now; const a = all.filter((x) => x.from !== 'here'), b = all.filter((x) => x.from === 'here')
      came.replaceChildren(...(a.length ? a.map(row) : [el('p', 'Nothing yet. Send something here from the bridge.')])); made.replaceChildren(...(b.length ? b.map(row) : [el('p', 'Nothing yet. Export a picture, a sound or a film.')])); tag.textContent = all.length ? `Shelf ${all.length}` : 'Shelf' } catch (e) { tell(e.message, true) }
  }
  tag.onclick = () => { box.hidden = !box.hidden; tag.setAttribute('aria-expanded', String(!box.hidden)); if (!box.hidden) look() }
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { box.hidden = true; tag.setAttribute('aria-expanded', 'false'); tag.focus() } })

  // Every save on these pages is a link with a download name. It still saves as always; a copy of it goes on the shelf.
  const done = new Set()
  async function shelve(a) {
    const name = a.download, url = a.href; if (!KINDS[name?.split('.').at(-1)?.toLowerCase()] || !/^(blob|data):/.test(url) || done.has(url)) return; done.add(url); setTimeout(() => done.delete(url), 1000)
    try { const body = await (await fetch(url)).blob(); await ask(`/api/shelf/new?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body }); await look(); tell(`${name} is on the shelf. The bridge can carry it now.`); tag.textContent = 'On the shelf'; setTimeout(() => { before = ''; look() }, 2500) } catch (e) { tell(`${name} is saved, but not on the shelf: ${e.message}`, true) }
  }
  const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) shelve(this); return click.call(this) }
  document.addEventListener('click', (e) => { const a = e.composedPath().find((x) => x instanceof HTMLAnchorElement && x.hasAttribute('download')); if (a) shelve(a) }, true)
  document.body.append(host); look(); setInterval(() => { if (!document.hidden) look() }, 10000)
})()
