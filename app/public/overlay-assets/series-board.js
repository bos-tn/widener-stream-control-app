(() => {
  let root;
  const node = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const safeColor = (c, fallback) => /^#[0-9a-f]{6}$/i.test(c || '') ? c : fallback;
  const media = (src) => /^https?:\/\//i.test(src || '') || /^\/(?!\/)/.test(src || '') ? src : '/media?src=' + encodeURIComponent(src);
  const team = (state, key) => {
    const data = state['team' + key] || {};
    const name = data.name || 'Team ' + key;
    const tag = data.tag || name.replace(/\b(university|college)\b/gi, '').trim() || name;
    return { ...data, name, tag, color: safeColor(data.color, (window.BRAND?.teamColors || {})[key] || '#6884a2') };
  };
  function render(state) {
    const view = document.getElementById('sb-view');
    const s = state.series;
    const ow = state.game === 'ow', mr = state.game === 'mr', lol = state.game === 'lol', r6 = state.game === 'r6', cod = state.game === 'cod', modesGame = ow || mr || cod;
    const styles = { val: 'valorant', ow: 'overwatch', mr: 'rivals', lol: 'league', r6: 'siege', cod: 'cod' };
    const gameName = s?.rules?.name || state.team;
    const active = !!styles[state.game] && state.scoreboard?.style === styles[state.game] && s?.game === state.game;
    view.classList.toggle('managed-series', active);
    for (const style of Object.values(styles)) view.classList.toggle(style, active && styles[state.game] === style);
    if (!active) { if (root) root.hidden = true; return false; }
    if (!root) { root = node('section'); document.getElementById('sb-stage').append(root); }
    root.className = 'val-board' + (mr ? ' mr-board' : ow ? ' ow-board' : lol ? ' lol-board' : r6 ? ' r6-board' : cod ? ' cod-board' : ''); root.setAttribute('aria-label', gameName + ' series scoreboard');
    root.hidden = s.visible === false;
    const boardWidth = s.showHistory ? 1000 : 560;
    root.style.width = boardWidth + 'px';
    root.replaceChildren();
    const m = s.maps[s.current];
    const key = s.leftTeam === 'B' ? 'B' : 'A';
    const keys = [key, key === 'A' ? 'B' : 'A'];
    const wins = (t) => Number(state.scoreboard['score' + t]) || 0;
    const winner = ['A', 'B'].find((t) => wins(t) >= s.winsRequired);
    const unit = lol ? 'GAME' : 'MAP';
    const slot = (map) => `${unit} ${map.slot}${map.attempt > 1 ? ' / R' + map.attempt : ''}`;
    const tag = (t) => team(state, t).tag;
    const point = winner || s.winsRequired <= 1 ? [] : keys.filter((t) => wins(t) === s.winsRequired - 1);
    const pressure = point.length === 2 ? 'DECIDING ' + unit : point.length ? 'MATCH POINT · ' + tag(point[0]) : '';
    const kicker = node('div', 'val-kicker');
    kicker.append(node('span', pressure ? 'point' : '', pressure || state.scoreboard.round || window.BRAND?.shortName || gameName),
      node('b', '', `${unit}S · FIRST TO ${s.winsRequired}`));
    const match = node('div', 'val-match');
    const blocks = keys.map((t, i) => {
      const info = team(state, t), side = node('div', 'val-team' + (i ? ' right' : ''));
      side.style.setProperty('--team-color', info.color); side.style.setProperty('--team-wash', info.color + '40');
      if (info.logoUrl) { const logo = node('img'); logo.src = media(info.logoUrl); logo.alt = ''; logo.addEventListener('error', () => { logo.hidden = true; }); side.append(logo); }
      const copy = node('div', 'val-team-copy');
      const tag = node('b', 'val-team-name', info.tag); tag.title = info.name;
      const roles = !lol && (!modesGame || (cod ? ['Search and Destroy', 'Control'] : mr ? ['Convoy', 'Convergence'] : ['Hybrid', 'Escort']).includes(m.mode));
      const role = lol && m.blueTeam ? (m.blueTeam === t ? 'BLUE SIDE' : 'RED SIDE') :
        roles && s.attackingTeam ? (s.attackingTeam === t ? 'ATK' : 'DEF') : '';
      const meta = node('div', 'val-team-role');
      if (role) meta.append(node('span', '', role));
      const pips = node('div', 'val-progress');
      for (let i = 0; i < s.winsRequired; i++) pips.append(node('i', i < wins(t) ? 'won' : ''));
      meta.append(pips);
      copy.append(tag, meta); side.append(copy);
      const score = node('b', 'val-score' + (winner === t ? ' winner' : ''), String(wins(t))); score.style.setProperty('--team-color', info.color);
      return { side, score };
    });
    match.append(blocks[0].side, blocks[0].score, blocks[1].score, blocks[1].side);
    const context = node('div', 'val-context' + (m.status === 'paused' ? ' paused' : winner ? ' final' : ''));
    const objective = (map) => {
      const r = map.result;
      if (r?.scoreA == null) return '';
      return keys.map((t) => r['score' + t]).join('–') + (ow && map.mode === 'Push' ? ' m' : '');
    };
    const resultText = (map) => {
      const r = map.result;
      if (!r.winner) return 'DRAW';
      return tag(r.winner) + (r.type === 'forfeit' ? ' BY FORFEIT' : r.type === 'admin' ? ' BY RULING' : ' WIN');
    };
    function status(map) {
      if (map.status === 'void') return 'VOID';
      if (map.status === 'final') return resultText(map);
      if (map.id === m.id && s.needsReview) return 'UNDER REVIEW';
      if (map.pause) return map.pause.kind === 'tactical' ? 'tactical timeout' : 'technical pause';
      if (map.status === 'awaiting-result') return 'RESULT PENDING';
      if (map.status === 'playing') return 'LIVE';
      if (winner) return 'NOT PLAYED';
      if (map.id === m.id) return 'READY';
      const remaining = s.winsRequired - Math.max(wins('A'), wins('B'));
      const distance = s.maps.indexOf(map) - s.current + Number(!['final','void'].includes(m.status));
      if (distance > remaining) return 'IF NEEDED';
      return map === s.maps[s.current + 1] ? 'UP NEXT' : 'SCHEDULED';
    }
    const title = m.name || (lol ? "Summoner's Rift" : '');
    const caption = [!modesGame && slot(m), title, m.status === 'final' && objective(m),
      m.picker && !lol && m.status === 'ready' && tag(m.picker) + ' PICK'].filter(Boolean).join(' · ');
    root.append(kicker, match);
    if (modesGame) {
      const mode = node('div', 'ow-mode');
      mode.append(node('b', '', [slot(m), m.mode].filter(Boolean).join(' · ')),
        node('span', '', m.slot > s.bestOf ? (ow ? 'TIEBREAKER' : 'EXTRA MAP') : `BO${s.bestOf}`));
      root.append(mode);
    }
    const rehost = m.continuations?.at(-1);
    const retained = rehost && m.status !== 'final' ? 'REHOST · ' + keys.map((t) => rehost['score' + t]).join('–') + ' RETAINED' : '';
    if (cod) {
      // Preset descriptions are setup guidance. Only show the actual title.
      const edition = [s.config.title || gameName, s.config.preset === 'custom' && s.config.season, retained].filter(Boolean);
      root.append(node('div', 'series-edition', edition.join(' · ')));
    }
    if (r6) root.append(node('div', 'series-edition', [`BO${s.bestOf}`, m.sides?.phase || 'BOMB', retained].filter(Boolean).join(' · ')));
    if (lol) root.append(node('div', 'series-edition', `BO${s.bestOf} · ${s.config.fearless === 'off' ? 'TOURNAMENT DRAFT' : (s.config.fearless === 'team' ? 'TEAM' : 'GLOBAL') + ' FEARLESS'}${m.draftConfirmed ? ' · DRAFT CONFIRMED' : ''}`));
    context.dataset.phase = s.needsReview ? 'review' : m.status;
    context.append(node('b', '', caption || gameName), node('span', '', winner ? 'SERIES · ' + tag(winner) + ' WIN' : status(m)));
    root.append(context);
    if ((ow || mr) && (m.banA || m.banB)) {
      const bans = node('div', 'ow-bans');
      for (const t of keys) { const label = `${team(state, t).tag} BAN · ${m['ban' + t] || '—'}`; const span = node('span', '', label); span.title = label; bans.append(span); }
      root.append(bans);
    }
    if (mr && (m.lockA || m.lockB)) {
      const locks = node('div', 'ow-bans mr-locks');
      for (const t of keys) { const label = `${team(state, t).tag} LOCK · ${m['lock' + t] || '—'}`; const span = node('span', '', label); span.title = label; locks.append(span); }
      root.append(locks);
    }
    if (s.showHistory) {
      const history = node('div', 'val-history');
      const start = Math.max(0, Math.min(s.current - 4, s.maps.length - 9));
      for (const map of s.maps.slice(start, start + 9)) {
        const card = node('div', 'val-map' + (map.id === m.id ? ' current' : '') + (map.status === 'void' ? ' void' : ''));
        const done = map.status === 'final';
        const mode = cod && map.mode === 'Search and Destroy' && s.maps.length > 5 ? 'S&D' : map.mode;
        const heading = [slot(map), modesGame && mode].filter(Boolean).join(' · ');
        const detail = [status(map), done && objective(map)].filter(Boolean).join(' · ');
        if (done && map.result.winner) {
          card.style.setProperty('--result-color', team(state, map.result.winner).color);
          card.classList.add('won');
        }
        const name = map.name || (lol ? "Summoner's Rift" : mode && modesGame ? mode : 'TBD');
        card.append(node('small', '', !map.name && modesGame ? slot(map) : heading),
          node('b', '', name), node('span', '', detail));
        history.append(card);
      }
      root.append(history);
    }
    const pos = state.scoreboard.position || 'bottom-left';
    const scale = Math.min(1.5, Math.max(.75, s.scale || 1));
    const x = Math.max(0, Math.min(800, 1880 - boardWidth * scale, s.offsetX || 0));
    const baseY = pos.startsWith('top') ? 32 : 96;
    const y = Math.max(0, Math.min(500, 1080 - baseY - root.offsetHeight * scale, s.offsetY || 0));
    root.style.left = root.style.right = root.style.top = root.style.bottom = '';
    if (pos === 'top') { root.style.left = (1920 - boardWidth * scale) / 2 + 'px'; root.style.top = 32 + y + 'px'; root.style.transformOrigin = 'top left'; }
    else {
      root.style[pos.endsWith('right') ? 'right' : 'left'] = 40 + x + 'px';
      const middle = pos.startsWith('middle');
      const anchor = pos.startsWith('bottom') ? 'bottom' : 'top';
      const center = (1080 - root.offsetHeight * scale) / 2;
      root.style[anchor] = (middle ? Math.max(32, center - y) : baseY + y) + 'px';
      root.style.transformOrigin = anchor + ' ' + (pos.endsWith('right') ? 'right' : 'left');
    }
    root.style.transform = `scale(${scale})`;
    return true;
  }
  window.SeriesBoard = { render };
})();
