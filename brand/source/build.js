// Runs the website and the services behind it on 127.0.0.1, photographs its pages and draws the banner.
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync, spawn } = require('child_process');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer-core');

const root = path.join(__dirname, '../..');
const out = path.join(__dirname, 'out');
const sibling = (variable, name) => path.resolve(process.env[variable] || path.join(root, '..', name));
const database = sibling('DATABASE_DIR', 'database');
const api = sibling('API_SERVICE_DIR', 'api-service');
const mail = sibling('MAIL_SERVICE_DIR', 'mail-service');
const email = sibling('EMAIL_SERVICE_DIR', 'email-service');
const HOST = '127.0.0.1';
// The window's inner width in CSS pixels: narrow enough to read at README size, wide enough for the desktop layout.
const PAGE = { width: 960, height: Math.round(584 * 960 / 1072), scale: 1072 / 960 };

// The services get only these from the shell, so a developer's database or keys never reach them.
const env = Object.fromEntries(['PATH', 'HOME', 'JAVA_HOME', 'TMPDIR'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
// Without a valid locale, PostgreSQL on macOS refuses to start.
env.LC_ALL = 'C';

const freePort = () => new Promise((resolve) => {
  const server = net.createServer().listen(0, HOST, () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

// What the cleanup ends or deletes: the temporary folder, the programs still running and the browser, as its launch's promise.
let work;
const running = [];
let launch;

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
let cleaning;
// Every caller shares one cleanup, so a second Ctrl-C waits for the first instead of cutting it short.
const cleanUp = () => cleaning ??= (async () => {
  console.log('Stopping the services and deleting the temporary folder');
  // PostgreSQL stops at once on SIGINT. On SIGTERM it waits for its clients to leave.
  for (const { child } of running) child.kill('SIGINT');
  // A program that still runs could write into the folder again, so all of them end before it is deleted.
  await Promise.allSettled([launch?.then((browser) => browser.close()), ...running.map((program) => program.end)]);
  fs.rmSync(work, { recursive: true, force: true });
  for (const signal of SIGNALS) process.off(signal, interrupted);
})();
async function interrupted(signal) {
  await cleanUp();
  process.kill(process.pid, signal);
}
// Called after each wait for a program, so nothing new starts once the cleanup has begun.
function stopIfInterrupted() {
  if (cleaning) throw new Error('Interrupted');
}

function track(name, child, log) {
  const program = { name, child, log };
  program.end = new Promise((resolve) => {
    const end = (how) => { program.ended = how; resolve(); };
    child.on('exit', (code, signal) => end(signal || `exit code ${code}`));
    // A program that cannot start gives an error and no exit. Unhandled, it would end this script before its cleanup.
    child.on('error', (error) => end(error.message));
  });
  running.push(program);
  return program;
}

// Unlike execFileSync, this lets a signal sent to this script alone be handled while the program still runs.
async function run(command, args, options) {
  const program = track(command, spawn(command, args, options));
  await program.end;
  running.splice(running.indexOf(program), 1);
  stopIfInterrupted();
  if (program.child.exitCode !== 0) throw new Error(`Command failed (${program.ended}): ${command} ${args.join(' ')}`);
}

function start(name, command, args, options) {
  const log = path.join(out, `${name}.log`);
  const fd = fs.openSync(log, 'w');
  track(name, spawn(command, args, { ...options, stdio: ['ignore', fd, fd] }), log);
  fs.closeSync(fd);
}

async function waitUntil(isReady, what) {
  for (let tries = 0; tries < 240; tries++) {
    const ready = await isReady();
    stopIfInterrupted();
    const dead = running.find((program) => program.ended);
    if (dead) throw new Error(`${dead.name} stopped (${dead.ended}). See ${dead.log}`);
    if (ready) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${what} did not start. See the logs in ${out}`);
}

const listening = (port) => waitUntil(() => new Promise((resolve) => {
  const socket = net.connect(port, HOST, () => { socket.destroy(); resolve(true); });
  socket.on('error', () => resolve(false));
}), `The service on port ${port}`);

async function jar(dir) {
  await run('mvn', ['-B', '-q', '-ntp', 'clean', 'package', '-DskipTests'], { cwd: dir, env, stdio: 'inherit' });
  const name = fs.readdirSync(path.join(dir, 'target')).find((f) => f.endsWith('.jar'));
  return path.join(dir, 'target', name);
}

// The website is installed, built and served with the Node and pnpm its own checks use.
const inFlox = (...command) => ['flox', ['activate', '-d', root, '--', ...command]];

// Built from a copy of the tracked files, so no .env file of the developer's is read and none of their build output is replaced.
async function buildSite(dir, siteEnv) {
  for (const file of execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0')) {
    if (!file || file.startsWith('brand/')) continue;
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(dir, file));
  }
  await run(...inFlox('pnpm', 'install', '--frozen-lockfile', '--silent'), { cwd: dir, env, stdio: 'inherit' });
  await run(...inFlox('pnpm', 'build'), { cwd: dir, env: siteEnv, stdio: 'inherit' });
}

// CHROME names the browser; otherwise the headless shell Playwright installed is used.
function chrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const cache of [`${process.env.HOME}/Library/Caches/ms-playwright`, `${process.env.HOME}/.cache/ms-playwright`]) {
    if (!fs.existsSync(cache)) continue;
    for (const build of fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
      for (const sub of fs.readdirSync(path.join(cache, build))) {
        const exe = path.join(cache, build, sub, 'chrome-headless-shell');
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  throw new Error('no headless Chrome found: set CHROME to its path');
}

// The title of the problem in sample-problem.sql.
const SAMPLE = 'Two Sum';
const PRICE = /\$\s*\d/;
const ADDRESS = /\S+@\S+\.\w+/;

// What must be in none of the banner's pictures, checked in the page at the moment it is photographed.
function forbidden(price, address) {
  const header = document.querySelector('header');
  const visible = (el) => {
    const box = el.getBoundingClientRect();
    // What has scrolled under the solid header is not in the picture.
    const roof = header.contains(el) ? 0 : header.getBoundingClientRect().bottom;
    return box.bottom > roof && box.top < innerHeight && box.width > 0 && getComputedStyle(el).visibility !== 'hidden';
  };
  const found = [];
  // Hiding the logos must not have taken the rest of the page with them.
  if (!visible(document.querySelector('header a'))) found.push('a blank page');
  if ([...document.querySelectorAll('img[src*="/logos/"]')].some(visible)) found.push('a company logo');
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (!visible(node.parentElement)) continue;
    // The page builds a price from several pieces of text, so the whole paragraph is read.
    const { textContent } = node.parentElement.closest('p') || node.parentElement;
    if (new RegExp(price).test(textContent)) found.push('a price');
    if (new RegExp(address).test(textContent)) found.push('an email address');
  }
  return found;
}

// Photographs the running website: the still, and each view's frames as [file, seconds].
async function photograph(browser, site, subscribers) {
  const tab = await browser.newPage();
  await tab.setViewport({ width: PAGE.width, height: PAGE.height, deviceScaleFactor: PAGE.scale });
  await tab.setRequestInterception(true);
  // The email in the sample's frame loads the organization's avatar from GitHub. This is the same picture.
  const avatar = fs.readFileSync(path.join(__dirname, 'assets/avatar.png'));
  tab.on('request', (r) => {
    if (r.url().startsWith(`${site}/`) || r.url().startsWith('data:')) return r.continue();
    if (r.url().endsWith('/assets/brand/avatar.png')) return r.respond({ contentType: 'image/png', body: avatar });
    return r.abort();
  });
  const open = async () => {
    await tab.goto(`${site}/`, { waitUntil: 'load' });
    // The header is made solid because the text scrolled under the see-through one smears into the picture.
    // The plan cards' shadow reaches past their section, into the top of the next view.
    await tab.addStyleTag({ content: 'html{scroll-behavior:auto!important}::-webkit-scrollbar{display:none}header{background:#fff!important;backdrop-filter:none!important}#plans *{box-shadow:none!important}section>div:has(img[src*="/logos/"]){visibility:hidden}' });
    await tab.evaluate(() => document.fonts.ready);
    // The form ignores typing until React has taken over the server's page.
    await tab.waitForFunction(() => Object.keys(document.querySelector('form')).some((k) => k.startsWith('__react')));
    // The website sandboxes the sample's frame, so forbidden() cannot read it from the page.
    const sample = await (await tab.$('iframe')).contentFrame();
    const text = await sample.evaluate(() => document.body.innerText);
    if (!text.includes(SAMPLE)) throw new Error(`The sample problem frame does not show ${SAMPLE}. It reads: ${text.trim().slice(0, 200)}`);
    if (PRICE.test(text) || ADDRESS.test(text)) throw new Error('The sample problem would show a price or an email address');
  };
  let count = 0;
  const shot = async (seconds) => {
    // A scroll starts the header's transition only once the page has painted it.
    await tab.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.all(document.getAnimations().map((a) => a.finished));
    });
    const found = await tab.evaluate(forbidden, PRICE.source, ADDRESS.source);
    if (found.length) throw new Error(`The page would show ${[...new Set(found)].join(', ')}`);
    const file = `page-${String(count++).padStart(2, '0')}.png`;
    await tab.screenshot({ path: path.join(out, file) });
    return [file, seconds];
  };

  // The scroll position that puts an element just below the sticky header.
  const under = (element) => element.evaluate((el) => (
    Math.round(el.getBoundingClientRect().top + scrollY - document.querySelector('header').offsetHeight - 4)));
  const reading = (text) => tab.evaluateHandle((wanted) => {
    const found = [...document.querySelectorAll('main section *')].find((el) => el.textContent.trim() === wanted);
    if (!found) throw new Error(`Nothing on the page reads "${wanted}"`);
    return found;
  }, text);
  // Scrolls from a section's heading to the element `last` selects, or to where the section's end meets the window's.
  const scroll = async (heading, last) => {
    await open();
    const top = await under(await reading(heading));
    const end = last ? await under(await tab.$(last)) : await tab.evaluate((y) => {
      const section = [...document.querySelectorAll('main section')].find((s) => s.getBoundingClientRect().bottom + scrollY > y + innerHeight / 2);
      return Math.round(section.getBoundingClientRect().bottom + scrollY - innerHeight);
    }, top);
    const frames = [];
    for (const [part, seconds] of [[0, 1.6], [0.2, 0.1], [0.4, 0.1], [0.6, 0.1], [0.8, 0.1], [1, 2]]) {
      await tab.evaluate((y) => scrollTo(0, y), Math.round(top + part * Math.max(0, end - top)));
      frames.push(await shot(seconds));
    }
    return frames;
  };

  const curriculum = await scroll('Curriculum');
  // The still picture opens on the first weeks, which says more than the heading does.
  await tab.evaluate((y) => scrollTo(0, y), await under(await reading('Week 1')) - 32);
  const [still] = await shot(0);
  // The frame is taller than the window and its lower end is empty, so this view stops at the problem.
  const sample = await scroll('Give it a try', 'iframe');
  const questions = await scroll('Questions?');

  await open();
  // Brings the whole form card into the window.
  await tab.evaluate((y) => scrollTo(0, y), await under(await reading('Start learning now.')) - 60);
  const signUp = [await shot(1.2)];
  const before = subscribers();
  await tab.type('input[type="email"]', 'you@example.com');
  signUp.push(await shot(1.2));
  await tab.click('form button');
  await tab.waitForFunction(() => document.body.innerText.includes('Sign-up received'), { timeout: 20000 });
  // The page removes the confetti's canvas once the last piece has fallen.
  await tab.waitForFunction(() => !document.querySelector('canvas'), { timeout: 30000 });
  signUp.push(await shot(2.6));
  const stored = subscribers() - before;
  if (stored !== 1) throw new Error(`The sign-up stored ${stored} records, not 1`);
  console.log('Sign-up from the page stored 1 record');

  return { still, views: [curriculum, sample, questions, signUp] };
}

const items = [
  { label: 'Curriculum', caption: 'Twelve weeks, one topic at a time' },
  { label: 'Sample problem', caption: 'Shows a problem the way the daily email does' },
  { label: 'Common questions', caption: 'Answers what people ask before they start' },
  { label: 'Sign up', caption: 'Takes your email address on the home page' },
];

const asset = (file) => pathToFileURL(path.join(__dirname, 'assets', file)).href;
const css = `
@font-face{font-family:LibreFranklin;src:url(${asset('LibreFranklin.ttf')});font-weight:100 900}
@font-face{font-family:GM;src:url(${asset('GeistMono-Variable.woff2')});font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1600px;height:800px;background:#FFCDB8;color:#17121F;font-family:LibreFranklin;overflow:hidden;position:relative;-webkit-font-smoothing:antialiased}
.box{position:absolute;inset:0;border:4px solid #17121F}
.left{position:absolute;left:56px;top:48px;width:392px;bottom:108px}
.org{display:flex;align-items:center;gap:20px;font-size:22px;font-weight:500}
.org img{width:58px;height:58px;display:block;margin:-7px}
.name{font-size:60px;font-weight:800;letter-spacing:-.035em;line-height:1.08;margin-top:22px}
.sub{font-size:26px;line-height:1.25;color:#17121F;margin-top:12px;text-wrap:balance}
.rule{height:4px;background:#17121F;margin:22px 0 18px}
.item{height:62px;display:flex;align-items:center;font-size:31px;font-weight:500;color:#17121F;padding-left:20px;margin-left:-4px}
.item.on{background:#5145DD;color:#fff;font-weight:700;box-shadow:inset 0 0 0 4px #17121F}
.win{position:absolute;left:484px;top:40px;width:1076px;height:644px;box-shadow:0 0 0 2px #17121F;overflow:hidden;border:2px solid #17121F;background:#fff}
.bar{height:60px;display:flex;align-items:center;padding:0 28px;font:500 23px GM;border-bottom:2px solid #17121F;white-space:pre}
.bar b{color:#5145DD;font-weight:600}
.win img{display:block;width:1072px}
.entry{position:absolute;left:56px;bottom:48px;display:flex}
.entry i{width:46px;height:46px;margin:0 -4px 0 0;border:4px solid #17121F;background:#fff;font:800 29px/38px LibreFranklin;text-align:center}
.entry i:last-child{background:linear-gradient(#fff,#fff) 50% 78%/52% 4px no-repeat #5145DD}
.cap{position:absolute;left:484px;width:1076px;top:706px;text-align:center;font-size:31px;font-weight:500;letter-spacing:-.005em}
`;

const banner = (index, file, address) => `<!doctype html><meta charset="utf-8"><style>${css}</style><div class="box"></div>
<div class="left"><div class="org"><img src="${asset('avatar.png')}">Daily Coding Problem</div><div class="name">Frontend</div>
<div class="sub">The Daily Coding Problem website</div><div class="rule"></div>
${items.map((item, i) => `<div class="item${i === index ? ' on' : ''}">${item.label}</div>`).join('')}</div><div class="entry"><i>F</i><i>R</i><i>O</i><i>N</i><i>T</i><i>E</i><i>N</i><i></i></div>
<div class="win"><div class="bar"><b>› </b>${address}</div><img src="${file}"></div>
<div class="cap">${items[index].caption}</div>`;

async function draw(browser, { still, views }, address) {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 1600, height: 800 });
  const shot = async (index, file, to) => {
    const html = path.join(out, 'banner.html');
    fs.writeFileSync(html, banner(index, file, address));
    await tab.goto(pathToFileURL(html).href, { waitUntil: 'load' });
    await tab.evaluate(() => document.fonts.ready);
    const clipped = await tab.evaluate(() => [
      document.querySelector('.item:last-child').getBoundingClientRect().bottom > document.querySelector('.left').getBoundingClientRect().bottom && 'menu',
      document.querySelector('.cap').scrollHeight > 60 && 'caption',
    ].filter(Boolean));
    if (clipped.length) throw new Error(`Clipped in ${items[index].label}: ${clipped.join(', ')}`);
    await tab.screenshot({ path: to });
  };

  await shot(0, still, path.join(root, 'brand/banner.png'));

  let list = '';
  let total = 0;
  let count = 0;
  let last;
  for (const [index, frames] of views.entries()) {
    for (const [file, seconds] of frames) {
      last = `frame-${String(count++).padStart(2, '0')}.png`;
      await shot(index, file, path.join(out, last));
      list += `file '${last}'\nduration ${seconds}\n`;
      total += seconds;
    }
  }
  // ffmpeg's concat reader needs the last frame listed again to honour its duration, then applies it
  // twice, so -t cuts the movie at the summed time.
  fs.writeFileSync(path.join(out, 'frames.txt'), `${list}file '${last}'\n`);
  // ffmpeg empties its output file before it writes, so the committed animation is replaced only by a finished one.
  const animation = path.join(out, 'banner.gif');
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-i', path.join(out, 'frames.txt'), '-t', total.toFixed(2), '-vf',
    'fps=10,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
    '-loop', '0', animation], { stdio: ['ignore', 'inherit', 'inherit'] });
  // A rename, unlike a copy, cannot stop halfway.
  fs.renameSync(animation, path.join(root, 'brand/banner.gif'));
  console.log(`Drew banner.png and banner.gif, ${total.toFixed(1)} seconds`);
}

(async () => {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const [dbPort, apiPort, emailPort, mailPort, sitePort] = [await freePort(), await freePort(), await freePort(), await freePort(), await freePort()];
  for (const signal of SIGNALS) process.on(signal, interrupted);
  work = fs.mkdtempSync(path.join(os.tmpdir(), 'banner-'));
  const data = path.join(work, 'data');
  const pg = { ...env, PGHOST: HOST, PGPORT: String(dbPort), PGUSER: 'banner', PGDATABASE: 'banner' };
  const site = `http://${HOST}:${sitePort}`;
  // Made up for this run only.
  const serviceEnv = { ...env, DCP_SERVICE_TOKEN: crypto.randomBytes(32).toString('hex') };
  const siteEnv = {
    ...env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1',
    API_SERVICE: `http://${HOST}:${apiPort}`, MAIL_SERVICE: `http://${HOST}:${mailPort}`, ZEROBOUNCE_API_KEY: 'none',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:1', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'none',
  };
  try {
    const apiJar = await jar(api);
    const mailJar = await jar(mail);
    await buildSite(path.join(work, 'site'), siteEnv);

    await run('initdb', ['-D', data, '-U', 'banner', '--auth=trust', '--locale=C', '-E', 'UTF8'], { env, stdio: 'ignore' });
    // Started without pg_ctl, which would put it in its own session, out of Ctrl-C's reach.
    start('postgres', 'postgres', ['-D', data, '-p', String(dbPort), '-c', `listen_addresses=${HOST}`, '-c', 'unix_socket_directories='], { env });
    // Read from this database's own folder, as pg_ctl does, because another server could answer on the port.
    const status = path.join(data, 'postmaster.pid');
    await waitUntil(() => fs.existsSync(status) && /^ready *$/m.test(fs.readFileSync(status, 'utf8')), 'PostgreSQL');
    execFileSync('createdb', [], { env: pg });
    for (const file of [path.join(database, 'init.sql'), path.join(__dirname, 'sample-problem.sql')]) {
      execFileSync('psql', ['-q', '-v', 'ON_ERROR_STOP=1', '-f', file], { env: pg, stdio: ['ignore', 'ignore', 'inherit'] });
    }

    const db = { DB_HOST: HOST, DB_PORT: String(dbPort), DB_NAME: 'banner', DB_USERNAME: 'banner', DB_PASSWORD: 'banner' };
    // Tomcat does not delete its own temporary folder when it stops, so it goes in the one deleted here.
    const java = [`-Djava.io.tmpdir=${work}`, '-jar'];
    start('api-service', 'java', [...java, apiJar, `--server.address=${HOST}`],
      { env: { ...serviceEnv, ...db, PORT: String(apiPort), MAIL_SERVICE_URL: `http://${HOST}:${mailPort}` } });
    // The email-service's server.js takes no address and would listen on every one.
    start('email-service', process.execPath, ['-e',
      `require('@babel/register')({presets:['@babel/preset-env','@babel/preset-react']});require('./src/app').listen(${emailPort},'${HOST}')`],
    { cwd: email, env: serviceEnv });
    // The key only has to exist for the service to start. Nothing here sends mail.
    start('mail-service', 'java', [...java, mailJar, `--server.address=${HOST}`], {
      env: {
        ...serviceEnv, ...db, PORT: String(mailPort), RESEND_API_KEY: 'none',
        API_SERVICE_URL: `http://${HOST}:${apiPort}`, EMAIL_SERVICE_URL: `http://${HOST}:${emailPort}`,
      },
    });
    const node = execFileSync(...inFlox('node', '-p', 'process.execPath'), { env, encoding: 'utf8' }).trim();
    start('website', node, ['node_modules/next/dist/bin/next', 'start', '-H', HOST, '-p', String(sitePort)], {
      cwd: path.join(work, 'site'),
      env: { ...siteEnv, NODE_OPTIONS: `--require ${JSON.stringify(path.join(__dirname, 'zerobounce-stand-in.js'))}` },
    });
    await Promise.all([apiPort, emailPort, mailPort, sitePort].map(listening));

    const pids = running.map((program) => program.child.pid).join(',');
    const listeners = execFileSync('lsof', ['-nP', '-a', '-p', pids, '-iTCP', '-sTCP:LISTEN'], { encoding: 'utf8' }).trim();
    console.log(listeners);
    if (listeners.split('\n').slice(1).some((line) => !line.includes(`TCP ${HOST}:`))) throw new Error('A service listens beyond 127.0.0.1');

    const subscribers = () => Number(execFileSync('psql', ['-tA', '-c', 'SELECT count(*) FROM users'], { env: pg, encoding: 'utf8' }));
    launch = puppeteer.launch({
      executablePath: chrome(), headless: 'shell', args: ['--hide-scrollbars', '--allow-file-access-from-files'],
      // Its own handlers would end this script before the cleanup had stopped the rest.
      handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
    });
    const browser = await launch;
    const pictures = await photograph(browser, site, subscribers);
    // The port differs on every run, so the window names the one `pnpm dev` uses.
    await draw(browser, pictures, 'localhost:3000');
  } finally {
    await cleanUp();
  }
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
