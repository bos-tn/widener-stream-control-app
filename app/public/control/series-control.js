/* Map/series operations deliberately await the server rather than applying
   optimistic counters. An OBS dock and app window can operate concurrently. */
(() => {
  const root = document.getElementById('seriesControls');
  root.innerHTML = `
    <div class="series-summary"><div class="series-team"><img id="seriesLogoA" alt="" hidden><span id="seriesNameA"></span><b id="seriesScoreA">0</b></div><small>MAPS<br><span id="seriesFormat"></span></small><div class="series-team"><img id="seriesLogoB" alt="" hidden><span id="seriesNameB"></span><b id="seriesScoreB">0</b></div></div>
    <div class="series-review" id="seriesReview" hidden>Series restored after restart. Verify the map and HUD sides before continuing.<button class="btn-secondary" type="button" data-series="review">Reviewed and ready</button></div>
    <section class="series-desk">
      <div class="series-phase"><b id="seriesPhaseName"></b><span id="seriesStatus"></span></div>
      <p id="seriesCue" aria-live="polite"></p>
    <div class="series-actions"><button class="btn-accent" type="button" data-series="start" id="seriesStart">Start map</button><button class="btn-secondary" type="button" data-series="pause" data-kind="technical" id="seriesTech">Technical pause</button><button class="btn-secondary" type="button" data-series="pause" data-kind="tactical" id="seriesTac">Tactical timeout</button><button class="btn-accent" type="button" data-series="resume" id="seriesResume">Resume</button><button class="btn-accent" type="button" data-series="await-result" id="seriesAwait">Finish map</button><button class="btn-accent" type="button" data-series="next" id="seriesNext">Next map</button><button class="btn-secondary" type="button" data-series="undo" id="seriesUndo">Undo last change</button></div>
      <div class="series-switches">
        <label class="checkbox"><input type="checkbox" id="seriesVisible"> Show board</label>
        <label class="checkbox"><input type="checkbox" id="seriesShowHistory"> Show history</label>
        <span id="seriesWarning"></span>
      </div>
    </section>
    <div class="series-error" id="seriesError" role="status"></div>
    <details id="seriesResultBox"><summary id="seriesResultSummary">Record result</summary>
    <div class="series-result" id="seriesResult"><div class="sub-head first" id="seriesResultHeading">Confirm map result</div><div class="field-row"><label class="grow"><span class="lbl">Result</span><select id="seriesWinner"><option value="">Choose result…</option><option value="A">Team A wins</option><option value="B">Team B wins</option><option value="draw">Draw by admin ruling</option></select></label><label class="grow"><span class="lbl">Result type</span><select id="seriesResultType"><option value="played">Played</option><option value="forfeit">Forfeit</option><option value="admin">Admin ruling</option></select></label></div><div class="field-row"><label class="grow"><span class="lbl" id="seriesRoundsLabelA">Team A final rounds optional</span><input id="seriesRoundsA" type="number" min="0" max="999" placeholder="Optional"></label><label class="grow"><span class="lbl" id="seriesRoundsLabelB">Team B final rounds optional</span><input id="seriesRoundsB" type="number" min="0" max="999" placeholder="Optional"></label></div><label><span class="lbl">Result or remake note</span><input type="text" id="seriesNote" maxlength="160" placeholder="Optional admin ruling or note"></label><p class="muted-note" id="seriesResultPreview"></p><div class="series-actions"><button class="btn-accent" type="button" id="seriesConfirm">Confirm result</button><button class="btn-secondary" type="button" id="seriesCancelEdit" hidden>Cancel correction</button></div></div>
    </details>
    <details id="seriesPrepare"><summary id="seriesPrepareTitle">Map setup</summary>
    <div class="field-row"><label class="grow"><span class="lbl">Current map name</span><input type="text" id="seriesMapName" maxlength="80" placeholder="Enter the confirmed map"></label><label><span class="lbl">Format</span><select id="seriesBestOf"><option value="1">BO1</option><option value="3">BO3</option><option value="5">BO5</option><option value="7">BO7</option><option value="9">BO9</option></select></label></div>
    <div id="seriesOverwatch" hidden><div class="field-row"><label class="grow"><span class="lbl">Current map mode</span><select id="seriesMode"></select></label><label class="grow"><span class="lbl">Extra map default mode</span><select id="seriesTiebreaker"></select></label></div><p class="muted-note" id="seriesRotationNote">Starting rotation: college example, not an event ruleset. Edit pending modes in the schedule to match your organizer. Draws award no win; extra maps continue until the first-to target is reached.</p><div class="field-row"><label class="grow"><span class="lbl" id="seriesBanLabelA">Team A hero ban</span><input id="seriesBanA" maxlength="60" placeholder="Optional confirmed hero ban"></label><label class="grow"><span class="lbl" id="seriesBanLabelB">Team B hero ban</span><input id="seriesBanB" maxlength="60" placeholder="Optional confirmed hero ban"></label></div><p class="muted-note" id="seriesDraftNote">Bans belong to this map attempt. Confirm them again for a remake. No ban restrictions are enforced.</p></div>
    <div id="seriesSetupSlot"></div>
    </details>
    <div id="seriesSides">
    <div class="field-row"><label class="grow"><span class="lbl">Native HUD left team</span><select id="seriesLeft"><option value="A">Team A</option><option value="B">Team B</option></select></label><label class="grow" id="seriesAttackerField"><span class="lbl">Attacking team</span><select id="seriesAttacker"><option value="">Not shown</option><option value="A">Team A</option><option value="B">Team B</option></select></label></div>
    <div class="series-actions"><button class="btn-secondary" type="button" data-series="roles">Swap attack and defense</button><button class="btn-secondary" type="button" data-series="swap">Swap HUD left and right</button></div>
    </div>
    <details><summary>Map schedule and results</summary><div class="series-history" id="seriesHistory"></div><p class="muted-note" id="seriesOpening"></p></details>
    <details><summary>Fine-tune placement</summary><div class="field-row"><label class="grow"><span class="lbl">Horizontal inset px</span><input id="seriesX" type="number" min="0" max="800" step="1"></label><label class="grow"><span class="lbl">Vertical inset px</span><input id="seriesY" type="number" min="0" max="500" step="1"></label><label class="grow"><span class="lbl">Scale</span><input id="seriesScale" type="number" min="0.75" max="1.5" step="0.05"></label></div><p class="muted-note">Choose a corner in Scoreboard settings. Insets move the board inward. Preview against your actual observer HUD before going live.</p></details>
    <details id="seriesRecovery"><summary>Remake or reset</summary>
      <label><span class="lbl">Reason for remake or void</span><input id="seriesReason" type="text" maxlength="160" placeholder="Optional admin note"></label>
      <div class="series-actions"><button class="btn-secondary" type="button" data-series="remake" id="seriesRemake">Void and remake current map</button>    <button class="btn-secondary btn-quiet-danger" type="button" data-series="reset">Start a new series</button></div>
    </details>`;
  const el = (id) => document.getElementById(id);
  for (const t of ['A','B']) {
    const name = el('seriesName' + t);
    const caption = document.createElement('div');
    caption.className = 'series-identity';
    const key = document.createElement('em');
    key.id = 'seriesLane' + t;
    name.replaceWith(caption);
    caption.append(name, key);
  }
  const payloadFields = document.createElement('div'); payloadFields.className = 'field-row'; payloadFields.id = 'seriesPayload'; payloadFields.hidden = true;
  payloadFields.innerHTML = ['A', 'B'].map((t) => `<label class="grow"><span class="lbl" id="seriesDetailLabel${t}">Payload progress / time</span><input type="text" id="seriesDetail${t}" maxlength="80" placeholder="e.g. 3 checkpoints, 1:24 left"></label>`).join('');
  el('seriesNote').parentElement.before(payloadFields);
  const lockFields = document.createElement('div'); lockFields.className = 'field-row'; lockFields.id = 'seriesRivalsLocks'; lockFields.hidden = true;
  lockFields.innerHTML = ['A', 'B'].map((t) => `<label class="grow"><span class="lbl" id="seriesLockLabel${t}">Protected hero locks</span><input type="text" id="seriesLock${t}" maxlength="180" placeholder="Confirmed locks, comma separated"></label>`).join('');
  el('seriesDraftNote').before(lockFields);
  for (const t of ['A', 'B']) el('seriesBan' + t).type = 'text';
  let currentState, pending = false, editing = '', formKey = '', phaseKey = '';
  const series = () => currentState?.series;
  const supports = (data) => ['val', 'ow', 'mr', 'lol', 'r6', 'cod'].includes(data?.game) && data.series?.game === data.game;
  const ow = () => currentState?.game === 'ow';
  const mr = () => currentState?.game === 'mr';
  const cod = () => currentState?.game === 'cod';
  const modesGame = () => ow() || mr() || cod();
  const resultMap = () => series()?.maps.find((m) => m.id === editing) || series()?.maps[series().current];
  const unit = (m) => cod() ? (['Search and Destroy', 'Control'].includes(m.mode) ? 'rounds' : m.mode === 'Hardpoint' ? 'points' : m.mode === series().config.customMode ? series().config.customUnit : 'objective score') : mr() ? (m.mode === 'Domination' ? 'subrounds' : m.mode === 'Convoy' ? 'checkpoints / distance / time' : 'capture / payload progress') : !ow() ? 'rounds' : m.mode === 'Control' ? 'subrounds' : m.mode === 'Flashpoint' ? 'points' : m.mode === 'Push' ? 'distance (m)' : 'payload progress / time';
  const name = (t) => currentState?.['team' + t]?.name || 'Team ' + t;
  const label = (m) => `${currentState?.game === 'lol' ? 'Game' : 'Map'} ${m.slot}${m.attempt > 1 ? ' attempt ' + m.attempt : ''}${modesGame() ? ' · ' + (m.mode || 'MODE REQUIRED') : ''}${m.name ? ' · ' + m.name : ''}`;
  const score = (t) => currentState?.scoreboard?.['score' + t] || 0;
  function preview() {
    const m = series()?.maps.find((m) => m.id === editing) || series()?.maps[series().current];
    if (!m) return;
    const winner = el('seriesWinner').value;
    const s = series(), active = s.maps[s.current];
    const type = el('seriesResultType').value;
    const beforePlay = !editing && active.status === 'ready';
    const projected = (t) => score(t) + Number(winner === t) - Number(!!editing && m.result?.winner === t);
    const clinch = ['A', 'B'].find((t) => projected(t) >= s.winsRequired);
    const a = el('seriesRoundsA'), b = el('seriesRoundsB');
    let prompt = '';
    if (beforePlay && (type === 'played' || winner === 'draw')) prompt = 'Start play first, or choose a forfeit or admin ruling.';
    else if (!winner) prompt = 'Choose a winner or draw to review the series score.';
    else if (!a.validity.valid || !b.validity.valid || !!a.value !== !!b.value) prompt = 'Enter both valid scores or leave both blank.';
    else if (a.value && (winner === 'draw' ? +a.value !== +b.value : type === 'played' && (winner === 'A' ? +a.value <= +b.value : +b.value <= +a.value))) prompt = 'Check the selected result against the scores.';
    const result = winner === 'draw' ? 'Draw' : winner ? name(winner) + ' wins' : '';
    const tally = ['A','B'].map((t) => (currentState['team' + t]?.tag || name(t)) + ' ' + projected(t)).join('  –  ');
    el('seriesResultPreview').textContent = prompt || [result, tally, clinch && name(clinch) + ' takes the series'].filter(Boolean).join(' · ');
    el('seriesResultType').disabled = winner === 'draw' || pending;
    el('seriesConfirm').disabled = !!prompt || pending || s.needsReview || (!editing && (!['ready','playing','paused','awaiting-result'].includes(active.status) || score('A') >= s.winsRequired || score('B') >= s.winsRequired));
  }
  function renderDesk(data, m, final) {
    const s = data.series, lol = data.game === 'lol', noun = lol ? 'game' : 'map';
    const phase = s.needsReview ? 'review' : final ? 'complete' : m.status;
    const key = [s.id, m.id, phase, editing].join('/');
    const next = s.maps[s.current + 1];
    const tag = (t) => data['team' + t]?.tag || name(t);
    const attacker = s.attackingTeam && tag(s.attackingTeam);
    const sides = !el('seriesAttackerField').hidden && attacker ? attacker + ' attacking' : '';
    const point = ['A','B'].filter((t) => s.winsRequired > 1 && score(t) === s.winsRequired - 1);
    const pressure = point.length === 2 ? 'Deciding ' + noun : point.length ? 'Match point for ' + tag(point[0]) : '';
    const title = { review: 'Review', complete: 'Series final', ready: 'Setup', playing: 'Live', paused: 'Paused',
      'awaiting-result': 'Result pending', final: lol ? 'Game final' : 'Map final', void: 'Void' };
    root.dataset.phase = phase;
    el('seriesPhaseName').textContent = title[phase];
    el('seriesStatus').textContent = label(m);
    let cue;
    const trades = lol && (m.picksA || m.picksB) && !m.draftConfirmed;
    if (phase === 'review') cue = 'Check the last recorded sides and result.';
    else if (final) cue = tag(score('A') >= s.winsRequired ? 'A' : 'B') + ' wins the series. Review results below.';
    else if (phase === 'final' || phase === 'void') cue = [phase === 'final' && (m.result.winner ? tag(m.result.winner) + ' won' : 'Draw'), next ? 'Next up · ' + label(next) : 'Next up · Extra ' + noun].filter(Boolean).join(' · ');
    else if (phase === 'awaiting-result') cue = 'Check the final result. Keys 3 and 4 select a winner for review.';
    else if (phase === 'paused') {
      const pause = m.pause?.kind === 'tactical' ? 'Tactical timeout' : 'Technical pause';
      cue = pause + (s.showHistory ? ' · Resume returns to the compact board.' : ' · Resume when play restarts.');
    }
    else if (phase === 'ready' && cod() && (!s.config.title || !s.config.season)) cue = 'Set title and season under Call of Duty setup.';
    else if (phase === 'ready' && modesGame() && !m.mode) cue = 'Choose the confirmed mode before starting.';
    else if (phase === 'ready' && lol && !m.blueTeam) cue = 'Assign blue side for this game.';
    else if (phase === 'ready' && trades) cue = 'Confirm final champion trades in the draft.';
    else {
      const guide = {
        val: phase === 'playing' ? 'Swap attack and defense at halftime.' : 'Check map pick and starting sides.',
        ow: phase === 'playing' ? 'Record final ' + unit(m) + ' after play.' : 'Check the mode and hero bans.',
        mr: phase === 'playing' ? 'Record final ' + unit(m) + ' after play.' : 'Check bans and protected locks.',
        lol: m.blueTeam ? tag(m.blueTeam) + ' on blue · Record the winner only.' : '',
        r6: m.sides?.phase || 'Check side phase and overtime settings.',
        cod: 'Final result in ' + unit(m) + '.'
      };
      cue = [pressure, sides, guide[data.game]].filter(Boolean).join(' · ');
    }
    el('seriesCue').textContent = cue;
    el('seriesWarning').textContent = s.visible === false ? 'Board hidden' : s.showHistory ? 'Wide layout' : '';
    el('seriesPrepareTitle').textContent = lol ? 'Game setup and draft' : 'Map setup · ' + s.rules.name;
    el('seriesResultSummary').textContent = editing ? 'Correct result' : phase === 'ready' ? 'Forfeit or admin ruling' : 'Record result';
    el('seriesResultBox').hidden = !editing && ['complete','final','void','review'].includes(phase);
    el('seriesSides').hidden = ['complete','final','void'].includes(phase);
    for (const [id,when] of Object.entries({ seriesStart:'ready',seriesTech:'playing',seriesTac:'playing',seriesAwait:'playing',seriesResume:'paused',seriesNext:'final void' })) {
      el(id).hidden = !when.split(' ').includes(phase);
    }
    if (trades) el('seriesStart').disabled = true;
    if (key !== phaseKey) {
      el('seriesPrepare').open = phase === 'ready' && !editing;
      el('seriesResultBox').open = phase === 'awaiting-result' || !!editing;
      el('seriesRecovery').open = false;
      if (cod() && !s.config.title) el('seriesCodSetup').open = true;
      phaseKey = key;
    }
  }
  async function command(action, fields = {}) {
    if (pending || !series()) return false;
    const s = series();
    pending = true; render(currentState); el('seriesError').textContent = '';
    try {
      const response = await fetch('/api/series', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, seriesId: s.id, revision: s.revision, ...fields }) });
      const data = await response.json();
      if (data.state && state?.game === s.game && state.series?.id === s.id && data.state.game === s.game && (data.state.series?.revision ?? 0) >= (state.series?.revision ?? 0)) { currentState = data.state; state = data.state; renderAll(); }
      if (!response.ok) throw new Error(data.error || 'Series change failed.');
      if (['finish', 'edit-result', 'reset', 'undo', 'next', 'remake'].includes(action)) { editing = ''; formKey = ''; }
      return true;
    } catch (error) { el('seriesError').textContent = error.message || 'Connection lost. Review the latest state before retrying.'; return false; }
    finally { pending = false; render(currentState); }
  }
  function render(data) {
    currentState = data;
    const active = supports(data);
    root.hidden = !active;
    if (!active) return;
    const s = series(), m = s.maps[s.current];
    const final = score('A') >= s.winsRequired || score('B') >= s.winsRequired;
    ['A', 'B'].forEach((t) => {
      el('seriesName' + t).textContent = name(t); el('seriesScore' + t).textContent = String(score(t));
      el('seriesLane' + t).textContent = `Key ${t === 'A' ? 3 : 4} · ${s.leftTeam === t ? 'Left' : 'Right'}`;
      const logo = el('seriesLogo' + t), src = data['team' + t]?.logoUrl;
      logo.hidden = !src; if (src) logo.src = mediaUrl(src);
      el('seriesRoundsLabel' + t).textContent = `${name(t)} final ${unit(resultMap())} optional`;
      el('seriesBanLabel' + t).textContent = `${name(t)} hero ban`;
      el('seriesDetailLabel' + t).textContent = `${name(t)} ${mr() ? unit(resultMap()) : 'payload progress / time'} optional`;
      el('seriesDetail' + t).placeholder = mr() ? (resultMap().mode === 'Convoy' ? 'e.g. 3 checkpoints, 1:24 left' : 'e.g. capture + 2 checkpoints, 52m') : 'e.g. 3 checkpoints, 1:24 left';
      for (const id of ['seriesLeft', 'seriesAttacker']) el(id).querySelector(`[value="${t}"]`).textContent = name(t);
      el('seriesWinner').querySelector(`[value="${t}"]`).textContent = name(t) + ' wins';
    });
    el('seriesFormat').textContent = modesGame() ? `FIRST TO ${s.winsRequired}` : `BO${s.bestOf}`;
    el('seriesOverwatch').hidden = !modesGame();
    el('seriesTiebreaker').parentElement.hidden = !ow();
    el('seriesBanA').parentElement.parentElement.hidden = cod();
    el('seriesDraftNote').hidden = cod();
    el('seriesRotationNote').textContent = mr() ? 'Starting rotation: editable college example. Confirm modes with the organizer. Draws award no win. Extra maps require an explicit mode choice; no tiebreak procedure is assumed.' : 'Starting rotation: college example, not an event ruleset. Edit pending modes in the schedule to match your organizer. Draws award no win; extra maps continue until the first-to target is reached.';
    el('seriesDraftNote').textContent = mr() ? 'Enter confirmed heroes separated by commas. Bans and protected locks are separate; a locked hero cannot be banned. Follow the room’s draft order. Remakes clear all draft labels.' : 'Bans belong to this map attempt. Confirm them again for a remake. No ban restrictions are enforced.';
    el('seriesRivalsLocks').hidden = !mr();
    for (const id of ['seriesMode', 'seriesTiebreaker']) {
      const select = el(id), modes = s.rules?.modes || [];
      const modeKey = data.game + ':' + modes.join(',');
      if (select.dataset.game !== modeKey) { select.replaceChildren(...(mr() || cod() ? [new Option('Choose mode', '')] : []), ...modes.map((mode) => new Option(mode, mode))); select.dataset.game = modeKey; }
    }
    setVal(el('seriesMode'), m.mode); setVal(el('seriesTiebreaker'), s.tiebreakerMode || 'Control');
    for (const t of ['A', 'B']) {
      setVal(el('seriesBan' + t), m['ban' + t] || ''); el('seriesBan' + t).maxLength = mr() ? 180 : 60;
      el('seriesBan' + t).placeholder = mr() ? 'Confirmed bans, comma separated' : 'Optional confirmed hero ban';
      setVal(el('seriesLock' + t), m['lock' + t] || '');
      el('seriesLockLabel' + t).textContent = `${name(t)} protected hero locks`;
    }
    const payloadRoles = data.game !== 'lol' && (!modesGame() || (cod() ? ['Search and Destroy', 'Control'] : mr() ? ['Convoy', 'Convergence'] : ['Hybrid', 'Escort']).includes(m.mode));
    el('seriesAttackerField').hidden = !payloadRoles;
    root.querySelector('[data-series="roles"]').hidden = !payloadRoles;
    el('seriesReview').hidden = !s.needsReview;
    setVal(el('seriesMapName'), m.name); el('seriesMapName').disabled = m.status !== 'ready' || pending;
    setVal(el('seriesBestOf'), s.bestOf); setVal(el('seriesLeft'), s.leftTeam); setVal(el('seriesAttacker'), s.attackingTeam);
    setVal(el('seriesVisible'), s.visible !== false); setVal(el('seriesShowHistory'), !!s.showHistory);
    setVal(el('seriesX'), s.offsetX || 0); setVal(el('seriesY'), s.offsetY || 0); setVal(el('seriesScale'), s.scale || 1);
    root.querySelectorAll('button,select,input').forEach((e) => { if (e.id !== 'seriesMapName') e.disabled = pending; });
    const blocked = pending || s.needsReview;
    for (const id of ['seriesMode', 'seriesBanA', 'seriesBanB', 'seriesLockA', 'seriesLockB']) el(id).disabled = blocked || m.status !== 'ready';
    el('seriesStart').disabled = blocked || final || m.status !== 'ready' || ((mr() || cod()) && !s.rules.modes.includes(m.mode));
    el('seriesTech').disabled = el('seriesTac').disabled = el('seriesAwait').disabled = blocked || m.status !== 'playing';
    el('seriesResume').disabled = blocked || m.status !== 'paused';
    el('seriesNext').disabled = blocked || final || !['final', 'void'].includes(m.status);
    el('seriesUndo').disabled = pending || !s.canUndo;
    el('seriesRemake').disabled = blocked || m.status === 'void';
    if (editing && !s.maps.some((x) => x.id === editing && x.status === 'final')) editing = '';
    // A correction opened in another panel must refresh this editor too;
    // otherwise old form values could be submitted with the newest revision.
    const editedResult = editing ? JSON.stringify(s.maps.find((x) => x.id === editing)?.result) : '';
    const key = `${s.id}:${m.id}:${m.mode}:${editing}:${editedResult}`;
    if (key !== formKey) {
      formKey = key;
      const target = s.maps.find((x) => x.id === editing), result = target?.result;
      el('seriesWinner').value = result?.type === 'draw' ? 'draw' : result?.winner || '';
      el('seriesResultType').value = result?.type === 'draw' ? 'played' : result?.type || 'played';
      el('seriesRoundsA').value = result?.scoreA ?? ''; el('seriesRoundsB').value = result?.scoreB ?? ''; el('seriesNote').value = result?.note || '';
      el('seriesDetailA').value = result?.detailA || ''; el('seriesDetailB').value = result?.detailB || '';
    }
    const rm = resultMap(), payload = modesGame() && (mr() ? ['Convoy', 'Convergence'] : ['Hybrid', 'Escort']).includes(rm.mode);
    el('seriesPayload').hidden = !payload && !cod(); el('seriesRoundsA').parentElement.parentElement.hidden = payload || data.game === 'lol';
    for (const t of ['A', 'B']) { el('seriesRounds' + t).step = ow() && rm.mode === 'Push' ? '0.01' : '1'; el('seriesRounds' + t).max = mr() ? '2' : !ow() ? '999' : rm.mode === 'Control' ? '2' : rm.mode === 'Flashpoint' ? '3' : '9999'; }
    el('seriesWinner').querySelector('[value="draw"]').textContent = modesGame() ? 'Draw — no map win' : 'Draw by admin ruling';
    el('seriesResultHeading').textContent = label(rm);
    el('seriesCancelEdit').hidden = !editing;
    el('seriesConfirm').disabled = blocked || (!editing && !['ready', 'playing', 'paused', 'awaiting-result'].includes(m.status));
    el('seriesHistory').replaceChildren();
    for (const map of s.maps) {
      const row = document.createElement('div'); row.className = 'series-map-row' + (map.id === m.id ? ' current' : '');
      const copy = document.createElement('div'); copy.className = 'series-map-copy';
      const title = document.createElement('b'); title.textContent = label(map);
      const detail = document.createElement('small');
      detail.textContent = map.status === 'final' ? (map.result.winner ? name(map.result.winner) + ' won' : 'Draw') + (map.result.scoreA != null ? ` · ${unit(map)} ${map.result.scoreA}–${map.result.scoreB}` : '') + (map.result.detailA || map.result.detailB ? ` · ${name('A')}: ${map.result.detailA || '—'}; ${name('B')}: ${map.result.detailB || '—'}` : '') + ` · ${map.result.type}` : map.status;
      if (map.banA || map.banB) detail.textContent += ` · Bans: ${name('A')}: ${map.banA || '—'}; ${name('B')}: ${map.banB || '—'}`;
      if (mr() && (map.lockA || map.lockB)) detail.textContent += ` · Locks: ${name('A')}: ${map.lockA || '—'}; ${name('B')}: ${map.lockB || '—'}`;
      if (map.picksA || map.picksB) detail.textContent += ` · Draft: ${name('A')}: ${map.picksA || '—'}; ${name('B')}: ${map.picksB || '—'}`;
      if (map.blueTeam) detail.textContent += ` · Blue: ${name(map.blueTeam)}`;
      if (map.picker) detail.textContent += ` · Pick: ${name(map.picker)}`;
      if (map.sideChooser) detail.textContent += ` · Side choice: ${name(map.sideChooser)}`;
      if (map.continuations) detail.textContent += map.continuations.map((c) => ` · Rehost ${c.scoreA}–${c.scoreB}: ${c.note}`).join('');
      if (map.voidReason) detail.textContent += ` · ${map.voidReason}`;
      if (map.result?.note) detail.textContent += ` · ${map.result.note}`;
      copy.append(title, detail); row.append(copy);
      if (map.status === 'final') {
        for (const [action, title] of [['edit','Correct'], ['void','Void']]) {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.dataset.history = action; b.dataset.map = map.id; b.textContent = title; b.disabled = blocked; row.append(b);
        }
      } else if (map.status === 'ready' && map.id !== m.id) {
        const input = document.createElement('input'); input.type = 'text'; input.maxLength = 80; input.value = map.name; input.placeholder = 'Map name'; input.setAttribute('aria-label', `Map ${map.slot} name`); input.style.maxWidth = '150px'; input.disabled = blocked;
        input.addEventListener('change', () => command('map', { mapId: map.id, name: input.value })); row.append(input);
      }
      if (modesGame() && map.status === 'ready' && map.id !== m.id) {
        const select = document.createElement('select'); select.setAttribute('aria-label', `Map ${map.slot} mode`);
        select.append(...(mr() || cod() ? [new Option('Choose mode', '')] : []), ...s.rules.modes.map((mode) => new Option(mode, mode))); select.value = map.mode; select.disabled = blocked;
        select.addEventListener('change', () => command('map', { mapId: map.id, mode: select.value })); row.append(select);
      }
      el('seriesHistory').append(row);
    }
    el('seriesOpening').textContent = s.openingWins.A || s.openingWins.B ? `Imported legacy score ${s.openingWins.A}–${s.openingWins.B}; no map names or results were invented. Start a new series to clear it.` : '';
    window.SeriesSetup?.render(data, pending);
    renderDesk(data, m, final);
    preview();
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-series],[data-history]'); if (!b || pending) return;
    if (b.dataset.history === 'edit') { editing = b.dataset.map; formKey = ''; render(currentState); el('seriesResult').scrollIntoView({ block: 'nearest' }); return; }
    const action = b.dataset.series || b.dataset.history;
    if (['reset','remake','void'].includes(action) && !confirm(action === 'reset' ? 'Start a new series and clear its results? Undo can restore the previous record.' : 'Void this map attempt? It will not count toward the series.')) return;
    command(action, { mapId: b.dataset.map, kind: b.dataset.kind, note: el('seriesReason').value, carryDraft: action === 'remake' && window.SeriesSetup?.carryDraft() });
  });
  el('seriesConfirm').addEventListener('click', () => command(editing ? 'edit-result' : 'finish', {
    mapId: editing || series().maps[series().current].id, winner: el('seriesWinner').value,
    resultType: el('seriesWinner').value === 'draw' ? 'draw' : el('seriesResultType').value,
    scoreA: el('seriesRoundsA').value, scoreB: el('seriesRoundsB').value, note: el('seriesNote').value,
    detailA: el('seriesDetailA').value, detailB: el('seriesDetailB').value,
  }));
  el('seriesCancelEdit').addEventListener('click', () => { editing = ''; formKey = ''; render(currentState); });
  for (const id of ['seriesWinner','seriesResultType','seriesRoundsA','seriesRoundsB','seriesDetailA','seriesDetailB']) el(id).addEventListener('input', preview);
  const commit = (id, fn) => {
    el(id).addEventListener('change', fn);
    el(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el(id).blur(); } });
  };
  commit('seriesMapName', () => { const m = series().maps[series().current]; if (el('seriesMapName').value !== m.name) command('map', { mapId: m.id, name: el('seriesMapName').value }); });
  commit('seriesBestOf', () => command('configure', { bestOf: Number(el('seriesBestOf').value) }));
  commit('seriesMode', () => command('map', { mapId: series().maps[series().current].id, mode: el('seriesMode').value }));
  commit('seriesTiebreaker', () => command('configure', { bestOf: series().bestOf, tiebreakerMode: el('seriesTiebreaker').value }));
  for (const t of ['A', 'B']) commit('seriesLock' + t, () => command('map', { mapId: series().maps[series().current].id, ['lock' + t]: el('seriesLock' + t).value }));
  for (const t of ['A', 'B']) commit('seriesBan' + t, () => command('map', { mapId: series().maps[series().current].id, ['ban' + t]: el('seriesBan' + t).value }));
  for (const id of ['seriesLeft','seriesAttacker']) commit(id, () => command('sides', { leftTeam: el('seriesLeft').value, attackingTeam: el('seriesAttacker').value }));
  for (const [id,key,kind] of [['seriesVisible','visible','bool'],['seriesShowHistory','showHistory','bool'],['seriesX','offsetX'],['seriesY','offsetY'],['seriesScale','scale']]) commit(id, () => command('presentation', { [key]: kind === 'bool' ? el(id).checked : Number(el(id).value) }));
  window.seriesPanel = { render, command, supports,
    async loadSetup(setup) {
      for (let i = 0; i < 50; i++) {
        if (supports(currentState) && currentState.game === setup.game && !pending) return command('load-setup', { setup });
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return false;
    },
    async newMatch(length) {
      if (!series()) return true;
      if ((series().maps.some((m) => m.status !== 'ready') || score('A') || score('B')) && !confirm('Load a new match and start a fresh series? This clears the previous match record and undo history.')) return false;
      if (!await command('reset', { newMatch: true })) return false;
      return !length || Number(length) === series().bestOf || command('configure', { bestOf: Number(length) });
    },
    pickWinner(team) {
      if (!series() || pending || editing || el('seriesResultBox').hidden) return;
      el('seriesResultBox').open = true;
      el('seriesWinner').value = team;
      preview();
      el('seriesResult').scrollIntoView({ block: 'nearest' });
    }
  };
})();
