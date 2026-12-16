// Kickoff countdown: what the Rocket League board shows and when, for every
// profile. A fake Stats API feed with the game's timing (RoundStarted 3.96 s
// after CountdownBegin) drives the real server and a real overlay page.
//
//   npm run test:countdown
//   electron dev/test-rl-countdown.js [app folder] [folder for stills]

const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { WebSocket } = require('ws');

const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const appDir = path.resolve(args[0] || path.join(__dirname, '..'));
const stills = args[1] ? path.resolve(args[1]) : null;
if (stills) fs.mkdirSync(stills, { recursive: true });

const RL_PORT = 49283;
const GO_MS = 3960;
const SLACK_MS = 150;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rl-countdown-'));
Object.assign(process.env, { STREAM_NO_LOCAL: '1', STREAM_APP_DATA: dataDir, STREAM_DATA_DIR: dataDir, WIDENER_RL_PORT: String(RL_PORT) });
app.setPath('userData', path.join(dataDir, 'electron'));
app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// --- The fake feed ------------------------------------------------------------
const socks = new Set();
const feed = net.createServer((s) => {
  socks.add(s);
  s.on('data', () => {});
  s.on('close', () => socks.delete(s));
  s.on('error', () => {});
});
function send(event, data = {}) {
  const frame = JSON.stringify({ Event: event, Data: JSON.stringify({ MatchGuid: 'T', ...data }) });
  socks.forEach((s) => s.write(frame));
}
// A spectator's state, sent all through so the match stays live.
const player = (Name, Shortcut, TeamNum) => ({ Name, Shortcut, TeamNum, Boost: 33, bHasCar: true });
const sendState = () => send('UpdateState', {
  Players: [player('A', 1, 0), player('B', 2, 1)],
  Game: { Teams: [{ TeamNum: 0, Score: 0 }, { TeamNum: 1, Score: 0 }], TimeSeconds: 300, Ball: { TeamNum: 255 } },
});

let failed = 0;
function check(name, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ': ' + JSON.stringify(got)}`);
}

// What the page drew since the log was cleared, as [text, time], with '' when
// it went away. Every step animates in, so a GO drawn twice is logged twice
// (setting the same text again changes nothing in the DOM).
const WATCH = `(() => {
  const box = document.querySelector('#rl-count'), num = document.querySelector('#rl-count-num');
  window.__log = [];
  const animate = num.animate;
  num.animate = function(...a){ window.__log.push([num.textContent, Date.now()]); return animate.apply(this, a); };
  let on = box.classList.contains('show');
  new MutationObserver(() => {
    const now = box.classList.contains('show');
    if (on && !now) window.__log.push(['', Date.now()]);
    on = now;
  }).observe(box, { attributes: true });
  true;
})()`;

async function main() {
  await new Promise((r) => feed.listen(RL_PORT, '127.0.0.1', r));
  const { loadProfile } = require(path.join(appDir, 'profile'));
  const { createServer } = require(path.join(appDir, 'server'));
  require(path.join(appDir, 'dev', 'demo')).seed(dataDir);
  const ticker = setInterval(sendState, 100);
  for (const id of ['widener', 'lote', 'messiah']) {
    const profile = loadProfile(id);
    if (profile.broadcast) profile.broadcast.follow = { links: [] };
    profile.leagueScenes = [];
    profile.music = null;
    profile.games = profile.games.map(({ montage, ...game }) => game);
    const server = createServer(0, { profile, host: '127.0.0.1' });
    if (!server.listening) await require('node:events').once(server, 'listening');
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;
    // The way the control panel changes the board.
    const panel = new WebSocket(base.replace('http', 'ws') + '/ws');
    await new Promise((r, no) => { panel.once('open', r); panel.once('error', no); });
    panel.send(JSON.stringify({ type: 'subscribe', role: 'panel' }));
    const setBoard = (patch) => panel.send(JSON.stringify({ type: 'update', data: { scoreboard: patch } }));
    setBoard({ style: 'rl', rlHideHud: true });
    const win = new BrowserWindow({ width: 1920, height: 1080, useContentSize: true, show: false,
      webPreferences: { offscreen: true, backgroundThrottling: false, zoomFactor: 1 } });
    win.webContents.setFrameRate(60);
    await win.loadURL(`${base}/overlay?view=scoreboard&backdrop=1`);
    const run = (js) => win.webContents.executeJavaScript(js);
    for (let i = 0; i < 100 && !(await run('!!(rlSnap && rlSnap.hudHidden)')); i++) await pause(100);
    check(`${id}: board is live and the game's HUD is hidden`, await run('!!(rlSnap && rlSnap.hudHidden)'), await run('rlSnap'));
    await run(WATCH);

    // steps: [ms from CountdownBegin, event]
    const kickoff = async (steps, until, atStill) => {
      await run('window.__log.length = 0');
      const lead = -Math.min(0, ...steps.map((s) => s[0]));
      const t0 = Date.now() + lead + 50;
      steps.forEach(([ms, event]) => setTimeout(() => send(event), t0 + ms - Date.now()));
      if (stills && atStill) {
        for (const [ms, name] of atStill) {
          await pause(Math.max(0, t0 + ms - Date.now()));
          win.webContents.invalidate();
          await pause(60);
          fs.writeFileSync(path.join(stills, `${id}-${name}.png`), (await win.webContents.capturePage()).toPNG());
        }
      }
      await pause(Math.max(0, t0 + until - Date.now()));
      return (await run('window.__log')).map(([text, at]) => [text, at - t0]);
    };
    const near = (got, want) => got.length === want.length
      && want.every(([text, ms], i) => got[i][0] === text && Math.abs(got[i][1] - ms) <= SLACK_MS);
    const full = [['3', 1000], ['2', 2000], ['1', 3000], ['GO', GO_MS], ['', GO_MS + 800]];

    let got = await kickoff([[0, 'CountdownBegin'], [GO_MS, 'RoundStarted']], 6200,
      [[300, 'before'], [1300, '3'], [2300, '2'], [3300, '1'], [GO_MS + 250, 'go']]);
    check(`${id}: kickoff after a goal is 3, 2, 1 and one GO, on the game's times`, near(got, full), got);
    console.log(`     ${got.map(([t, ms]) => `${t || 'off'} ${(ms / 1000).toFixed(2)}`).join('  ')}`);

    got = await kickoff([[-1500, 'MatchInitialized'], [0, 'CountdownBegin'], [GO_MS, 'RoundStarted']], 6200);
    // The stand-in start puts its 3 up early; the exact one keeps that 3 up
    // (no blink) and runs the rest on the game's times (v2.5.6).
    check(`${id}: an early MatchInitialized does not move the countdown or blink its 3`, near(got, [['3', -500], ...full.slice(1)]), got);

    got = await kickoff([[0, 'CountdownBegin'], [20, 'MatchInitialized'], [GO_MS, 'RoundStarted'], [GO_MS + 400, 'RoundStarted']], 6200);
    check(`${id}: both countdown events together, and a repeated RoundStarted, still give one GO`, near(got, full), got);

    got = await kickoff([[0, 'CountdownBegin']], 6200);
    check(`${id}: without RoundStarted there is no GO`, near(got, [['3', 1000], ['2', 2000], ['1', 3000], ['', 5000]]), got);

    got = await kickoff([[0, 'RoundStarted']], 1500);
    check(`${id}: RoundStarted alone shows nothing`, got.length === 0, got);

    const look = await run(`(() => { const s = getComputedStyle(document.querySelector('#rl-count-num'));
      return { bg: s.backgroundColor, border: s.borderBottomWidth, color: s.color, font: s.fontFamily }; })()`);
    check(`${id}: plain white text, no tile`, look.bg === 'rgba(0, 0, 0, 0)' && look.border === '0px' && look.color === 'rgb(255, 255, 255)', look);

    // A pause mid-countdown takes the number down at once (v2.5.6).
    got = await kickoff([[0, 'CountdownBegin'], [1500, 'MatchPaused'], [2600, 'MatchUnpaused']], 4200);
    check(`${id}: a pause mid-countdown takes it down`, got.length === 2 && got[0][0] === '3' && got[1][0] === '' && Math.abs(got[1][1] - 1500) <= SLACK_MS, got);

    // The game's HUD back on mid-countdown: the game draws its own, so ours
    // comes down at once instead of stacking on it (v2.5.6).
    setTimeout(() => setBoard({ rlHideHud: false }), 2500 + 50);
    got = await kickoff([[0, 'CountdownBegin'], [GO_MS, 'RoundStarted']], 5200);
    check(`${id}: the HUD coming back mid-countdown takes ours down`, got.length === 3 && got[1][0] === '2' && got[2][0] === '' && got[2][1] < 3000, got);
    for (let i = 0; i < 50 && (await run('rlSnap.hudHidden')); i++) await pause(50);
    check(`${id}: the game's HUD is back on`, !(await run('rlSnap.hudHidden')), await run('rlSnap'));
    got = await kickoff([[0, 'CountdownBegin'], [GO_MS, 'RoundStarted']], 5200);
    check(`${id}: nothing is drawn while the game shows its own HUD`, got.length === 0, got);

    panel.close();
    win.destroy();
    await new Promise((r) => { server.close(r); if (server.closeAllConnections) server.closeAllConnections(); setTimeout(r, 1500); });
  }
  clearInterval(ticker);
}

app.whenReady().then(main).catch((e) => { failed++; console.error('ERROR', e && e.stack || e); }).then(() => {
  console.log(failed ? `${failed} failed` : 'All countdown checks passed');
  app.exit(failed ? 1 : 0);
});
