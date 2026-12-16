// Private placement draft. Reuse the actual overlay renderer without starting
// a second connection, subscribing as OBS, or uploading the reference frame.
(() => {
  const dialog = document.createElement('dialog');
  dialog.id = 'boardPreview';
  dialog.setAttribute('aria-labelledby', 'previewHeading');
  dialog.innerHTML = `
    <header><h2 id="previewHeading">Scoreboard preview</h2><button type="button" class="btn-secondary" id="previewClose">Close</button></header>
    <div class="preview-stage"><img alt="" hidden><iframe title="Scoreboard layout" tabindex="-1"></iframe></div>
    <div class="preview-tools">
      <button type="button" class="btn-secondary" id="previewBrowse">Use HUD screenshot</button>
      <input id="previewFile" type="file" accept="image/png,image/jpeg,image/webp" hidden>
      <button type="button" class="btn-secondary" id="previewClear" hidden>Remove screenshot</button>
      <small>Scoreboard only · Local 16:9 reference · No OBS capture</small>
    </div>
    <div class="preview-tools" id="previewOptions">
      <label>Position<select id="previewPosition"></select></label>
      <label>Scale <output></output><input id="previewScale" type="range" min=".75" max="1.5" step=".01"></label>
      <label>Horizontal inset <output></output><input id="previewX" type="range" min="0" max="800"></label>
      <label>Vertical inset <output></output><input id="previewY" type="range" min="0" max="500"></label>
      <label class="checkbox"><input type="checkbox" id="previewVisible"> Show board</label>
      <label class="checkbox"><input type="checkbox" id="previewHistory"> Show history</label>
      <label class="checkbox"><input type="checkbox" id="previewPlayers"> Player bars</label>
      <label class="checkbox"><input type="checkbox" id="previewBoost"> Boost meter</label>
      <label class="checkbox"><input type="checkbox" id="previewColors"> Blue and orange</label>
    </div>
    <footer><span role="status"></span><button class="btn-secondary" id="previewReset">Revert</button><button class="btn-accent" id="previewApply">Apply to stream</button></footer>`;
  document.body.append(dialog);
  const frame = dialog.querySelector('iframe'), image = dialog.querySelector('img');
  const notice = dialog.querySelector('[role=status]'), file = $id('previewFile');
  const apply = $id('previewApply');
  const positions = $id('previewPosition');
  positions.append(...Array.from($id('sbPositionInput').options, (o) => new Option(o.value === 'top' ? 'Top center' : o.textContent, o.value)));
  let url, initial, managed, context, fields, saving = false;
  const fieldIds = { position: 'Position', scale: 'Scale', offsetX: 'X', offsetY: 'Y', visible: 'Visible',
    showHistory: 'History', rlPlayers: 'Players', rlBoost: 'Boost', rlGameColors: 'Colors' };
  const input = (k) => $id('preview' + fieldIds[k]);
  const identity = () => JSON.stringify([state.game, sb().style, state.series?.id, state.series?.revision]);
  function layout() {
    const s = sb(), record = state.series;
    if (s.style === 'rl') return { rlPlayers: s.rlPlayers !== false, rlBoost: s.rlBoost !== false, rlGameColors: s.rlGameColors !== false };
    const position = s.position || 'top';
    return managed && record ? { position, scale: record.scale, offsetX: record.offsetX, offsetY: record.offsetY,
      visible: record.visible !== false, showHistory: !!record.showHistory } : { position };
  }
  function draft() {
    return Object.fromEntries(fields.map((k) => {
      const e = input(k);
      return [k, e.type === 'checkbox' ? e.checked : e.type === 'range' ? e.valueAsNumber : e.value];
    }));
  }
  function reset() {
    managed = window.seriesPanel.supports(state);
    initial = layout();
    context = identity();
    fields = Object.keys(initial);
    for (const k of Object.keys(fieldIds)) {
      const e = input(k);
      e.parentElement.hidden = !fields.includes(k);
      if (e.type === 'checkbox') e.checked = !!initial[k];
      else e.value = initial[k] ?? '';
    }
    refresh();
  }
  function refresh() {
    if (!dialog.open || saving) return;
    const stale = context !== identity() || JSON.stringify(layout()) !== JSON.stringify(initial);
    const ready = !!frame.contentWindow?.previewBoard;
    const values = draft();
    const changed = JSON.stringify(values) !== JSON.stringify(initial);
    apply.disabled = stale || !ready || !changed;
    $id('previewReset').textContent = stale ? 'Reload layout' : 'Revert';
    notice.textContent = stale ? 'Match or layout changed. Reload before applying.' : !ready ? 'Loading graphics…' :
      changed ? 'Private preview. Apply to update the stream.' : 'Changes stay here until you apply them.';
    if (stale || !ready) return;
    if (managed) {
      input('offsetX').disabled = values.position === 'top';
      for (const k of ['scale', 'offsetX', 'offsetY']) {
        input(k).parentElement.querySelector('output').textContent = k === 'scale' ? Math.round(values[k] * 100) + '%' : values[k] + ' px';
      }
    }
    const trial = { ...state, scoreboard: { ...sb(), ...(managed ? { position: values.position } : values) } };
    if (managed) trial.series = { ...state.series, ...values };
    frame.contentWindow.previewBoard(trial, rlSnap);
  }
  function clearImage() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    image.hidden = $id('previewClear').hidden = true;
    image.removeAttribute('src');
    file.value = '';
  }
  $id('previewBrowse').onclick = () => file.click();
  $id('previewClear').onclick = clearImage;
  file.onchange = () => {
    const pick = file.files[0];
    if (!pick) return;
    clearImage();
    if (!['image/png','image/jpeg','image/webp'].includes(pick.type)) { notice.textContent = 'Choose a PNG, JPEG or WebP screenshot.'; return; }
    image.src = url = URL.createObjectURL(pick);
    image.hidden = $id('previewClear').hidden = false;
  };
  image.onerror = () => { clearImage(); notice.textContent = 'Could not open that screenshot.'; };
  frame.onload = refresh;
  $id('boardPreviewBtn').onclick = () => {
    if (!state) return;
    dialog.showModal();
    frame.src = '/overlay?view=scoreboard&layoutPreview=1';
    reset();
  };
  $id('previewOptions').oninput = refresh;
  $id('previewReset').onclick = reset;
  $id('previewClose').onclick = () => dialog.close();
  dialog.onclose = () => { frame.removeAttribute('src'); clearImage(); };
  dialog.oncancel = (e) => { if (saving) e.preventDefault(); };
  apply.onclick = async () => {
    refresh();
    if (apply.disabled) return;
    saving = true;
    apply.disabled = $id('previewClose').disabled = $id('previewReset').disabled = true;
    const values = draft();
    dialog.querySelectorAll('#previewOptions input,#previewOptions select').forEach((e) => { e.disabled = true; });
    const ok = managed ? await window.seriesPanel.command('presentation', { ...values, previousPosition: initial.position }) : send({ scoreboard: values });
    saving = false;
    dialog.querySelectorAll('#previewOptions input,#previewOptions select').forEach((e) => { e.disabled = false; });
    $id('previewClose').disabled = $id('previewReset').disabled = false;
    if (ok) { dialog.close(); renderScorePanel(); }
    else { refresh(); notice.textContent = managed ? $id('seriesError').textContent || 'Another change is pending.' : 'Disconnected. Reconnect and retry.'; }
  };
  window.boardPreview = { refresh, tick() {
    if (dialog.open && sb().style === 'rl' && context === identity()) frame.contentWindow?.previewBoard?.(null, rlSnap);
  } };
})();
