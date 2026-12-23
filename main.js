(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

  /* Rough rock edge along the top of every layer */
  $$('.layer').forEach((el, n) => {
    const pts = [], N = 44, rnd = i => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1;
    for (let i = 0; i <= N; i++) {
      const y = 20 + Math.sin(i * .42 + n * 2.1) * 9 + Math.sin(i * .17 + n) * 5 + (rnd(i) - .5) * 11;
      pts.push(`${(i / N * 100).toFixed(2)}% ${y.toFixed(1)}px`);
    }
    el.style.setProperty('--edge', `polygon(${pts.join(',')},100% 100%,0 100%)`);
  });

  /* Backdrop */
  let canyon = null;
  try { canyon = Canyon.create($('#canyon')); } catch (e) { console.warn('No WebGL, showing the sky only.', e); }
  const FLOOR = .8, sky = new CometGame($('#comets'), { floor: .5, count: 6 });
  const mini = new CometGame($('#mini'), { mode: 'auto', count: 4, scale: .8 });
  let playing = false, goal = 0, p = 0, up = 0, mx = 0, my = 0, tx = 0, ty = 0, dirty = true, last = 0;
  const seen = new Set();
  const watch = new IntersectionObserver(es => es.forEach(e => { seen[e.isIntersecting ? 'add' : 'delete'](e.target); dirty = true; }), { rootMargin: '60px' });
  $$('.open').forEach(e => watch.observe(e)); watch.observe($('#mini'));

  const name = $('#name');
  const onScroll = () => {
    goal = Math.min(1, Math.max(0, scrollY / (root.scrollHeight - innerHeight || 1)));
    if (!calm && scrollY < innerHeight * 2.5) name.style.transform = `translateY(${scrollY * 1.55}px)`; // sinks behind the rim
  };
  let vw = 0, vh = 0;
  const resize = () => {
    const w = innerWidth, h = $('#canyon').clientHeight;
    if (w === vw && h === vh) return; vw = w; vh = h; // ignore mobile address-bar changes
    canyon?.resize(w, h); sky.resize(); mini.resize(); onScroll(); dirty = true;
  };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', resize);
  addEventListener('load', onScroll);
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; } });

  const stats = $('#stats');
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(.04, (ms - last) / 1000 || 0), t = ms / 1000; last = ms;
    const ease = calm ? 1 : 1 - Math.exp(-7 * dt), wantUp = playing ? 1 : 0, wp = goal, wx = calm ? 0 : tx, wy = calm ? 0 : ty;
    const moving = Math.abs(wp - p) + Math.abs(wantUp - up) + (Math.abs(wx - mx) + Math.abs(wy - my)) * .2 > .0006;
    if (moving) { p += (wp - p) * ease; up += (wantUp - up) * ease; mx += (wx - mx) * ease * .5; my += (wy - my) * ease * .5; dirty = true; }
    const visible = seen.has($('#top')) || seen.has($('#projects')) || seen.has($('#contact'));
    if (visible) {
      if (dirty) { canyon?.render(p, mx, my, up); }
      sky.night = Math.max(0, (p - .72) / .28);
      if (!calm || playing) sky.step(dt);
      if (!calm || playing || dirty) sky.draw(t);
      dirty = false;
    }
    if (seen.has($('#mini')) && !playing) { if (!calm) mini.step(dt); mini.draw(t); }
    if (!stats.textContent && canyon?.triangles) stats.textContent = `WebGL, ${canyon.triangles.toLocaleString('en-US')} triangles`;
    pet(dt, t);
  }

  /* Game */
  const hud = $('#hud'), over = $('#over'); let opener = null;
  const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'fire', ArrowDown: 'none' };
  function start(e) {
    opener = e?.currentTarget?.id === 'again' ? opener : e?.currentTarget;
    scrollTo({ top: 0, behavior: 'instant' }); goal = 0; playing = true; root.classList.add('playing');
    $('main').inert = true; hud.hidden = false; over.hidden = true;
    sky.floor = FLOOR; sky.resize(); sky.keys = {}; sky.reset('play'); document.activeElement?.blur();
  }
  function stop() {
    if (!playing) return;
    playing = false; root.classList.remove('playing'); $('main').inert = false; hud.hidden = true;
    sky.floor = .5; sky.resize(); sky.reset('ambient'); opener?.focus({ preventScroll: true });
  }
  sky.on.change = (s, l) => { if (sky.mode === 'play') { $('#score').textContent = s; $('#lives').textContent = l; } };
  sky.on.over = s => { $('#final').textContent = s; over.hidden = false; $('#again').focus(); };
  $$('[data-play]').forEach(b => b.addEventListener('click', start));
  $('#again').addEventListener('click', start); $('#exit').addEventListener('click', stop);
  addEventListener('keydown', e => {
    if (!playing) return;
    if (e.code === 'Escape') return stop();
    if (e.target.closest?.('button') && e.code === 'Space') return; // let focused buttons work
    if (KEYS[e.code]) { sky.keys[KEYS[e.code]] = true; e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (KEYS[e.code]) sky.keys[KEYS[e.code]] = false; });
  addEventListener('blur', () => { sky.keys = {}; });
  $$('.pad button').forEach(b => {
    const set = v => e => { e.preventDefault(); sky.keys[b.dataset.k] = v; };
    b.addEventListener('pointerdown', set(true));
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, set(false)));
    b.addEventListener('contextmenu', e => e.preventDefault());
  });

  /* Layered view of Noted turns with the pointer */
  const stack = $('#stack');
  if (!calm) {
    stack.addEventListener('pointermove', e => {
      const r = stack.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      stack.style.setProperty('--ry', -26 + x * 30 + 'deg'); stack.style.setProperty('--rx', 16 - y * 24 + 'deg');
    });
    stack.addEventListener('pointerleave', () => { stack.style.removeProperty('--ry'); stack.style.removeProperty('--rx'); });
  }

  /* Terminal. Files are read from the page itself, so there is one copy of the content. */
  const out = $('#out'), cmd = $('#cmd'), past = []; let at = 0;
  const txt = (e, s) => e.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() || '';
  const bullets = e => [...e.querySelectorAll('li')].map(l => '- ' + l.textContent.trim());
  const FILES = {
    'about.md': () => [...$$('.bio > p').map(p => p.textContent), '', txt(document, '.edu h3'), txt(document, '.edu > p')],
    'work.log': () => $$('.work .layer').flatMap(c => [`* ${txt(c, 'h3')}`, `| ${txt(c, '.org')}`, `| ${[...c.querySelectorAll('.when p')].map(p => p.textContent).join(', ')}`]),
    'research.md': () => [txt(document, '.lead h3'), ...bullets($('.lead'))],
    'projects.md': () => $$('.project').flatMap(e => [txt(e, 'h3'), ...bullets(e), '']),
    'skills.json': () => JSON.stringify(Object.fromEntries($$('.cols > div').map(d => [txt(d, 'h3'), [...d.querySelectorAll('li')].map(l => l.firstChild.textContent.trim())])), null, 1).split('\n'),
    'contact.txt': () => ['rasminahmed01@gmail.com', 'linkedin.com/in/rasminahmed', 'github.com/rasminahmed', '+1 (386) 506-9732'],
  };
  const goTo = id => { $(id).scrollIntoView(); return `Opening ${id.slice(1)}`; };
  const COMMANDS = {
    help: () => ['ls              list files', 'cat <file>      read one', 'open <section>  work, research, projects, skills, contact', 'play            start the comet game', 'whoami, history, clear', 'Tab completes, up and down recall'],
    ls: () => Object.keys(FILES).join('  '),
    cat: f => !f ? 'usage: cat <file>' : Object.hasOwn(FILES, f) ? FILES[f]() : `cat: ${f}: no such file. Try ls`,
    open: s => ['work', 'research', 'projects', 'skills', 'contact'].includes(s) ? goTo('#' + s) : 'usage: open work|research|projects|skills|contact',
    whoami: () => 'Rasmin Ahmed, software engineer',
    history: () => past.map((c, i) => `${i + 1}  ${c}`),
    play: () => { setTimeout(start, 250); return 'Launching. Esc to exit'; },
    sudo: (...a) => a.join(' ').startsWith('hire') ? ['Permission granted.', 'Next step: rasminahmed01@gmail.com'] : 'Nice try. The only thing sudo can do here is hire rasmin',
    vim: () => 'Opened and closed vim for you. You are welcome.',
    clear: () => { out.textContent = ''; return []; },
  };
  const print = (text, cls = '') => { const p = document.createElement('p'); p.textContent = text || '\u00a0'; p.className = cls; out.append(p); };
  function exec(raw) {
    const line = raw.trim(); if (!line) return;
    past.push(line); at = past.length;
    const [name, ...args] = line.split(/\s+/), key = name.toLowerCase();
    if (key !== 'clear') print(line, 'cmd');
    [Object.hasOwn(COMMANDS, key) ? COMMANDS[key](...args) : `${name}: command not found. Try help`].flat().forEach(l => print(l));
    out.scrollTop = out.scrollHeight;
  }
  $('#shell').addEventListener('submit', e => { e.preventDefault(); exec(cmd.value); cmd.value = ''; });
  $$('.chips button').forEach(b => b.addEventListener('click', () => exec(b.textContent)));
  cmd.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      at = Math.max(0, Math.min(past.length, at + (e.key === 'ArrowUp' ? -1 : 1))); cmd.value = past[at] || ''; e.preventDefault();
    } else if (e.key === 'Tab' && cmd.value.trim() && !e.shiftKey) {
      const w = cmd.value.split(' '), hit = (w.length > 1 ? Object.keys(FILES) : Object.keys(COMMANDS)).find(k => k.startsWith(w.at(-1)) && k !== w.at(-1));
      if (hit) { w[w.length - 1] = hit; cmd.value = w.join(' '); e.preventDefault(); }
    }
  });

  /* Current section in the nav */
  const links = $$('.bar a');
  const spy = new IntersectionObserver(es => es.forEach(e => {
    const l = links.find(a => a.hash === '#' + e.target.id); if (!l) return;
    if (e.isIntersecting) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current');
  }), { rootMargin: '-45% 0px -54% 0px' });
  $$('main > section').forEach(s => spy.observe(s));

  $('#copy').addEventListener('click', async e => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText('rasminahmed01@gmail.com'); b.textContent = 'Email copied'; }
    catch { b.textContent = 'Select the address above to copy'; }
    setTimeout(() => { b.textContent = 'Copy email'; }, 2200);
  });

  /* Pixel comet that tags along with the mouse */
  const box = $('#pet'), say = $('#pet p'), petOn = !calm && matchMedia('(hover:hover) and (pointer:fine)').matches;
  const ART = [
    '..............pp..','............ppp...','.........pppp...p.','....wwwwppp...pp..','..wwwwwwwpp.ppp...','.wwwwwwwwwppp.....',
    '.wwkwwwkwwbpp.....','.wwkwwwkwwbp......','.wwwwwwwwwb.......','.wcwwkwwcwb.......','..wwwwwwwb........','...bwwwbb.........','.....bb...........','..................'];
  const INK = { w: '#fff3b8', b: '#ffd84d', p: '#ff8fbe', k: '#2a0d3f', c: '#ff9f6e' };
  const pg = $('#pet canvas').getContext('2d');
  ART.forEach((row, y) => [...row].forEach((c, x) => { if (INK[c]) { pg.fillStyle = INK[c]; pg.fillRect(x, y, 1, 1); } }));
  let px = -80, py = 200, gx = null, gy = 0, timer;
  if (petOn) {
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; if (gx === null) box.style.display = playing ? '' : 'block'; box.style.opacity = e.target.closest?.('.term') ? 0 : 1; gx = e.clientX + 26; gy = e.clientY + 22; });
    addEventListener('click', e => {
      if (e.target.closest('a,button,label,input,.term') || playing) return;
      say.textContent = ['Whoosh!', 'Hi!', 'Wheee!', 'Follow me!', 'Pew pew!'][Math.random() * 5 | 0];
      say.style.opacity = 1; clearTimeout(timer); timer = setTimeout(() => { say.style.opacity = 0; }, 1300);
    });
  }
  function pet(dt, t) {
    if (gx === null || playing) return;
    const k = 1 - Math.exp(-5 * dt); px += (Math.min(gx, innerWidth - 60) - px) * k; py += (Math.min(gy, innerHeight - 50) - py) * k;
    box.style.transform = `translate(${px.toFixed(1)}px,${(py + Math.sin(t * 4) * 3).toFixed(1)}px)`;
  }

  resize(); requestAnimationFrame(frame);
})();
