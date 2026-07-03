// ===== Состояние =====
let DATA = null;
const MATCH_BY_ID = {};
let TEAM_GROUP = {};
let PLAYER_VIEW = 'g'; // g | a | ga

// ===== Утилиты =====
const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
function showToast(msg, isErr) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast' + (isErr ? ' err' : '');
  setTimeout(() => t.classList.add('hidden'), 3200);
}
function fmtUpdated(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const date = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  return `обновлено ${date}, ${time}`;
}
function youtubeSearchUrl(home, away) {
  return 'https://www.youtube.com/results?search_query=' +
    encodeURIComponent(`${home} vs ${away} highlights World Cup 2026`);
}
function ruGroup(name) { return (name || '').replace(/^Group\s+/i, 'Группа '); }
function crestImg(url, cls) {
  if (!url) return '';
  const local = 'flags/' + url.split('/').pop();
  return `<img class="crest${cls ? ' ' + cls : ''}" src="${local}" data-fb="${url}" />`;
}
function matchGroupLabel(m) {
  if (m.stageKey !== 'GROUP') return m.stageRu;
  const letter = TEAM_GROUP[m.home.name] || TEAM_GROUP[m.away.name];
  return letter ? 'Группа ' + letter : 'Группа';
}
function mskDateKey(d) {
  return new Date(d).toLocaleDateString('ru-RU',
    { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' });
}
function mskTime(d) {
  return new Date(d).toLocaleTimeString('ru-RU',
    { timeZone: 'Europe/Moscow', hour: '2-digit', minute: '2-digit' });
}
function mskDateLong(d) {
  return new Date(d).toLocaleDateString('ru-RU',
    { timeZone: 'Europe/Moscow', weekday: 'long', day: 'numeric', month: 'long' });
}
function shortDate(d) {
  return new Date(d).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'short' });
}

// ===== Группы =====
function renderGroups() {
  const panel = $('#panel-groups');
  panel.innerHTML = '';
  const groups = (DATA && DATA.groups) || [];
  if (!groups.length) { panel.appendChild(emptyState('Таблицы групп недоступны', 'Нажмите «Обновить».')); return; }
  const grid = el('div', 'groups-grid');
  groups.forEach((g) => {
    const card = el('div', 'group-card');
    card.appendChild(el('div', 'group-head', ruGroup(g.name)));
    const table = el('table', 'stand-table');
    table.innerHTML = `<thead><tr>
      <th class="team-col">Команда</th><th>И</th><th>В</th><th>Н</th><th>П</th><th>±</th><th>О</th>
    </tr></thead>`;
    const tbody = el('tbody');
    g.table.forEach((row) => {
      const tr = el('tr');
      tr.innerHTML = `
        <td class="team-col">
          <span class="pos">${row.pos}</span>${crestImg(row.crest)}
          <span class="team-name">${row.short || row.name}</span>
        </td>
        <td>${row.played}</td><td>${row.won}</td><td>${row.draw}</td><td>${row.lost}</td>
        <td>${row.gd > 0 ? '+' : ''}${row.gd}</td><td class="pts">${row.points}</td>`;
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    card.appendChild(table);
    grid.appendChild(card);
  });
  panel.appendChild(grid);
}

// ===== Общий рендер событий (таймлайн) =====
const ICON = { goal: '⚽', yellow: '<span class="card-y">▮</span>', red: '<span class="card-r">▮</span>', sub: '⇄' };
function renderEventsHTML(m) {
  const evs = (m.events || []).filter((e) => ['goal', 'yellow', 'red', 'sub'].includes(e.kind));
  if (!evs.length) {
    const msg = m.status === 'SCHEDULED' ? 'Матч ещё не сыгран — события появятся после игры.'
      : 'Детальные события для этого матча недоступны.';
    return `<div class="ev-empty">${msg}</div>`;
  }
  return '<div class="events">' + evs.map((e) => {
    let sub = '';
    if (e.kind === 'goal') {
      const bits = [];
      if (e.assist) bits.push(`пас: ${e.assist}`);
      if (e.note) bits.push(e.note);
      sub = bits.join(' · ');
    } else { sub = e.note; }
    const content = `<span class="ev-player">${e.player || '—'}</span>${sub ? `<div class="ev-sub">${sub}</div>` : ''}`;
    return `<div class="ev">
      <div class="ev-home">${e.side === 'home' ? content : ''}</div>
      <div class="ev-min"><span class="ic">${ICON[e.kind] || ''}</span><br>${e.min}'</div>
      <div class="ev-away">${e.side === 'away' ? content : ''}</div></div>`;
  }).join('') + '</div>';
}

function ytButtonHTML(m) {
  return `<div class="mm-foot"><button class="mm-yt" data-yt="${encodeURIComponent(youtubeSearchUrl(m.home.name, m.away.name))}">
    <svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M23 12s0-3.8-.5-5.6a2.9 2.9 0 0 0-2-2C18.7 4 12 4 12 4s-6.7 0-8.5.4a2.9 2.9 0 0 0-2 2C1 8.2 1 12 1 12s0 3.8.5 5.6a2.9 2.9 0 0 0 2 2C5.3 20 12 20 12 20s6.7 0 8.5-.4a2.9 2.9 0 0 0 2-2C23 15.8 23 12 23 12zM10 15.5v-7l6 3.5-6 3.5z"/></svg>
    Хайлайты на YouTube</button></div>`;
}

// Протокол (составы): стартовый XI + запасные
function renderLineupHTML(m) {
  const lu = m.lineup;
  if (!lu || (!lu.home && !lu.away)) {
    const msg = m.status === 'SCHEDULED'
      ? 'Составы станут известны ближе к началу матча.'
      : 'Протокол этого матча недоступен.';
    return `<div class="ev-empty">${msg}</div>`;
  }
  // Стрелки замен показываем только для начавшихся матчей; события собираются по ходу игры.
  // ESPN до старта матча ставит subIn и subOut одновременно у всех — такие флаги игнорируем.
  const started = m.status === 'FINISHED' || m.status === 'IN_PLAY';
  const plRow = (p, bench) => {
    const out = started && p.subOut && !p.subIn;
    const inn = started && p.subIn && !p.subOut;
    return `<div class="lu-row${bench ? ' bench' : ''}">
      <span class="lu-num">${p.num || ''}</span>
      <span class="lu-name">${p.name || '—'}${out ? ' <span class="sub-out" title="заменён">↓</span>' : ''}${inn ? ' <span class="sub-in" title="вышел на замену">↑</span>' : ''}</span>
      <span class="lu-pos">${(p.pos && p.pos !== 'SUB') ? p.pos : ''}</span></div>`;
  };
  const col = (team, s) => {
    if (!s) return '<div class="lu-col"></div>';
    return `<div class="lu-col">
      <div class="lu-team">${crestImg(team.crest)}<span class="lu-tn">${team.short || team.name}</span>${s.formation ? `<span class="lu-form">${s.formation}</span>` : ''}</div>
      <div class="lu-sub-title">Стартовый состав</div>${s.starters.map((p) => plRow(p, false)).join('')}
      <div class="lu-sub-title">Запасные</div>${s.subs.length ? s.subs.map((p) => plRow(p, true)).join('') : '<div class="lu-empty">—</div>'}
    </div>`;
  };
  return `<div class="lineup">${col(m.home, lu.home)}${col(m.away, lu.away)}</div>`;
}

// Детали матча с вкладками «Моменты матча» и «Протокол»
function renderMatchDetail(m) {
  const played = m.status === 'FINISHED' || m.status === 'IN_PLAY';
  return `<div class="match-detail">
    <div class="mtabs">
      <button class="mtab active" data-mtab="events">Моменты матча</button>
      <button class="mtab" data-mtab="lineup">Протокол</button>
    </div>
    <div class="mtab-panel" data-panel="events">${renderEventsHTML(m)}${played ? ytButtonHTML(m) : ''}</div>
    <div class="mtab-panel hidden" data-panel="lineup">${renderLineupHTML(m)}</div>
  </div>`;
}

// ===== Матчи (с датой/временем и разворачиваемыми событиями) =====
function renderMatches() {
  const panel = $('#panel-matches');
  panel.innerHTML = '';
  const matches = (DATA && DATA.matches) || [];
  if (!matches.length) { panel.appendChild(emptyState('Матчей нет', 'Нажмите «Обновить».')); return; }
  const finished = matches.filter((m) => m.status === 'FINISHED' || m.status === 'IN_PLAY')
    .sort((a, b) => new Date(b.utcDate) - new Date(a.utcDate));
  const upcoming = matches.filter((m) => m.status === 'SCHEDULED')
    .sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate));
  if (finished.length) { panel.appendChild(el('div', 'match-section-title', 'Результаты')); appendByDay(panel, finished); }
  if (upcoming.length) { panel.appendChild(el('div', 'match-section-title', 'Расписание')); appendByDay(panel, upcoming.slice(0, 60)); }
}
function appendByDay(panel, list) {
  let curKey = null;
  list.forEach((m) => {
    const k = mskDateKey(m.utcDate);
    if (k !== curKey) { curKey = k; panel.appendChild(el('div', 'day-label', mskDateLong(m.utcDate))); }
    panel.appendChild(matchBlock(m));
  });
}
function matchBlock(m) {
  const wrap = el('div', 'match-block');
  const row = el('div', 'match-row expandable');
  const live = m.status === 'IN_PLAY';
  const played = m.status === 'FINISHED' || live;

  let scoreHtml;
  if (played) {
    let pens = '';
    if (m.home.so != null && m.away.so != null) {
      pens = ` <span style="font-size:10px;color:var(--muted)">(пен. ${m.home.so}:${m.away.so})</span>`;
    }
    scoreHtml = `<div class="m-score">${m.home.score ?? 0} : ${m.away.score ?? 0}${pens}</div>`;
  } else {
    scoreHtml = `<div class="m-score upcoming">${mskTime(m.utcDate)} МСК</div>`;
  }
  const timeLbl = played ? `<span class="m-time">${mskTime(m.utcDate)} МСК</span>` : '';
  const liveLbl = live ? `<span class="m-live">${m.statusDetail || 'LIVE'}</span>` : '';

  row.innerHTML = `
    <div class="m-team home"><span class="team-name">${m.home.short || m.home.name}</span>${crestImg(m.home.crest)}</div>
    ${scoreHtml}
    <div class="m-team away">${crestImg(m.away.crest)}<span class="team-name">${m.away.short || m.away.name}</span></div>
    <div class="m-meta">${timeLbl}<span class="m-stage">${matchGroupLabel(m)}</span>${liveLbl}
      <span class="chev">▾</span></div>`;

  const ev = el('div', 'match-events hidden');
  ev.innerHTML = renderMatchDetail(m);
  wrap.appendChild(row);
  wrap.appendChild(ev);
  return wrap;
}

// matchRow — компактная строка для вкладки «Сегодня/Завтра» (открывает модалку)
function matchRow(m, useMsk) {
  const row = el('div', 'match-row');
  row.dataset.mid = m.id;
  MATCH_BY_ID[m.id] = m;
  const live = m.status === 'IN_PLAY';
  const played = m.status === 'FINISHED' || live;
  let scoreHtml;
  if (played) {
    scoreHtml = `<div class="m-score">${m.home.score ?? 0} : ${m.away.score ?? 0}</div>`;
  } else {
    const t = useMsk ? mskTime(m.utcDate) + ' МСК'
      : new Date(m.utcDate).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    scoreHtml = `<div class="m-score upcoming">${t}</div>`;
  }
  const meta = live ? `<span class="m-live">${m.statusDetail || 'LIVE'}</span>` : `<span class="m-stage">${matchGroupLabel(m)}</span>`;
  row.innerHTML = `
    <div class="m-team home"><span class="team-name">${m.home.short || m.home.name}</span>${crestImg(m.home.crest)}</div>
    ${scoreHtml}
    <div class="m-team away">${crestImg(m.away.crest)}<span class="team-name">${m.away.short || m.away.name}</span></div>
    <div class="m-meta">${meta}</div>`;
  return row;
}

// ===== Сегодня / Завтра =====
function renderToday() {
  const panel = $('#panel-today');
  panel.innerHTML = '';
  const matches = (DATA && DATA.matches) || [];
  const now = Date.now();
  const todayKey = mskDateKey(now);
  const tomorrowKey = mskDateKey(now + 86400000);
  const upcoming = matches.filter((m) => m.status === 'SCHEDULED')
    .filter((m) => { const k = mskDateKey(m.utcDate); return k === todayKey || k === tomorrowKey; })
    .sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate));
  if (!upcoming.length) {
    panel.appendChild(emptyState('В ближайшие два дня матчей нет',
      'Здесь появятся игры на сегодня и завтра (по московскому времени).'));
    return;
  }
  const dayHuman = (ms) => new Date(ms).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'long' });
  [{ key: todayKey, label: 'Сегодня', date: dayHuman(now) },
   { key: tomorrowKey, label: 'Завтра', date: dayHuman(now + 86400000) }].forEach((day) => {
    const dayMatches = upcoming.filter((m) => mskDateKey(m.utcDate) === day.key);
    if (!dayMatches.length) return;
    panel.appendChild(el('div', 'match-section-title', `${day.label} · ${day.date}`));
    dayMatches.forEach((m) => panel.appendChild(matchRow(m, true)));
  });
}

// ===== Плей-офф =====
const BRACKET_ORDER = [
  { key: 'R32', title: '1/16 финала' }, { key: 'R16', title: '1/8 финала' },
  { key: 'QF', title: '1/4 финала' }, { key: 'SF', title: '1/2 финала' },
  { key: 'THIRD', title: 'За 3-е место' }, { key: 'FINAL', title: 'Финал' }
];
function renderBracket() {
  const panel = $('#panel-bracket');
  panel.innerHTML = '';
  const matches = (DATA && DATA.matches) || [];
  const knockout = matches.filter((m) => m.stageKey !== 'GROUP');
  if (!knockout.length) { panel.appendChild(emptyState('Плей-офф ещё не начался', 'Сетка появится после группового этапа.')); return; }
  const scroll = el('div', 'bracket-scroll');
  const bracket = el('div', 'bracket');
  BRACKET_ORDER.forEach((stage) => {
    const stageMatches = knockout.filter((m) => m.stageKey === stage.key)
      .sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate));
    if (!stageMatches.length) return;
    const col = el('div', 'bracket-col');
    col.appendChild(el('div', 'bracket-col-title', stage.title));
    stageMatches.forEach((m) => col.appendChild(tieCard(m)));
    bracket.appendChild(col);
  });
  scroll.appendChild(bracket);
  panel.appendChild(scroll);
  const final = knockout.find((m) => m.stageKey === 'FINAL' && m.status === 'FINISHED');
  if (final) {
    const winner = winnerOf(final);
    if (winner) panel.appendChild(el('div', 'champion', `<div class="lbl">★ Чемпион мира ★</div><div class="nm">${winner.name}</div>`));
  }
}
function winnerOf(m) {
  if (m.home.winner) return m.home;
  if (m.away.winner) return m.away;
  if (m.home.score == null) return null;
  if (m.home.score > m.away.score) return m.home;
  if (m.away.score > m.home.score) return m.away;
  if (m.home.so != null) return m.home.so >= m.away.so ? m.home : m.away;
  return null;
}
function tieCard(m) {
  const isFinal = m.stageKey === 'FINAL';
  const tie = el('div', 'tie' + (isFinal ? ' final' : ''));
  tie.dataset.mid = m.id;
  tie.style.cursor = 'pointer';
  MATCH_BY_ID[m.id] = m;
  const played = m.status === 'FINISHED';
  const w = played ? winnerOf(m) : null;
  const teamRow = (t) => {
    const win = w && w === t, lose = played && w && w !== t;
    const sc = played ? `${t.score ?? 0}${t.so != null ? ` (${t.so})` : ''}` : '';
    return `<div class="tie-team ${win ? 'win' : ''} ${lose ? 'lose' : ''}">
      <span class="nm">${crestImg(t.crest)}${t.short || t.name}</span><span class="sc">${sc}</span></div>`;
  };
  const when = played
    ? shortDate(m.utcDate)
    : `${shortDate(m.utcDate)} · ${mskTime(m.utcDate)} МСК`;
  tie.innerHTML = `<div class="tie-date">${when}</div>` + teamRow(m.home) + teamRow(m.away);
  return tie;
}

// ===== Бомбардиры / ассистенты / гол+пас =====
const METRIC_LABEL = { g: 'голы', a: 'ассисты', ga: 'гол+пас' };
function sortByView(v) {
  if (v === 'a') return (x, y) => y.a - x.a || y.ga - x.ga || y.g - x.g;
  if (v === 'ga') return (x, y) => y.ga - x.ga || y.g - x.g;
  return (x, y) => y.g - x.g || y.ga - x.ga;
}
function renderPlayers() {
  const panel = $('#panel-scorers');
  panel.innerHTML = '';
  const players = (DATA && DATA.players) || [];
  if (!players.length) { panel.appendChild(emptyState('Статистика пуста', 'Появится после первых голов.')); return; }
  players.forEach((p, i) => { p._i = i; });

  const seg = el('div', 'seg');
  [['g', 'Голы'], ['a', 'Ассисты'], ['ga', 'Гол+пас']].forEach(([k, label]) => {
    const b = el('button', 'seg-btn' + (PLAYER_VIEW === k ? ' active' : ''), label);
    b.onclick = () => { PLAYER_VIEW = k; renderPlayers(); };
    seg.appendChild(b);
  });
  panel.appendChild(seg);

  // В каждом режиме показываем только игроков с ненулевым показателем
  const metric = (p) => (PLAYER_VIEW === 'g' ? p.g : PLAYER_VIEW === 'a' ? p.a : p.ga);
  const sorted = players.filter((p) => metric(p) > 0).sort(sortByView(PLAYER_VIEW));
  if (!sorted.length) { panel.appendChild(emptyState('Пока нет данных', 'Появится после первых матчей.')); return; }
  const list = el('div', 'scorers-list');
  sorted.forEach((p, rank) => {
    const row = el('div', 'scorer-row');
    row.dataset.pi = p._i;
    row.innerHTML = `
      <div class="scorer-rank">${rank + 1}</div>
      <div class="scorer-info">${crestImg(p.crest)}
        <div><div class="scorer-name">${p.player}</div><div class="scorer-team">${p.team || ''}</div></div></div>
      <div class="scorer-stats">
        <div class="stat hot"><b>${metric(p)}</b><small>${METRIC_LABEL[PLAYER_VIEW]}</small></div>
      </div>`;
    list.appendChild(row);
  });
  panel.appendChild(list);
}

// ===== Модалка: матч =====
function openMatch(id) {
  const m = MATCH_BY_ID[id];
  if (!m) return;
  const played = m.status === 'FINISHED' || m.status === 'IN_PLAY';
  let scoreHtml;
  if (played) {
    const pens = (m.home.so != null) ? `<small>по пенальти ${m.home.so} : ${m.away.so}</small>` : '';
    scoreHtml = `<div class="mm-score">${m.home.score ?? 0} : ${m.away.score ?? 0}${pens}</div>`;
  } else {
    scoreHtml = `<div class="mm-score" style="font-size:18px">${mskTime(m.utcDate)} МСК</div>`;
  }
  const dateStr = `${mskDateLong(m.utcDate)}, ${mskTime(m.utcDate)} МСК`;
  const venue = m.venue ? `<div class="mm-date">${m.venue}</div>` : '';
  $('#matchModalBody').innerHTML = `
    <div class="mm-head">
      <div class="mm-stage">${matchGroupLabel(m)}</div>
      <div class="mm-teams">
        <div class="mm-team">${crestImg(m.home.crest)}<div class="nm">${m.home.name}</div></div>
        ${scoreHtml}
        <div class="mm-team">${crestImg(m.away.crest)}<div class="nm">${m.away.name}</div></div>
      </div>
      <div class="mm-date">${dateStr}</div>${venue}
    </div>
    ${renderMatchDetail(m)}`;
  $('#matchModal').classList.remove('hidden');
}

// ===== Модалка: игрок =====
function playerLine(c, isAssist) {
  const opp = c.side === 'home' ? (c.awayShort || c.away) : (c.homeShort || c.home);
  const oppCrest = c.side === 'home' ? c.awayCrest : c.homeCrest;
  const extra = isAssist ? `→ ${c.scorer}` : (c.note || '');
  return `<div class="pl-line">
    <span class="pl-min">${c.min}'</span>${crestImg(oppCrest)}
    <span class="pl-opp">${opp}</span>
    <span class="pl-sc">${c.hs}:${c.as}</span>
    <span class="pl-extra">${extra || ''}</span>
    <span class="pl-date">${c.stage} · ${shortDate(c.date)}</span>
  </div>`;
}
function openPlayer(i) {
  const p = DATA.players[i];
  if (!p) return;
  const goalsHtml = p.goals.length ? p.goals.map((g) => playerLine(g, false)).join('') : '<div class="ev-empty">Голов нет</div>';
  const assistsHtml = p.assists.length ? p.assists.map((g) => playerLine(g, true)).join('') : '<div class="ev-empty">Голевых передач нет</div>';
  $('#matchModalBody').innerHTML = `
    <div class="pl-head">
      ${crestImg(p.crest, 'pl-crest')}
      <div><div class="pl-name">${p.player}</div><div class="pl-team">${p.team || ''}</div></div>
    </div>
    <div class="pl-stats">
      <div><b>${p.g}</b><span>голы</span></div>
      <div><b>${p.a}</b><span>ассисты</span></div>
      <div class="hot"><b>${p.ga}</b><span>гол+пас</span></div>
    </div>
    <div class="events-title">Голы (${p.g})</div>${goalsHtml}
    <div class="events-title">Голевые передачи (${p.a})</div>${assistsHtml}`;
  $('#matchModal').classList.remove('hidden');
}
function closeMatch() { $('#matchModal').classList.add('hidden'); }

// ===== Общее =====
function emptyState(title, text) { return el('div', 'empty', `<h3>${title}</h3><p>${text}</p>`); }
function buildTeamGroupMap() {
  TEAM_GROUP = {};
  (DATA && DATA.groups || []).forEach((g) => {
    const letter = ruGroup(g.name).replace('Группа ', '');
    g.table.forEach((t) => { TEAM_GROUP[t.name] = letter; });
  });
}
function renderAll() {
  buildTeamGroupMap();
  renderGroups();
  renderToday();
  renderMatches();
  renderBracket();
  renderPlayers();
  $('#updated').textContent = DATA ? fmtUpdated(DATA.fetchedAt) : '';
}

// ===== Тема =====
function applyTheme(theme) {
  document.body.setAttribute('data-theme', theme);
  try { localStorage.setItem('theme', theme); } catch (e) {}
}
function toggleTheme() {
  const cur = document.body.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  applyTheme(cur === 'light' ? 'dark' : 'light');
}

// ===== Вкладки =====
function switchTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  ['groups', 'today', 'matches', 'bracket', 'scorers'].forEach((p) => {
    $('#panel-' + p).classList.toggle('hidden', p !== name);
  });
}

// ===== Загрузка =====
async function loadCacheFirst() {
  const cache = await window.api.getCache();
  if (cache && cache.ok) { DATA = cache; renderAll(); }
}
async function refresh() {
  if (!DATA) $('#loader').classList.remove('hidden');
  $('#refreshBtn').style.opacity = '0.5';
  const res = await window.api.refresh();
  $('#refreshBtn').style.opacity = '1';
  $('#loader').classList.add('hidden');
  if (res && res.ok) { DATA = res; renderAll(); showToast('Данные обновлены'); }
  else {
    showToast('Ошибка обновления: ' + (res && res.error || 'нет сети'), true);
    if (!DATA) $('#panel-groups').appendChild(emptyState('Не удалось загрузить данные', 'Проверьте интернет и нажмите «Обновить».'));
  }
}

// ===== События =====
window.addEventListener('DOMContentLoaded', async () => {
  $('#tabs').addEventListener('click', (e) => { if (e.target.dataset.tab) switchTab(e.target.dataset.tab); });
  $('#refreshBtn').onclick = refresh;
  $('#themeBtn').onclick = toggleTheme;
  $('#closeMatch').onclick = closeMatch;
  $('#matchModal').onclick = (e) => { if (e.target.id === 'matchModal') closeMatch(); };

  try { applyTheme(localStorage.getItem('theme') === 'light' ? 'light' : 'dark'); } catch (e) { applyTheme('dark'); }

  // Откат флага на сетевой URL, если локального файла нет
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG' && img.dataset && img.dataset.fb) {
      const fb = img.dataset.fb; img.removeAttribute('data-fb'); img.src = fb;
    }
  }, true);

  // Делегирование кликов
  document.addEventListener('click', (e) => {
    const yt = e.target.closest('.yt-btn, .mm-yt');
    if (yt) { e.stopPropagation(); window.api.openExternal(decodeURIComponent(yt.dataset.yt)); return; }
    // Переключение вкладок «Моменты матча» / «Протокол» внутри карточки
    const mt = e.target.closest('.mtab');
    if (mt) {
      const cont = mt.closest('.match-detail');
      if (cont) {
        cont.querySelectorAll('.mtab').forEach((b) => b.classList.toggle('active', b === mt));
        const which = mt.dataset.mtab;
        cont.querySelectorAll('.mtab-panel').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== which));
      }
      return;
    }
    const exp = e.target.closest('.match-row.expandable');
    if (exp) {
      const ev = exp.nextElementSibling;
      if (ev && ev.classList.contains('match-events')) ev.classList.toggle('hidden');
      exp.classList.toggle('open');
      return;
    }
    const pl = e.target.closest('.scorer-row');
    if (pl && pl.dataset.pi != null) { openPlayer(+pl.dataset.pi); return; }
    const card = e.target.closest('[data-mid]');
    if (card) openMatch(card.dataset.mid);
  });

  window.api.onDataUpdated((data) => {
    if (data && data.ok) { DATA = data; renderAll(); showToast('Утреннее обновление'); }
  });

  await loadCacheFirst();
  refresh();
});
