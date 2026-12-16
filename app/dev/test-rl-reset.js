// Exercise the panel/Stats API boundary using real local sockets and throwaway data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { setTimeout: sleep } = require('node:timers/promises');
const WebSocket = require('ws');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rl-reset-'));
Object.assign(process.env, { STREAM_NO_LOCAL: '1', STREAM_APP_DATA: tmp });
const { createServer } = require('../server');
const { loadProfile } = require('../profile');

async function until(check, label) {
  for (let i = 0; i < 150; i++) {
    if (check()) return;
    await sleep(25);
  }
  throw new Error('Timed out waiting for ' + label);
}

async function exercise(id, port) {
  const dataDir = path.join(tmp, id);
  fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({ music: { enabled: false } }));
  fs.writeFileSync(path.join(dataDir, 'broadcast.json'), JSON.stringify({ v: 1, defaultsDone: true }));
  const profile = loadProfile(id);
  profile.music = null;
  profile.games = profile.games.map((g) => ({ ...g, montage: undefined }));
  profile.leagueScenes = [];
  profile.broadcast.follow = { links: [], scope: 'all' };
  let client, server, panel, sb, series, snap;
  const feed = net.createServer((c) => { client = c; c.on('error', () => {}); });
  feed.listen(0, '127.0.0.1');
  await once(feed, 'listening');
  const send = (msg) => panel.send(JSON.stringify(msg));
  const score = (a,b) => send({ type:'score', scoreboard:{ scoreA:a, scoreB:b } });
  const event = (Event, MatchGuid, fields = {}) => client.write(JSON.stringify({ Event, Data: JSON.stringify({ MatchGuid, ...fields }) }));
  const update = (guid, player, won = false) => event('UpdateState', guid, {
    Players: [{ Name:player, TeamNum:0, Shortcut:1, Goals:2 }],
    Game: { Teams:[{ TeamNum:0, Name:'Blue', Score:2 },{ TeamNum:1, Name:'Orange', Score:1 }],
      TimeSeconds:100, bHasWinner:won, Winner:won ? 'Blue' : '', Ball:{ TeamNum:0 } }
  });
  const end = (guid) => event('MatchEnded', guid, { WinnerTeamNum:0 });
  async function open() {
    sb = series = snap = client = null;
    server = createServer(port, { dataDir, profile, host:'127.0.0.1', rlPort:feed.address().port });
    if (!server.listening) await once(server,'listening');
    panel = new WebSocket('ws://127.0.0.1:' + port + '/ws');
    panel.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.type === 'state') sb = m.data.scoreboard;
      if (m.type === 'rlSeries') series = m.series;
      if (m.type === 'rl') snap = m.rl;
    });
    await once(panel,'open');
    send({ type:'subscribe', role:'panel' });
    send({ type:'update', data:{ game:'rl', scoreboard:{ style:'rl', bestOf:7 } } });
    await until(() => client && snap?.status === 'connected' && series && sb?.style === 'rl', 'feed');
  }
  async function close() {
    panel?.terminate();
    client?.destroy();
    if (server?.listening) await new Promise((r) => server.close(r));
  }
  try {
    await open();
    event('MatchInitialized','warmup');
    update('warmup','Practice');
    await until(() => snap.inMatch, 'test match');
    send({ type:'rlSeriesReset' });
    for (const team of ['A','B','B']) send({ type:'rlScore', team, action:'point' });
    await until(() => sb.scoreB === 2, 'manual correction');
    update('warmup','Practice',true);
    end('warmup');
    await sleep(200);
    assert.deepEqual([sb.scoreA,sb.scoreB,series.games.length,snap.inMatch], [1,2,0,false], 'late practice result after reset');
    event('MatchInitialized','real');
    update('real','Starter');
    await until(() => snap.players[0]?.name === 'Starter', 'real game');
    end('warmup');
    end('real');
    end('real');
    await until(() => series.games.length === 1, 'first counted result');
    const game = series.games[0];
    assert.deepEqual([sb.scoreA,sb.scoreB,game.number,game.wins], [2,2,4,{ A:2,B:2 }]);
    assert.deepEqual(game.players.map((p) => p.name), ['Starter']);
    score(1,3);
    await until(() => series.games[0]?.wins.B === 3, 'manual stats correction');
    send({ type:'rlSeriesReset' });
    await until(() => sb.scoreA === 0 && sb.scoreB === 0 && !series.games.length, 'atomic reset');
    score(0,1);
    await until(() => sb.scoreB === 1, 'new baseline');
    await close();
    await open();
    update('real','Starter',true);
    end('real');
    await sleep(150);
    assert.deepEqual([sb.scoreA,sb.scoreB,series.games.length], [0,1,0], 'late result after restart');
    event('MatchCreated','next');
    event('MatchInitialized','');
    update('next','Next player');
    end('next');
    await until(() => series.games.length === 1, 'new game after restart');
    assert.deepEqual([sb.scoreA,sb.scoreB,series.games[0].number], [1,1,2]);
    event('MatchInitialized','');
    update('','Bot');
    await until(() => snap.players[0]?.name === 'Bot', 'anonymous match');
    send({ type:'rlSeriesReset' });
    await until(() => !series.games.length && !sb.scoreA, 'anonymous reset');
    end('');
    event('CountdownBegin','');
    update('','Bot');
    end('');
    await sleep(150);
    assert.equal(series.games.length,0,'late anonymous result');
    event('MatchInitialized','');
    update('','New bot');
    end('');
    end('');
    await until(() => series.games.length === 1, 'fresh anonymous game');
    assert.equal(sb.scoreA,1);
    update('','New bot');
    end('');
    await sleep(100);
    assert.equal(series.games.length,1,'anonymous duplicate after stray frame');
    send({ type:'score', scoreboard:{ swap:true } });
    await until(() => sb.swap, 'side swap');
    event('MatchInitialized','other');
    update('other','Swapped');
    end('other');
    await until(() => series.games.length === 2, 'fast second game');
    assert.deepEqual([sb.scoreA,sb.scoreB,series.games[1].blue], [1,1,'B']);
    console.log(id + ' passed reset, manual baseline, duplicate, restart and anonymous-game checks');
  } finally {
    await close();
    feed.close();
  }
}
(async () => {
  await exercise('widener', 4476);
  await exercise('lote', 4477);
})().catch((e) => { console.error(e); process.exitCode = 1; });
