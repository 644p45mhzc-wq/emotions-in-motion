'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const make = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};

// Keep this order stable: stored memories and the sticker sheet share these indices.
// Start at the character's entrance, before their introduction in the voice-over.
const moods = [
  { name: '乐乐', en: 'Joy',           color: '#ffda67', start: 46.25 },
  { name: '忧忧', en: 'Sadness',       color: '#87bfff', start: 100.60 },
  { name: '怕怕', en: 'Fear',          color: '#d1a9f3', start: 160.45 },
  { name: '怒怒', en: 'Anger',         color: '#ff857e', start: 225.70 },
  { name: '厌厌', en: 'Disgust',       color: '#b4de7d', start: 286.05 },
  { name: '焦焦', en: 'Anxiety',       color: '#ffae61', start: 344.05 },
  { name: '慕慕', en: 'Envy',          color: '#6edac9', start: 411.65 },
  { name: '尬尬', en: 'Embarrassment', color: '#f9a2bd', start: 484.85 },
  { name: '丧丧', en: 'Ennui',         color: '#999bdb', start: 556.05 },
  { name: '其他', en: 'Other',         color: '#efca98' }
];
const other = moods.length - 1;
function moodTitle(index, custom = '') {
  const {name, en} = moods[index];
  return index === other && custom.trim() ? custom.trim() : name + ' · ' + en;
}
const faceCenters = [[214,236],[625,236],[1020,236],[225,629],[625,629],[1025,630],[222,1034],[620,1034],[1015,1034]];
function face(index, color) {
  const el = make('span', 'face');
  el.setAttribute('aria-hidden', 'true');
  if (index === other) {
    el.classList.add('other');
    el.style.setProperty('--fill', color || moods[index].color);
    el.innerHTML = '<svg viewBox="0 0 100 100"><path fill="var(--fill)" d="M51 3C114 4 112 97 51 97C-10 99-15 2 51 3Z" stroke="#3d342e" stroke-width="3"/><path stroke="#392e29" stroke-width="8" stroke-linecap="round" d="M31 51v.2M50 51v.2M69 50v.2"/></svg>';
  } else {
    // A square sprite window, centered on each hand-drawn ball, including stray pencil strokes.
    const [x, y] = faceCenters[index];
    const side = 386;
    const offset = center => (center - side / 2) / (1254 - side) * 100 + '%';
    el.style.backgroundPosition = offset(x) + ' ' + offset(y);
  }
  return el;
}
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
};
function dateText(day) {
  const [y, m, d] = day.split('-');
  const week = '日一二三四五六'[new Date(day + 'T12:00:00').getDay()];
  return y + ' 年 ' + Number(m) + ' 月 ' + Number(d) + ' 日  星期' + week;
}
function titleOf(entry) {
  return moodTitle(entry.mood, entry.name);
}

let toastTimer;
function toast(text) {
  const msg = $('#message');
  clearTimeout(toastTimer);
  msg.textContent = text;
  msg.hidden = false;
  toastTimer = setTimeout(() => msg.hidden = true, 3300);
}

// Film poster and section shortcuts.
moods.slice(0,other).forEach(({start}, i) => {
  const item = make('button', 'actor actor-' + i);
  item.setAttribute('aria-label', '观看' + moodTitle(i) + '片段');
  const hint = make('span', 'hint', '▷ ' + moodTitle(i));
  item.append(face(i), hint);
  item.addEventListener('click', () => playFilm(start));
  $('#cast').append(item);
});
['star', 'spark', 'heart', 'line', 'star', 'line', 'spark'].forEach((icon, i) => {
  const decoration = make('span', 'doodle doodle-' + i);
  decoration.setAttribute('aria-hidden', 'true');
  decoration.innerHTML = '<svg class="icon"><use href="#i-' + icon + '"/></svg>';
  $('#cast').append(decoration);
});
[1,0,7].forEach(i => $('#end-faces').append(face(i)));

const movie = $('#player');
const cinema = $('#cinema');
const ending = $('#ending');
const filmStatus = $('#film-status');
const retry = $('#retry');
// Use the system playback controls in Safari and embedded iOS browsers.
movie.controls = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let pendingSeek = null;
let playAttempt = 0;
let slowTimer;
function filmNotice(message = '', action = '') {
  clearTimeout(slowTimer);
  filmStatus.hidden = !message;
  $('#film-message').textContent = message;
  retry.hidden = !action;
  retry.textContent = action;
}
function showWaiting() {
  if (!cinema.open || !filmStatus.hidden || movie.error) return;
  filmNotice(movie.readyState ? '正在缓冲…' : '正在加载影片…');
  slowTimer = setTimeout(() => {
    const full = document.fullscreenElement || cinema.classList.contains('wide');
    filmNotice(full ? '加载较慢，请稍候…' : '加载较慢，可以试试上方的直达链接');
  }, 7000);
}
function showError() {
  if (cinema.open) filmNotice('影片暂时无法播放', '重新加载');
}
async function startPlayback() {
  const attempt = ++playAttempt;
  filmNotice();
  showWaiting();
  try {
    // Call play during the tap itself, even if metadata is still loading.
    await movie.play();
  } catch (err) {
    if (!cinema.open || attempt !== playAttempt) return;
    if (err.name === 'NotAllowedError' || err.name === 'AbortError') {
      filmNotice('播放尚未开始', '点这里播放');
    } else showError();
  }
}
function seekTo(time) {
  // Some players cannot seek until loadedmetadata, especially on a cold start.
  pendingSeek = movie.readyState ? null : time;
  if (movie.readyState && movie.currentTime !== time) movie.currentTime = time;
  showPosition(time);
}
function playFilm(time = 0) {
  if (ending.open) ending.close();
  if (!cinema.open) cinema.showModal();
  if (movie.error) movie.load();
  seekTo(time);
  startPlayback();
  if (!movie.controls) $('#toggle-play').focus({preventScroll:true});
}
function exitCinema() {
  movie.pause();
  cinema.classList.remove('wide');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (movie.webkitDisplayingFullscreen) movie.webkitExitFullscreen?.();
  cinema.close();
}
// Keep the controls below the embedded subtitles, even when the user seeks.
const screenBox = $('#screen');
const seek = $('#seek');
const clock = n => [Math.floor(n/60), Math.floor(n%60)].map(v => String(v).padStart(2,'0')).join(':');
function updateControl(selector, symbol, label) {
  const button = $(selector);
  button.setAttribute('aria-label',label);
  button.title = label;
  button.querySelector('use').setAttribute('href','#i-' + symbol);
}
function showPosition(time) {
  const maximum = movie.duration || 657;
  seek.max = maximum;
  seek.value = time;
  seek.style.setProperty('--played', 100*time/maximum + '%');
  seek.setAttribute('aria-valuetext',clock(time) + ' / ' + clock(maximum));
  $('#elapsed').textContent = clock(time);
  $('#total').textContent = clock(maximum);
}
function togglePlayback() {
  if (movie.paused) startPlayback();
  else movie.pause();
}
function refreshControls() {
  if (movie.paused) updateControl('#toggle-play','play','播放');
  else updateControl('#toggle-play','pause','暂停');
  if (movie.muted) updateControl('#sound','muted','取消静音');
  else updateControl('#sound','sound','静音');
  if (document.fullscreenElement || cinema.classList.contains('wide')) updateControl('#expand','collapse','退出全屏');
  else updateControl('#expand','expand','全屏');
}
movie.addEventListener('error', showError);
movie.addEventListener('timeupdate', () => showPosition(pendingSeek ?? movie.currentTime));
movie.addEventListener('loadedmetadata', () => seekTo(pendingSeek ?? movie.currentTime));
movie.addEventListener('playing', () => filmNotice());
movie.addEventListener('waiting', () => { if (!movie.paused) showWaiting(); });
movie.addEventListener('pause', () => {
  if (movie.paused && !movie.error) {
    playAttempt++;
    filmNotice();
  }
});
['play','pause','volumechange'].forEach(type => movie.addEventListener(type,refreshControls));
document.addEventListener('fullscreenchange',refreshControls);
$('#toggle-play').onclick = togglePlayback;
if (!movie.controls) movie.onclick = togglePlayback;
$('#sound').onclick = () => { movie.muted = !movie.muted; };
seek.oninput = () => seekTo(Number(seek.value));
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (cinema.classList.contains('wide')) cinema.classList.remove('wide');
    else if (screenBox.requestFullscreen && document.fullscreenEnabled) await screenBox.requestFullscreen();
    else if (movie.webkitEnterFullscreen) movie.webkitEnterFullscreen();
    else cinema.classList.add('wide');
  } catch {
    // Some embedded browsers disallow native fullscreen. Expand within the window.
    if (!document.fullscreenElement) cinema.classList.add('wide');
  }
  refreshControls();
}
cinema.addEventListener('cancel', event => {
  if (!cinema.classList.contains('wide')) return;
  event.preventDefault();
  cinema.classList.remove('wide');
  refreshControls();
});
$('#expand').onclick = fullscreen;
cinema.addEventListener('keydown', event => {
  if (movie.controls || event.target === seek || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    const time = (pendingSeek ?? movie.currentTime) + (event.key === 'ArrowLeft' ? -5 : 5);
    seekTo(Math.max(0, Math.min(movie.duration || 657, time)));
  } else if (event.key === ' ' && event.target === cinema) {
    event.preventDefault();
    togglePlayback();
  }
});
refreshControls();
movie.addEventListener('ended', () => {
  if (!cinema.open) return;
  exitCinema();
  ending.showModal();
});
cinema.addEventListener('close', () => {
  if (cinema.open) return;
  playAttempt++;
  pendingSeek = null;
  filmNotice();
  movie.pause();
  cinema.classList.remove('wide');
  refreshControls();
});
$('#start-film').onclick = () => playFilm();
retry.onclick = () => playFilm(pendingSeek ?? movie.currentTime);
$('#direct-film').onclick = exitCinema;
$('#leave-film').onclick = exitCinema;
$('#skip-film').onclick = () => { exitCinema(); location.hash = 'write'; };
$('#to-write').onclick = () => { ending.close(); location.hash = 'write'; };
$('#replay').onclick = () => playFilm();
$$('dialog .close').forEach(el => el.onclick = () => el.closest('dialog').close());
$$('dialog.sheet').forEach(el => el.addEventListener('click', event => {
  if (event.target === el) el.close();
}));

// All persistent data stays within this browser origin. Reload before modifying
// so a second tab cannot silently wipe the entries it hasn't seen.
const KEY = 'emotions-in-motion.entries.v1';
const DRAFT = 'emotions-in-motion.draft.v1';
function validEntry(e) {
  return e && typeof e.id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(e.id)
      && typeof e.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.day)
      && Number.isFinite(Date.parse(e.day)) && new Date(e.day).toISOString().slice(0,10) === e.day
      && typeof e.name === 'string' && e.name.length <= 12
      && typeof e.color === 'string' && /^#[0-9a-f]{6}$/i.test(e.color)
      && Number.isInteger(e.mood) && !!moods[e.mood]
      && typeof e.text === 'string' && e.text.trim().length && e.text.length <= 5000;
}
function loadEntries() {
  const items = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  if (!Array.isArray(items) || !items.every(validEntry)) throw new Error('Unreadable entries');
  return items;
}
let entries = [];
let page = 0;
let freshId = null;
let editing = null;
let active = null;
let selected = null;
const capacity = 18;
function refresh() {
  try {
    entries = loadEntries();
    return true;
  } catch {
    toast('读不到记忆罐，请检查浏览器的网站存储权限。');
    return false;
  }
}
function persist(items) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
    entries = items;
    return true;
  } catch {
    return false;
  }
}
const words = $('#words');
const day = $('#day');
const customName = $('#custom-label');
const customColor = $('#custom-color');
function syncEditor() {
  $('#date-text').textContent = day.value ? dateText(day.value) : '选择日期';
  $('#short-day').textContent = day.value ? day.value.replaceAll('-', '.') : '选择日期';
  $('#word-count').textContent = words.value.length + ' / 5000';
  $('#custom').hidden = selected !== other;
  const color = selected === other ? customColor.value : moods[selected]?.color;
  $('#editor').style.setProperty('--mood', color || '#ffdc62');
  $('#mood-label').textContent = selected === null ? '' : moodTitle(selected, customName.value);
  $$('#choices button').forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === selected)));
  $('#choices .other').style.setProperty('--fill',customColor.value);
}
function draftValues() {
  return { day: day.value, mood: selected, name: customName.value, color: customColor.value, text: words.value };
}
function rememberDraft() {
  if (editing) return;
  try {
    if (words.value || selected !== null) sessionStorage.setItem(DRAFT, JSON.stringify(draftValues()));
    else sessionStorage.removeItem(DRAFT);
  } catch { /* The unsaved text remains in this tab. */ }
}
function fillEditor(data) {
  editing = data?.id ? data : null;
  day.value = data?.day || today();
  day.max = today();
  selected = data?.mood ?? null;
  customName.value = data?.name || '';
  customColor.value = data?.color || moods[other].color;
  words.value = data?.text || '';
  $('#entry-heading').textContent = editing ? '修改这篇日记' : '此刻，你是什么心情？';
  $('#cancel-edit').hidden = !editing;
  $('#save-text').textContent = editing ? '保存修改' : '放进记忆罐';
  syncEditor();
}
function restoreDraft() {
  let draft = null;
  try { draft = JSON.parse(sessionStorage.getItem(DRAFT)); } catch {}
  fillEditor(draft);
}
moods.forEach(({name, en, color}, i) => {
  const button = make('button','choice');
  button.type = 'button';
  button.style.setProperty('--tone', color);
  const english = make('span', 'translation', en);
  english.lang = 'en';
  button.setAttribute('aria-label', moodTitle(i));
  button.append(face(i), make('span','caption',name), english);
  button.onclick = () => { selected = i; syncEditor(); rememberDraft(); };
  $('#choices').append(button);
});
$('#editor').addEventListener('input', () => { syncEditor(); rememberDraft(); });
$('#cancel-edit').onclick = () => { restoreDraft(); location.hash = 'jar'; };
$('#editor').onsubmit = event => {
  event.preventDefault();
  if (selected === null) {
    toast('先选一颗代表此刻心情的小球吧。');
    $('#choices button').focus();
    return;
  }
  const text = words.value.trim();
  if (!text) { words.focus(); toast('写一句此刻的感受吧。'); return; }
  if (!refresh()) return;
  const id = editing?.id || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const record = { id, day: day.value, mood: selected, name: selected === other ? customName.value.trim() : '',
    color: selected === other ? customColor.value : moods[selected].color, text };
  const items = [...entries];
  const pos = editing ? items.findIndex(e => e.id === id) : items.length;
  if (editing && (pos < 0 || JSON.stringify(items[pos]) !== JSON.stringify(editing))) {
    toast('这篇日记在其他页面发生了变化，请先复制文字，再重新打开。');
    return;
  }
  items[pos] = record;
  if (!validEntry(record) || !persist(items)) {
    toast('没能存下日记。文字还在，请检查浏览器的可用空间。');
    return;
  }
  if (editing) restoreDraft();
  else { fillEditor(); rememberDraft(); }
  page = Math.floor(pos / capacity);
  freshId = id;
  location.hash = 'jar';
};

// Stack 5, 4, 5, 4 balls, bottom up. Older jars remain accessible at full size.
function stackPosition(i, count) {
  const row = i < 5 ? 0 : i < 9 ? 1 : i < 14 ? 2 : 3;
  const index = i - [0,5,9,14][row];
  const start = [0,5,9,14][row];
  const occupied = Math.min(row % 2 ? 4 : 5, count-start);
  const col = row ? index - (row % 2 ? 1.5 : 2) : index - (occupied-1)/2;
  return [50 + col*16.9, 84.7 - row*13.9 + Math.abs(col)*0.45];
}
function drawJar() {
  const n = entries.length;
  const pages = Math.max(1,Math.ceil(n / capacity));
  page = Math.max(0,Math.min(page, pages-1));
  const group = entries.slice(page*capacity, (page+1)*capacity);
  const container = $('#balls');
  container.replaceChildren();
  const glass = $('.glass');
  glass.classList.remove('open-jar');
  if (freshId) {
    void glass.getBoundingClientRect();
    glass.classList.add('open-jar');
  }
  $('#empty').hidden = n > 0;
  $('#jar-count').textContent = n ? '共 ' + n + ' 颗记忆球，点一颗看看吧。' : '今天的记忆，会是什么颜色？';
  $('#pages').hidden = pages < 2;
  $('#previous').disabled = page === 0;
  $('#next').disabled = page === pages-1;
  $('#page-label').textContent = '第 ' + (page+1) + ' / ' + pages + ' 罐';
  group.forEach((entry,i) => {
    const btn = make('button','ball');
    const [x,y] = stackPosition(i,group.length);
    btn.style.left = x + '%';
    btn.style.top = y + '%';
    btn.style.setProperty('--tilt', ((i * 17 + 5) % 29 - 14) + 'deg');
    btn.style.setProperty('--dx', (50-x)/17*100 + '%');
    btn.style.setProperty('--dy', (12-y)/16.1*100 + '%');
    btn.setAttribute('aria-label', '打开第' + (page*capacity+i+1) + '颗记忆球，' + entry.day + '，' + titleOf(entry));
    btn.title = entry.day + ' · ' + titleOf(entry);
    btn.append(face(entry.mood,entry.color));
    if (entry.id === freshId) btn.classList.add('dropping');
    btn.onclick = () => readEntry(entry);
    container.append(btn);
  });
  freshId = null;
}
$('#previous').onclick = () => { page--; drawJar(); };
$('#next').onclick = () => { page++; drawJar(); };
const memory = $('#memory');
function confirmDelete(show) {
  $('.read-actions').hidden = show;
  $('#confirm').hidden = !show;
  if (show) $('#keep').focus();
}
function readEntry(entry) {
  active = entry;
  $('#read-face').replaceChildren(face(entry.mood,entry.color));
  $('#read-title').textContent = titleOf(entry);
  $('#read-date').textContent = dateText(entry.day);
  $('#read-words').textContent = entry.text;
  confirmDelete(false);
  memory.showModal();
  $('#read-words').scrollTop = 0;
}
$('#edit').onclick = () => { memory.close(); fillEditor(active); location.hash = 'write'; };
$('#ask-delete').onclick = () => confirmDelete(true);
$('#keep').onclick = () => confirmDelete(false);
$('#remove').onclick = () => {
  memory.close();
  if (!refresh()) return;
  if (!entries.some(e => JSON.stringify(e) === JSON.stringify(active))) {
    toast('这颗记忆球已在其他页面发生变化。');
  } else if (!persist(entries.filter(e => e.id !== active.id))) {
    toast('没能删除日记，请检查浏览器存储。');
  }
  drawJar();
};
const backups = $('#backups');
$('#backup').onclick = () => {
  if (!refresh()) return;
  $('#download').disabled = !entries.length;
  $('#import-info').textContent = '';
  backups.showModal();
};
$('#download').onclick = () => {
  const blob = new Blob([JSON.stringify({ format: KEY, entries },null,2)], { type: 'application/json' });
  const anchor = make('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = '我的记忆罐-' + today() + '.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href),5000);
};
$('#upload').onclick = () => $('#file').click();
$('#file').onchange = async ev => {
  const file = ev.target.files[0];
  if (!file) return;
  ev.target.value = '';
  const info = $('#import-info');
  try {
    if (file.size > 20*1024*1024) throw new Error();
    const data = JSON.parse(await file.text());
    if (data.format !== KEY || !Array.isArray(data.entries) || !data.entries.every(validEntry)) throw new Error();
    const current = loadEntries();
    const ids = new Set(current.map(e => e.id));
    const incoming = [];
    for (const {id, day, mood, name, color, text} of data.entries) {
      if (ids.has(id)) continue;
      ids.add(id);
      incoming.push({id, day, mood, name, color, text});
    }
    if (incoming.length && !persist(current.concat(incoming))) {
      info.textContent = '空间不足，未导入任何内容。';
      return;
    }
    info.textContent = incoming.length ? '已放入 ' + incoming.length + ' 颗记忆球。' : '没有新的记忆球。';
    $('#download').disabled = !entries.length;
    page = Math.max(0,Math.ceil(entries.length/capacity)-1);
    drawJar();
  } catch { info.textContent = '无法读取，请选择从这里下载的 JSON 备份。'; }
};

function route() {
  const view = ['write','jar'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'film';
  $$('dialog[open]').forEach(dialog => dialog.close());
  document.body.dataset.view = view;
  $$('main > section').forEach(sec => sec.hidden = sec.id !== view);
  $$('nav a').forEach(link => {
    if (link.hash === '#' + view) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  if (view === 'jar') {
    refresh();
    if (!freshId) page = Math.max(0, Math.ceil(entries.length/capacity)-1);
    drawJar();
  } else if (view === 'write') {
    day.max = today();
    if (!editing && !words.value && selected === null) { day.value = today(); syncEditor(); }
  }
  document.title = ({film:'情绪放映中 · Emotions in Motion',write:'写日记 · 情绪放映中',jar:'记忆罐 · 情绪放映中'})[view];
  window.scrollTo(0,0);
}
restoreDraft();
window.addEventListener('hashchange', route);
window.addEventListener('storage', event => {
  if ((!event.key || event.key === KEY) && refresh()) {
    if (editing && !entries.some(e => e.id === editing.id)) restoreDraft();
    if (!$('#jar').hidden) drawJar();
  }
});
route();
