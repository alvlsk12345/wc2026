// ==== Слой данных для браузера (PWA) ====
// Данные берутся напрямую из публичного API ESPN (CORS: *), без сервера.
// Кэш и протоколы матчей хранятся в IndexedDB. Первый экран — из вшитого data.json.

const ESPN = 'https://site.api.espn.com/apis';
const LEAGUE = 'soccer/fifa.world';
const SEASON_START = '20260611';
const SEASON_END = '20260719';

// ---------- IndexedDB (без лимитов localStorage) ----------
function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('wc2026', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function idbGet(key) {
  const db = await idb();
  return new Promise((resolve) => {
    const tx = db.transaction('kv', 'readonly').objectStore('kv').get(key);
    tx.onsuccess = () => resolve(tx.result);
    tx.onerror = () => resolve(undefined);
  });
}
async function idbSet(key, val) {
  const db = await idb();
  return new Promise((resolve) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

// ---------- ESPN ----------
async function espnGet(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

const STAGE = {
  'group-stage': { key: 'GROUP', ru: 'Группа', order: 0 },
  'round-of-32': { key: 'R32', ru: '1/16 финала', order: 1 },
  'round-of-16': { key: 'R16', ru: '1/8 финала', order: 2 },
  'quarterfinals': { key: 'QF', ru: '1/4 финала', order: 3 },
  'semifinals': { key: 'SF', ru: '1/2 финала', order: 4 },
  '3rd-place-match': { key: 'THIRD', ru: 'За 3-е место', order: 5 },
  'final': { key: 'FINAL', ru: 'Финал', order: 6 }
};
function mapStatus(state) { return state === 'post' ? 'FINISHED' : state === 'in' ? 'IN_PLAY' : 'SCHEDULED'; }

function classifyEvent(det) {
  const txt = (det.type && det.type.text) || '';
  if (det.scoringPlay || /goal/i.test(txt) || (det.penaltyKick && !/missed|saved/i.test(txt))) {
    if (det.ownGoal) return { kind: 'goal', note: 'автогол' };
    if (det.penaltyKick) return { kind: 'goal', note: 'пенальти' };
    return { kind: 'goal', note: '' };
  }
  if (det.redCard) return { kind: 'red', note: 'красная карточка' };
  if (det.yellowCard) return { kind: 'yellow', note: 'жёлтая карточка' };
  if (/substitution/i.test(txt)) return { kind: 'sub', note: 'замена' };
  return null;
}

function normalizeMatch(ev) {
  const c = ev.competitions[0];
  const slug = (ev.season && ev.season.slug) || 'group-stage';
  const st = STAGE[slug] || { key: 'GROUP', ru: 'Группа', order: 0 };
  const comps = c.competitors || [];
  const homeC = comps.find((t) => t.homeAway === 'home') || comps[0] || {};
  const awayC = comps.find((t) => t.homeAway === 'away') || comps[1] || {};
  const team = (tc) => {
    const t = tc.team || {};
    return {
      id: t.id, name: t.displayName || t.name || 'TBD',
      short: t.shortDisplayName || t.abbreviation || t.displayName || 'TBD',
      abbr: t.abbreviation || '',
      crest: t.logo || (t.logos && t.logos[0] && t.logos[0].href) || '',
      score: tc.score != null ? Number(tc.score) : null,
      so: tc.shootoutScore != null && tc.shootoutScore !== '' ? Number(tc.shootoutScore) : null,
      winner: !!tc.winner, advance: !!tc.advance
    };
  };
  const home = team(homeC), away = team(awayC);
  const events = [];
  (c.details || []).forEach((det) => {
    const cls = classifyEvent(det);
    if (!cls) return;
    const teamId = det.team && det.team.id;
    const side = teamId === away.id && teamId !== home.id ? 'away' : (teamId === home.id ? 'home' : (teamId === away.id ? 'away' : 'home'));
    const aths = det.athletesInvolved || [];
    const player = aths[0] ? (aths[0].displayName || aths[0].shortName || '') : '';
    let note = cls.note;
    if (cls.kind === 'sub' && aths[1]) note = `${aths[0] ? aths[0].displayName : ''} ⇄ ${aths[1].displayName}`;
    const minute = (det.clock && det.clock.displayValue) ? det.clock.displayValue.replace("'", '') : '';
    events.push({ min: minute, kind: cls.kind, side, player, note });
  });
  events.sort((a, b) => (parseInt(a.min) || 0) - (parseInt(b.min) || 0));
  return {
    id: ev.id, utcDate: ev.date, stageKey: st.key, stageRu: st.ru, stageOrder: st.order,
    status: mapStatus(ev.status && ev.status.type && ev.status.type.state),
    statusDetail: (ev.status && ev.status.type && ev.status.type.description) || '',
    venue: (c.venue && c.venue.fullName) || (ev.venue && ev.venue.fullName) || '',
    home, away, events
  };
}

function sideOf(teamId, home, away) {
  if (teamId && teamId === home.id) return 'home';
  if (teamId && teamId === away.id) return 'away';
  return null;
}
function parseSummaryEvents(keyEvents, home, away) {
  const events = [];
  (keyEvents || []).forEach((e) => {
    const t = (e.type && e.type.text) || '';
    const text = e.text || '';
    const min = (e.clock && e.clock.displayValue) ? e.clock.displayValue.replace("'", '') : '';
    const parts = (e.participants || []).map((p) => p.athlete && (p.athlete.displayName || p.athlete.shortName)).filter(Boolean);
    const side = sideOf(e.team && e.team.id, home, away) || 'home';
    if (e.scoringPlay || /goal/i.test(t)) {
      const own = /own goal/i.test(t) || /own goal/i.test(text);
      const pen = /penalt/i.test(t) || /penalt/i.test(text);
      events.push({ min, kind: 'goal', side, player: parts[0] || '', assist: own ? '' : (parts[1] || ''), note: own ? 'автогол' : (pen ? 'пенальти' : '') });
    } else if (/red card/i.test(t)) {
      events.push({ min, kind: 'red', side, player: parts[0] || '', assist: '', note: 'красная карточка' });
    } else if (/yellow card/i.test(t)) {
      events.push({ min, kind: 'yellow', side, player: parts[0] || '', assist: '', note: 'жёлтая карточка' });
    } else if (/substitution/i.test(t)) {
      events.push({ min, kind: 'sub', side, player: parts[0] || '', assist: parts[1] || '', note: 'замена' });
    }
  });
  events.sort((a, b) => (parseInt(a.min) || 0) - (parseInt(b.min) || 0));
  return events;
}

function parseLineup(rosters, home, away) {
  if (!rosters || !rosters.length) return null;
  const side = (t) => {
    const players = (t.roster || []).map((p) => ({
      name: (p.athlete && (p.athlete.displayName || p.athlete.shortName)) || '',
      pos: (p.position && p.position.abbreviation) || '', num: p.jersey || '',
      starter: !!p.starter, subIn: !!p.subbedIn, subOut: !!p.subbedOut, place: p.formationPlace || 99
    }));
    return { formation: t.formation || '', starters: players.filter((p) => p.starter).sort((a, b) => a.place - b.place), subs: players.filter((p) => !p.starter) };
  };
  let h = null, a = null;
  rosters.forEach((t) => { const isHome = t.homeAway === 'home' || (t.team && t.team.id === home.id); if (isHome) h = side(t); else a = side(t); });
  return (h || a) ? { home: h, away: a } : null;
}

function matchCtx(m, e) {
  return {
    mid: m.id, min: e.min, note: e.note, side: e.side,
    home: m.home.name, away: m.away.name, homeShort: m.home.short, awayShort: m.away.short,
    homeCrest: m.home.crest, awayCrest: m.away.crest,
    hs: m.home.score, as: m.away.score, date: m.utcDate, stage: m.stageRu
  };
}
function buildPlayers(matches) {
  const map = new Map();
  const get = (name, s) => {
    const key = name + '|' + (s.name || '');
    if (!map.has(key)) map.set(key, { player: name, team: s.name, crest: s.crest, goals: [], assists: [] });
    return map.get(key);
  };
  matches.forEach((m) => {
    (m.events || []).forEach((e) => {
      if (e.kind !== 'goal' || e.note === 'автогол' || !e.player) return;
      const s = e.side === 'home' ? m.home : m.away;
      get(e.player, s).goals.push(matchCtx(m, e));
      if (e.assist) get(e.assist, s).assists.push(Object.assign({ scorer: e.player }, matchCtx(m, e)));
    });
  });
  return [...map.values()].map((p) => ({
    player: p.player, team: p.team, crest: p.crest,
    g: p.goals.length, a: p.assists.length, ga: p.goals.length + p.assists.length, goals: p.goals, assists: p.assists
  })).filter((p) => p.g || p.a).sort((x, y) => y.ga - x.ga || y.g - x.g).slice(0, 250);
}

function normalizeGroups(stand) {
  const out = [];
  (stand.children || []).forEach((g) => {
    const entries = (g.standings && g.standings.entries) || [];
    const table = entries.map((e) => {
      const s = {};
      (e.stats || []).forEach((x) => { s[x.name] = x.value != null ? x.value : x.displayValue; });
      const t = e.team || {};
      return {
        pos: s.rank || 0, name: t.displayName || t.name, short: t.shortDisplayName || t.abbreviation || t.displayName,
        crest: (t.logos && t.logos[0] && t.logos[0].href) || t.logo || '',
        played: s.gamesPlayed || 0, won: s.wins || 0, draw: s.ties || 0, lost: s.losses || 0,
        gf: s.pointsFor || 0, ga: s.pointsAgainst || 0, gd: s.pointDifferential || 0, points: s.points || 0, advanced: !!s.advanced
      };
    }).sort((a, b) => a.pos - b.pos);
    out.push({ name: g.name || g.abbreviation || 'Группа', table });
  });
  return out;
}

async function pool(items, limit, worker) {
  const out = [];
  let i = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await worker(items[idx], idx); }
  });
  await Promise.all(runners);
  return out;
}

// Первичный сид events-кэша из вшитого файла (один раз)
async function seedEventsCache() {
  let ev = await idbGet('events');
  if (ev) return ev;
  try { ev = await (await fetch('events-seed.json')).json(); } catch (e) { ev = {}; }
  await idbSet('events', ev || {});
  return ev || {};
}

async function fetchAll() {
  try {
    const [sb, stand] = await Promise.all([
      espnGet(`${ESPN}/site/v2/sports/${LEAGUE}/scoreboard?dates=${SEASON_START}-${SEASON_END}&limit=400`),
      espnGet(`${ESPN}/v2/sports/${LEAGUE}/standings`)
    ]);
    const matches = (sb.events || []).map(normalizeMatch).sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate));
    const evCache = await seedEventsCache();
    const now = Date.now(), SOON = 24 * 3600 * 1000, RECENT = 6 * 3600 * 1000;
    const needSummary = (m) => {
      if (m.status === 'FINISHED') return !evCache[m.id] || evCache[m.id].status !== 'FINISHED' || !evCache[m.id].lineup;
      if (m.status === 'IN_PLAY') return true;
      const dt = new Date(m.utcDate).getTime() - now;
      return dt < SOON && dt > -RECENT;
    };
    const need = matches.filter(needSummary);
    if (need.length) {
      await pool(need, 8, async (m) => {
        try {
          const s = await espnGet(`${ESPN}/site/v2/sports/${LEAGUE}/summary?event=${m.id}`);
          evCache[m.id] = { status: m.status, events: parseSummaryEvents(s.keyEvents, m.home, m.away), lineup: parseLineup(s.rosters, m.home, m.away) };
        } catch (e) { /* запасной вариант — встроенные события */ }
      });
      await idbSet('events', evCache);
    }
    matches.forEach((m) => {
      const c = evCache[m.id];
      if (!c) return;
      if (c.events && c.events.length) m.events = c.events;
      if (c.lineup) m.lineup = c.lineup;
    });
    const payload = { ok: true, fetchedAt: new Date().toISOString(), matches, groups: normalizeGroups(stand), players: buildPlayers(matches) };
    await idbSet('cache', payload);
    return payload;
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ---------- Браузерный аналог window.api ----------
window.api = {
  async getCache() {
    const c = await idbGet('cache');
    if (c) return c;
    try { return await (await fetch('data.json')).json(); } catch (e) { return null; }
  },
  refresh: () => fetchAll(),
  openExternal: (url) => window.open(url, '_blank', 'noopener'),
  onDataUpdated: () => {} // фонового обновления в PWA нет
};

// Обновлять при возвращении в приложение, если данные старее 20 минут
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (typeof DATA === 'undefined' || !DATA) return;
  const age = Date.now() - new Date(DATA.fetchedAt).getTime();
  if (age > 20 * 60 * 1000 && typeof refresh === 'function') refresh();
});

// Регистрация service worker (офлайн-оболочка)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
