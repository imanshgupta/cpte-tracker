// Test harness for ansh.js — stubs just enough DOM to render, and keeps
// innerHTML per element id so assertions can inspect real output.
const fs = require('fs');

const store = {};
const els = {};
function mkEl(id) {
  return {
    id, innerHTML: '', textContent: '', value: '', className: '', style: {},
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      toggle(c, on) { on === undefined ? (this._s.has(c) ? this._s.delete(c) : this._s.add(c)) : (on ? this._s.add(c) : this._s.delete(c)); },
      contains(c) { return this._s.has(c); } },
    querySelector() { return mkEl('_child'); },
    addEventListener() {},
  };
}
function getEl(id) { return els[id] || (els[id] = mkEl(id)); }

global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => store[k] = v, removeItem: k => delete store[k] };
global.document = { getElementById: getEl, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} };
global.window = { addEventListener() {},
  firebaseDB: {}, firestoreDoc: () => ({}), firestoreSetDoc: () => Promise.resolve() };
global.confirm = () => true;

global.__TODAY = [2026, 7, 24];              // Aug 24 2026 = plan day 1
const RD = Date;
global.Date = class extends RD {
  constructor(...a) { if (!a.length) super(...global.__TODAY); else super(...a); }
};
// Only the study-timer code reads Date.now(); peg it to simulated midnight of
// __TODAY so timer math is deterministic regardless of the machine's real clock.
global.Date.now = () => new RD(...global.__TODAY).getTime();

// ── tiny assertion framework ──────────────────────────────────────────────
let pass = 0, fail = 0, section = '';
const fails = [];
function S(name) { section = name; console.log('\n\x1b[1m── ' + name + ' ' + '─'.repeat(Math.max(0, 62 - name.length)) + '\x1b[0m'); }
function t(name, fn) {
  try { fn(); pass++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  catch (e) { fail++; fails.push(section + ' › ' + name + ' :: ' + e.message);
    console.log('  \x1b[31m✗ ' + name + '\x1b[0m\n      ' + e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'mismatch') + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); }

const code = fs.readFileSync('ansh.js', 'utf8') + `
;global.__api = {
  reset(){ localStorage.removeItem(STORAGE_KEY); STATE = loadState(); invalidatePlan(); },
  setToday(y,m,d){ global.__TODAY=[y,m-1,d]; invalidatePlan(); },
  setUser(u){ CURRENT_USER = u; },
  g:{ WEEKS, STREAMS, TRACK_DEFS, GFG_MODULES, SLOT_H, HANDOVER, PLAN_START, PLAN_END, GFG_DAILY_VIDEO_H, SQL_DAILY_H, DSA_PRACTICE_MULT },
  f:{ getPlan, invalidatePlan, assignmentFor, streamForSlot, slotMeta, toggleSlot, setTrackTopic,
      toggleModule, toggleTopic, toggleVideo, renderToday, renderWeeks, showWeek, renderGFG, renderTrackTab, renderBudget,
      renderRules, renderPace, renderDayContent, showTab, findDay, daysBetween, todayStr,
      isEvenDay, isJavaWeek, streamUnits, unitDone, renderWeekStrip, fmtH, resetAll, loadState, getDefaultState, courseUrlFor,
      ensureLedger, createBaseline, resetBaseline, ledgerOf, streamLedger, lateItems, recentDone, renderProgress,
      ledgerChip, gfgTopicChip, renderLateBanner, unitKey, addDays,
      programFinish, renderFinishFlash, slipFlag,
      normalizeTimer, reconcileStudyTimer, startStudyTimer, stopStudyTimer, timerCurrentSec,
      renderTimer, fmtDur, fmtClock, yesterdayStr, dayEndMs, timerYesterdayTotal,
      studyStreak, bestStudyStreak, dayTotalSec, shiftDateStr, streakCardHTML, mountainChartHTML, heatmapHTML, setMountainRange,
      applyRemoteTimer, setTimerSync, finalizeDayRemote, loadTimerHistory,
      boundedLiveSec, dayStartMs, mergeSessions, sessionsTotal, mergeDayEntry },
  get state(){ return STATE; },
  get timer(){ return TIMER; },
  get timerHistory(){ return TIMER_HISTORY; },
  setTimer(o){ TIMER = normalizeTimer(o); },
  setHistory(h){ TIMER_HISTORY = h || {}; },
  resetTimer(){ TIMER = defaultStudyTimer(); TIMER_HISTORY = {}; },
};`;
eval(code);

const { g, f } = global.__api;
const R = () => global.__api.reset();
const firstSessionOf = (stream, slot) => {
  const bd = f.getPlan().byDate;
  for (const d of Object.keys(bd).sort()) {
    const a = bd[d][slot];
    if (a && a.stream === stream) return { date: d, units: a.units };
  }
  return null;
};
const sessionsFor = (stream) => {
  const bd = f.getPlan().byDate, out = [];
  Object.keys(bd).sort().forEach(d => ['a','b','c','d'].forEach(sl => {
    const a = bd[d][sl]; if (a && a.stream === stream) out.push({ date: d, slot: sl, units: a.units });
  }));
  return out;
};
const markTrackGroup = (track, groupId) => {
  const grp = g.TRACK_DEFS[track].groups.find(x => x.id === groupId);
  grp.topics.forEach(tp => f.setTrackTopic(track, tp.id, 'done', groupId, true));
};
const markGfgVideos = (topicId, n) => { for (let i = 1; i <= n; i++) f.toggleVideo(topicId, i); };

// ══════════════════════════════════════════════════════════════════════════
S('1. Pull-forward — finishing fast advances the flow');
R();
let BASE = {};
t('baseline: Java starts day 1 at the top of Part A', () => {
  const j = sessionsFor('java');
  eq(j[0].date, '2026-08-24', 'first Java session');
  const firstUnit = f.streamUnits('java')[0];
  eq(j[0].units[0].id, firstUnit.id, 'day 1 leads with the first curriculum row');
  ok(j[0].units[0].gname.indexOf('Part A') >= 0, 'and it is in Part A');
  BASE.collections = j.find(s => s.units.some(u => u.gname.indexOf('Collections') >= 0)).date;
  BASE.concurrency = j.find(s => s.units.some(u => u.gname.indexOf('Concurrency') >= 0)).date;
  console.log('        baseline: Collections ' + BASE.collections + ', Concurrency ' + BASE.concurrency);
});
t('clear Part A → Part B becomes day 1, Collections pulls up', () => {
  markTrackGroup('java', 'java-a');
  f.invalidatePlan();
  const j = sessionsFor('java');
  eq(j[0].date, '2026-08-24', 'still day 1');
  ok(j[0].units[0].gname.indexOf('Strings') >= 0, 'day 1 now Strings, got: ' + j[0].units[0].gname);
  const coll = j.find(s => s.units.some(u => u.gname.indexOf('Collections') >= 0));
  ok(coll.date < BASE.collections, 'Collections pulled up: ' + coll.date);
  console.log('        Collections ' + BASE.collections + ' → ' + coll.date);
});
t('clear Parts B+C+D too → Concurrency pulls up from Nov 15', () => {
  ['java-b','java-c','java-d'].forEach(gid => markTrackGroup('java', gid));
  f.invalidatePlan();
  const conc = sessionsFor('java').find(s => s.units.some(u => u.gname.indexOf('Concurrency') >= 0));
  ok(conc.date < BASE.concurrency, 'Concurrency pulled up: ' + conc.date);
  console.log('        Concurrency ' + BASE.concurrency + ' → ' + conc.date);
});
t('AWS pulls up independently of Java', () => {
  R();
  const before = sessionsFor('aws').find(s => s.units.some(u => u.gname.indexOf('S3') >= 0)).date;
  ['cl-saa-intro','cl-saa-acct','cl-saa-fund','cl-saa-iam'].forEach(gid => markTrackGroup('cloud', gid));
  f.invalidatePlan();
  const after = sessionsFor('aws').find(s => s.units.some(u => u.gname.indexOf('S3') >= 0)).date;
  ok(after < before, 'S3 should pull up');
  console.log('        AWS S3 ' + before + ' → ' + after);
});
t('DSA pulls up when GFG videos are marked done', () => {
  R();
  const before = sessionsFor('dsa').find(s => s.units.some(u => u.topic === 'basics-arrays')).date;
  markGfgVideos('basics-dsa-intro', 2);
  markGfgVideos('basics-analysis', 15);
  f.invalidatePlan();
  const after = sessionsFor('dsa').find(s => s.units.some(u => u.topic === 'basics-arrays')).date;
  ok(after <= before, 'Arrays should pull up');
  console.log('        DSA Arrays ' + before + ' → ' + after);
});
t('every stream ends earlier when half its backlog is cleared', () => {
  R();
  const endOf = st => { const s = sessionsFor(st); return s.length ? s[s.length-1].date : null; };
  const before = {}; ['java','spring','aws','sd','sql'].forEach(st => before[st] = endOf(st));
  ['java','spring','sd','sql'].forEach(tr => {
    const groups = g.TRACK_DEFS[tr === 'aws' ? 'cloud' : tr].groups;
    groups.forEach(grp => grp.topics.forEach((tp, i) => { if (i % 2 === 0) f.setTrackTopic(tr, tp.id, 'done', grp.id, true); }));
  });
  g.TRACK_DEFS.cloud.groups.forEach(grp => { if (grp.id.indexOf('cl-saa-') !== 0) return;
    grp.topics.forEach((tp,i) => { if (i % 2 === 0) f.setTrackTopic('cloud', tp.id, 'done', grp.id, true); }); });
  f.invalidatePlan();
  ['java','spring','aws','sd','sql'].forEach(st => {
    const now = endOf(st);
    ok(now === null || now <= before[st], st + ' end date should not slip (' + before[st] + ' → ' + now + ')');
  });
  console.log('        all five streams ended on or before their baseline');
});

// ══════════════════════════════════════════════════════════════════════════
S('2. Roll-forward — skipped days are not lost');
t('skipping 30 days keeps the backlog and raises density', () => {
  R();
  const p1 = f.getPlan().pace.aws;
  global.__api.setToday(2026, 9, 23);
  const p2 = f.getPlan().pace.aws;
  eq(p2.left, p1.left, 'nothing completed, so nothing lost');
  ok(p2.sessions < p1.sessions, 'fewer sessions remain');
  ok(p2.load > p1.load, 'load per session rises');
  ok(p2.ratio > 1.15, 'flagged as behind, ratio=' + p2.ratio.toFixed(2));
  console.log('        ' + p1.sessions + ' sessions @' + f.fmtH(p1.load) + ' → ' + p2.sessions + ' @' + f.fmtH(p2.load) + '  (' + p2.ratio.toFixed(1) + '×)');
});
t('a stream with no sessions left is flagged stranded, not silently dropped', () => {
  R();
  // Cloud has no dedicated block in the focused plan — it only ever gets a
  // genuine last-resort handover slot — so at baseline it is fully stranded.
  const p = f.getPlan().pace.clocal;
  ok(p.left > 0 && p.sessions === 0 && p.stuck === true, 'Cloud stranded: ' + p.left + ' left, ' + p.sessions + ' sessions');
  global.__api.setToday(2026, 8, 24);   // restore the baseline day for later sections
});

// ══════════════════════════════════════════════════════════════════════════
S('3. Handover — when a pipe runs dry');
t('Java empty → Spring takes all Slot B sessions (both week types)', () => {
  R();
  const base = f.getPlan().pace.spring.sessions;
  ok(base > 60 && base < 120, 'baseline Spring owns roughly half the weeks: ' + base);
  g.TRACK_DEFS.java.groups.forEach(grp => markTrackGroup('java', grp.id));
  f.invalidatePlan();
  eq(f.getPlan().pace.java.sessions, 0, 'Java keeps none');
  // Spring takes all 188 Slot B days AND inherits DSA's spare Slot-A capacity
  // (dsa → java(done) → spring under the core-first handover), so it exceeds 188.
  ok(f.getPlan().pace.spring.sessions >= 188, 'Spring takes all of Slot B plus spare: ' + f.getPlan().pace.spring.sessions);
  const m = f.slotMeta(f.findDay('2026-08-24').day, 'b');   // Aug 24 is a Java week
  ok(m.label.indexOf('Spring') === 0 && m.label.indexOf('↺ from Java') > 0, 'label marks handover: ' + m.label);
});
t('AWS empty → System Design takes the whole Slot D refresher', () => {
  R();
  const baseSd = f.getPlan().pace.sd.sessions, baseAws = f.getPlan().pace.aws.sessions;
  g.TRACK_DEFS.cloud.groups.forEach(grp => { if (grp.id.indexOf('cl-saa-') === 0) markTrackGroup('cloud', grp.id); });
  f.invalidatePlan();
  eq(f.getPlan().pace.aws.sessions, 0, 'AWS keeps none');
  eq(f.getPlan().pace.sd.sessions, baseSd + baseAws, 'SD takes AWS\'s Slot D days on top of its own');
  const m = f.slotMeta(f.findDay('2026-08-24').day, 'd');   // Aug 24 even → was AWS
  ok(m.label.indexOf('System Design') === 0 && m.label.indexOf('↺') > 0, 'label: ' + m.label);
});
t('both languages dry → Slot B falls through the core chain, no idle session', () => {
  R();
  ['java','spring'].forEach(tr => g.TRACK_DEFS[tr].groups.forEach(grp => markTrackGroup(tr, grp.id)));
  f.invalidatePlan();
  const mb = f.slotMeta(f.findDay('2026-08-24').day, 'b');
  eq(mb.stream, 'handson', 'Slot B falls to Hands-on (next core with work), got ' + mb.stream);
  // and once hands-on is also done it keeps falling down the chain, never idle
  g.TRACK_DEFS.handson.groups.forEach(grp => markTrackGroup('handson', grp.id));
  f.invalidatePlan();
  const mb2 = f.slotMeta(f.findDay('2026-08-24').day, 'b');
  ok(mb2.stream && mb2.stream !== 'java' && mb2.stream !== 'spring', 'still resolves to a stream with work: ' + mb2.stream);
});
t('everything done → slot reports a free session rather than erroring', () => {
  ['java','spring','sd','sql'].forEach(tr => g.TRACK_DEFS[tr].groups.forEach(grp => markTrackGroup(tr, grp.id)));
  g.TRACK_DEFS.cloud.groups.forEach(grp => markTrackGroup('cloud', grp.id));
  g.GFG_MODULES.forEach(m => m.topics.forEach(tp => markGfgVideos(tp.id, tp.v.length)));
  f.invalidatePlan();
  const m = f.slotMeta(f.findDay('2026-08-24').day, 'a');
  ok(m.content.indexOf('Backlog clear') >= 0, 'expected free-session text, got: ' + m.content.slice(0, 60));
});

// ══════════════════════════════════════════════════════════════════════════
S('4. Completion paths — Today tick vs track page');
t('ticking Slot D completes exactly the lessons it displayed', () => {
  R();
  const before = f.assignmentFor('2026-08-24', 'd').units.map(u => u.id);
  f.toggleSlot('2026-08-24', 'd');
  before.forEach(id => eq(global.__api.state.tracks.cloud[id], 'done', id + ' should be done'));
  eq(global.__api.state.dailyChecks['2026-08-24'].d, true, 'slot checked');
  eq(global.__api.state.dailyLog['2026-08-24'].d.units.length, before.length, 'logged');
});
t('a ticked day keeps showing what was done (does not re-fill)', () => {
  const after = f.assignmentFor('2026-08-24', 'd').units.map(u => u.id);
  eq(after.join(','), global.__api.state.dailyLog['2026-08-24'].d.units.map(u => u.id).join(','), 'shows the log');
});
t('unticking restores the lessons to the queue', () => {
  const n = f.getPlan().pace.aws.left;
  const restored = global.__api.state.dailyLog['2026-08-24'].d.units.length;
  f.toggleSlot('2026-08-24', 'd');
  f.invalidatePlan();
  eq(f.getPlan().pace.aws.left, n + restored, restored + ' lessons returned');
  ok(!global.__api.state.dailyChecks['2026-08-24'].d, 'unchecked');
  ok(!global.__api.state.dailyLog['2026-08-24'].d, 'log cleared');
});
t('ticking Slot A marks its videos done', () => {
  R();
  const units = f.assignmentFor('2026-08-24', 'a').units;
  f.toggleSlot('2026-08-24', 'a');
  const topics = [...new Set(units.map(u => u.topic))];
  topics.forEach(tp => { const s = global.__api.state.gfg.topics[tp];
    ok(s && s.done && Object.keys(s.done).length > 0, tp + ' videos should have moved'); });
});
t('unticking Slot A rolls the video completions back', () => {
  f.toggleSlot('2026-08-24', 'a');
  const tot = Object.values(global.__api.state.gfg.topics).reduce((a, s) => a + Object.keys((s && s.done) || {}).length, 0);
  eq(tot, 0, 'all videos back to undone');
});
t('marking on the track page shifts the next session (the "I already know this" path)', () => {
  R();
  const firstBatch = f.assignmentFor('2026-08-24', 'b').units.map(u => u.id);
  f.assignmentFor('2026-08-24', 'b').units.forEach(u => f.setTrackTopic('java', u.id, 'done', u.group, true));
  f.invalidatePlan();
  const now = f.assignmentFor('2026-08-24', 'b').units;
  ok(now.length > 0, 'day 1 still has work');
  ok(!now.some(u => firstBatch.includes(u.id)), 'day 1 must not re-show the completed batch');
  const firstUndone = f.streamUnits('java').find(u => !f.unitDone(u));
  eq(now[0].id, firstUndone.id, 'day 1 now leads with the next still-undone topic');
  console.log('        day 1 now starts at: ' + now[0].name.slice(0, 46));
});
t('Slot C is the SQL focus block — stream-backed every day, ticking completes SQL', () => {
  R();
  const day = f.findDay('2026-08-24').day;
  eq(f.streamForSlot(day, 'c'), 'sql', 'Slot C is the SQL block every day now');
  const units = f.assignmentFor('2026-08-24', 'c').units;
  ok(units.length > 0 && units.every(u => u.track === 'sql'), 'SQL units fill the block');
  f.toggleSlot('2026-08-24', 'c');
  units.forEach(u => eq(global.__api.state.tracks.sql[u.id], 'done', u.id + ' done'));
});
t('Hands-on stays a tracked stream, fed by handover once SQL clears', () => {
  R();
  const day = f.findDay('2026-08-24').day;
  ok(f.streamForSlot(day, 'c') !== 'handson', 'hands-on is no longer pinned to a fixed slot');
  const units = f.streamUnits('handson');
  ok(units.length >= 40 && units.every(u => u.track === 'handson'), 'handson keeps its exercise backlog: ' + units.length);
  g.TRACK_DEFS.sql.groups.forEach(grp => markTrackGroup('sql', grp.id));   // clear SQL
  f.invalidatePlan();
  eq(f.slotMeta(day, 'c').stream, 'handson', 'SQL done → the block flows to Hands-on');
});

// ══════════════════════════════════════════════════════════════════════════
S('5. Rotation & slot structure');
t('Slot B is weekly (one language per week); A/C daily, D alternates', () => {
  R();
  // Aug 24–30 is week 0 → Java all week; Slot A = DSA, Slot C = SQL every day
  ['2026-08-24','2026-08-25','2026-08-26','2026-08-27'].forEach(d => {
    const day = f.findDay(d).day;
    eq(f.streamForSlot(day, 'b'), 'java', d + ' slot B is Java (week 0)');
    eq(f.streamForSlot(day, 'a'), 'dsa', d + ' slot A');
    eq(f.streamForSlot(day, 'c'), 'sql', d + ' slot C');
  });
  eq(f.streamForSlot(f.findDay('2026-08-31').day, 'b'), 'spring', 'Aug 31 is week 1 → Spring');
  eq(f.streamForSlot(f.findDay('2026-08-24').day, 'd'), 'aws', 'even day → AWS refresher');
  eq(f.streamForSlot(f.findDay('2026-08-25').day, 'd'), 'sd', 'odd day → SD refresher');
});
t('the weekly Java/Spring flip aligns to authored weeks (no mid-week switch)', () => {
  // The plan skips some calendar dates, so parity must follow the authored
  // WEEKS, not daysBetween()/7 — otherwise a week flips language mid-week.
  let prev = null;
  g.WEEKS.forEach(w => {
    if (w.isBuffer) return;
    const vals = [...new Set(w.days.map(d => f.isJavaWeek(d.d)))];
    eq(vals.length, 1, 'week ' + w.wn + ' is one language for the whole week');
    if (prev !== null) ok(vals[0] !== prev, 'week ' + w.wn + ' flips from the previous study week');
    prev = vals[0];
  });
});
t('session counts: DSA & SQL every day, Slot B & D fully split', () => {
  const c = {};
  g.WEEKS.forEach(w => { if (w.isBuffer) return; w.days.forEach(d => ['a','b','c','d'].forEach(sl => {
    const st = f.streamForSlot(d, sl); if (st) c[sl + ':' + st] = (c[sl + ':' + st] || 0) + 1; })); });
  eq(c['a:dsa'], 189, 'DSA every day');
  eq(c['c:sql'], 189, 'SQL focus block every day');
  eq((c['b:java'] || 0) + (c['b:spring'] || 0), 189, 'Slot B fully split across Java/Spring weeks');
  eq((c['d:aws'] || 0) + (c['d:sd'] || 0), 189, 'Slot D fully split across AWS/SD');
  eq(c['d:aws'], 95); eq(c['d:sd'], 94);
});
t('slot hours total 8h/day', () => {
  eq(g.SLOT_H.a + g.SLOT_H.b + g.SLOT_H.c + g.SLOT_H.d, 8);
});
t('day 1 DSA content is packed to ~1h, not thin-spread over all 188 sessions', () => {
  R();
  const day1 = sessionsFor('dsa')[0];
  const h = day1.units.reduce((a, u) => a + u.w, 0);
  ok(h > 0.7 && h <= g.GFG_DAILY_VIDEO_H + 0.3, 'day 1 DSA load should be close to the 1h/day budget, got ' + h.toFixed(2) + 'h');
});
t('day 1 SQL content is packed to ~1h, not thin-spread over every SQL day', () => {
  R();
  const day1 = sessionsFor('sql')[0];
  const h = day1.units.reduce((a, u) => a + u.w, 0);
  ok(h > 0.6 && h <= g.SQL_DAILY_H + 0.3, 'day 1 SQL load should be close to the 1h/day budget, got ' + h.toFixed(2) + 'h');
});
t('a behind stream caps each day at its budget — surplus shows as behind, not crammed', () => {
  R();
  global.__api.setToday(2027, 2, 23);   // ~10 days to plan end, SQL still untouched → more work than days
  const sqlSlots = sessionsFor('sql');
  ok(sqlSlots.length > 0 && sqlSlots.length < 16, 'fewer days left than SQL needs: ' + sqlSlots.length);
  sqlSlots.forEach(s => {
    const h = s.units.reduce((a, u) => a + u.w, 0);
    ok(h <= g.SQL_DAILY_H + 0.3, 'no SQL day is crammed past its ~1.5h budget: ' + s.date + ' = ' + h.toFixed(2) + 'h');
  });
  // the SQL that can't fit in the remaining days is left unscheduled (backlog),
  // not piled onto those days the way the old code did (25 items / ~8h a day)
  const scheduled = sqlSlots.reduce((a, s) => a + s.units.length, 0);
  const todo = f.streamUnits('sql').filter(u => !f.unitDone(u)).length;
  ok(scheduled < todo, 'surplus SQL stays unscheduled: ' + scheduled + ' of ' + todo + ' placed');
  global.__api.setToday(2026, 8, 24);
});
t('each DSA unit is budgeted at 2x its raw video runtime (watch + solve)', () => {
  // The practice multiplier doubles the scheduling weight so every topic gets a
  // separate problem-solving session (~2 days per topic), without touching the
  // GFG tracker's own progress (which reads vid.s directly).
  eq(g.DSA_PRACTICE_MULT, 2, 'practice multiplier is 2');
  let rawH = 0;
  g.GFG_MODULES.forEach(m => m.topics.forEach(t => t.v.forEach(v => { rawH += v.s / 3600; })));
  const weightedH = f.streamUnits('dsa').reduce((a, u) => a + u.w, 0);
  ok(Math.abs(weightedH - rawH * g.DSA_PRACTICE_MULT) < 1e-6,
     'DSA weight ' + weightedH.toFixed(1) + 'h = ' + g.DSA_PRACTICE_MULT + 'x raw ' + rawH.toFixed(1) + 'h');
  // At 2x, DSA now saturates Slot A (consumes the block instead of donating a
  // spare hour to the core chain) — it needs at least as many sessions as the
  // ~1x case used to free up.
  const dsaSessionsNeeded = Math.ceil(weightedH / g.GFG_DAILY_VIDEO_H);
  ok(dsaSessionsNeeded > 150, 'DSA now needs most/all of its Slot A sessions: needs ' + dsaSessionsNeeded);
});
t('SQL frees up spare Slot C sessions once its own budget is covered', () => {
  let sqlSlots = 0;
  g.WEEKS.forEach(w => { if (w.isBuffer) return; w.days.forEach(d => { if (f.streamForSlot(d, 'c') === 'sql') sqlSlots++; }); });
  const sqlHoursFull = f.streamUnits('sql').reduce((a, u) => a + u.w, 0);
  const sqlSessionsNeeded = Math.ceil(sqlHoursFull / g.SQL_DAILY_H);
  ok(sqlSessionsNeeded < sqlSlots, 'SQL should need fewer than all ' + sqlSlots + ' of its Slot C sessions: needs ' + sqlSessionsNeeded);
});
t('every scheduled unit is unique across the whole plan', () => {
  R();
  const seen = {}, dupes = [];
  const bd = f.getPlan().byDate;
  Object.keys(bd).forEach(d => ['a','b','c','d'].forEach(sl => {
    const a = bd[d][sl]; if (!a) return;
    a.units.forEach(u => { const k = u.kind === 'gfg' ? u.topic+':'+u.idx : u.id;
      if (seen[k]) dupes.push(k); seen[k] = 1; });
  }));
  eq(dupes.length, 0, 'duplicates: ' + dupes.slice(0, 3));
});
t('every unscheduled item is accounted for (nothing vanishes)', () => {
  Object.keys(g.STREAMS).forEach(st => {
    const total = f.streamUnits(st).length;
    const p = f.getPlan().pace[st];
    eq(p.total, total, st + ' total');
    eq(p.done + p.left, total, st + ' done+left');
  });
});

// ══════════════════════════════════════════════════════════════════════════
S('6. UI — every tab renders');
R();
['today','weeks','gfg','java','spring','sql','sd','cloud','handson','budget','rules'].forEach(id => {
  t('showTab(' + id + ') renders non-empty HTML', () => {
    f.showTab(id, mkEl('btn'));
    const panel = getEl('panel-' + id);
    ok(panel.innerHTML.length > 200, 'panel-' + id + ' too small: ' + panel.innerHTML.length + ' chars');
    ok(panel.innerHTML.indexOf('undefined') < 0, 'contains "undefined"');
    ok(panel.innerHTML.indexOf('[object Object]') < 0, 'contains [object Object]');
  });
});

S('7. UI — Today tab states');
t('pre-plan preview shows a countdown and no tick boxes', () => {
  R(); global.__api.setToday(2026, 8, 22);
  f.renderToday();
  const h = getEl('panel-today').innerHTML;
  ok(h.indexOf('days until the plan begins') > 0, 'countdown shown');
  ok(h.indexOf('Mark as done') < 0, 'preview must not offer ticking');
  ok(h.indexOf('Topics to be added') < 0, 'no leftover placeholder');
});
t('active day shows four slots, pace card and week strip', () => {
  global.__api.setToday(2026, 8, 24); f.ensureLedger(); f.renderToday();
  const h = getEl('panel-today').innerHTML;
  eq((h.match(/slot-block/g) || []).length, 4, 'four slot blocks');
  eq((h.match(/Mark as done/g) || []).length, 4, 'four tick rows');
  ok(h.indexOf('Pace ·') > 0, 'pace card present');
  ok(h.indexOf('week-strip') > 0, 'week strip present');
  ok(h.indexOf('Day 1 of') > 0 || getEl('day-pill').textContent.indexOf('Day 1') === 0, 'day pill set');
});
t('post-plan shows the completion state', () => {
  global.__api.setToday(2027, 3, 17); f.renderToday();
  ok(getEl('panel-today').innerHTML.indexOf('Plan complete') > 0, 'completion message');
});
t('the plan is contiguous — no in-range date falls through to the rest-day branch', () => {
  // Every calendar date from PLAN_START..PLAN_END must resolve via findDay.
  // An accidental omission (as 2026-12-04 once was) makes Today show "Rest day"
  // and the Weeks tab fall back to Week 1 — this guards against that.
  const pad = n => String(n).padStart(2, '0');
  const fmt = dt => dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
  const [sy, sm, sd] = g.PLAN_START.split('-').map(Number);
  const missing = [];
  for (let dt = new Date(sy, sm - 1, sd); fmt(dt) <= g.PLAN_END; dt.setDate(dt.getDate() + 1)) {
    if (!f.findDay(fmt(dt))) missing.push(fmt(dt));
  }
  eq(missing.join(','), '', 'no gap days between plan start and end');
});
t('a buffer day renders its activity only', () => {
  global.__api.setToday(2027, 3, 3); f.renderToday();
  const h = getEl('panel-today').innerHTML;
  ok(h.indexOf('slot-block') < 0, 'no slots on buffer days');
  global.__api.setToday(2026, 8, 24);
});

S('8. UI — Weeks tab');
t('all 28 weeks render without error', () => {
  R(); f.renderWeeks();
  for (let i = 0; i < g.WEEKS.length; i++) {
    f.showWeek(i);
    const h = getEl('week-detail').innerHTML;
    ok(h.length > 100, 'week ' + g.WEEKS[i].wn + ' too small');
    ok(h.indexOf('undefined') < 0, 'week ' + g.WEEKS[i].wn + ' has undefined');
  }
});
t('a normal week shows 4 slots per day', () => {
  f.showWeek(0);
  const h = getEl('week-detail').innerHTML;
  eq((h.match(/wdr-slot"/g) || []).length, 7 * 4, '7 days x 4 slots');
});
t('the buffer week renders activities, not slots', () => {
  f.showWeek(g.WEEKS.length - 1);
  const h = getEl('week-detail').innerHTML;
  ok(h.indexOf('FINAL DAY OF PLAN') > 0, 'buffer content present');
});
t('ticked slots show a check in the week view', () => {
  R(); f.toggleSlot('2026-08-24', 'a'); f.showWeek(0);
  ok(getEl('week-detail').innerHTML.indexOf('wdr-tick') > 0, 'tick rendered');
});

S('9. UI — GFG tab');
t('renders 3 module cards, collapsed by default', () => {
  R(); f.renderGFG();
  const h = getEl('panel-gfg').innerHTML;
  eq((h.match(/class="module-section"/g) || []).length, 3, '3 modules');
  eq((h.match(/class="topic-row/g) || []).length, 0, 'topics collapsed by default');
  eq((h.match(/class="video-row/g) || []).length, 0, 'videos collapsed by default');
  ok(h.indexOf('Reset ALL progress') > 0, 'reset button is honest about its scope');
});
t('toggleModule expands a module to show its 16 topics', () => {
  f.toggleModule('basics');
  const h = getEl('panel-gfg').innerHTML;
  eq((h.match(/class="topic-row/g) || []).length, 16, 'basics has 16 topics');
  f.toggleModule('basics');
});
t('toggleTopic expands a topic to show every real video title', () => {
  f.toggleModule('basics');
  f.toggleTopic('basics-dsa-intro');
  const h = getEl('panel-gfg').innerHTML;
  eq((h.match(/class="video-row/g) || []).length, 2, 'basics-dsa-intro has 2 videos');
  ok(h.indexOf('Why is DSA Important') > 0, 'real video title shown, not a generic count');
  f.toggleTopic('basics-dsa-intro');
  f.toggleModule('basics');
});
t('toggleVideo marks a single video done and updates the topic %', () => {
  R();
  f.toggleModule('basics'); f.toggleTopic('basics-dsa-intro');
  f.toggleVideo('basics-dsa-intro', 1);
  ok(global.__api.state.gfg.topics['basics-dsa-intro'].done[1] === true, 'video 1 marked done');
  ok(getEl('panel-gfg').innerHTML.indexOf('50%') > 0, 'topic pct reflects 1/2 done');
  f.toggleVideo('basics-dsa-intro', 1);
  f.toggleTopic('basics-dsa-intro'); f.toggleModule('basics');
});
t('marking every video in a topic reshuffles the plan immediately', () => {
  R();
  const before = f.assignmentFor('2026-08-24', 'a').units.length;
  markGfgVideos('basics-dsa-intro', 2);
  const after = f.assignmentFor('2026-08-24', 'a').units;
  ok(!after.some(u => u.topic === 'basics-dsa-intro'), 'completed topic no longer scheduled');
  ok(before > 0 && after.length > 0, 'still scheduled');
});

S('10. UI — Track tabs');
['java','spring','sql','sd','cloud','handson'].forEach(tr => {
  t(tr + ' tab lists every group and topic', () => {
    R(); f.renderTrackTab(tr);
    const h = getEl('panel-' + tr).innerHTML;
    const nTopics = g.TRACK_DEFS[tr].groups.reduce((a, x) => a + x.topics.length, 0);
    eq((h.match(/class="tr-row/g) || []).length, nTopics, tr + ' topic rows');
    eq((h.match(/class="track-section"/g) || []).length, g.TRACK_DEFS[tr].groups.length, tr + ' groups');
  });
});
t('course links: Spring topics link out; Java and the rebuilt SQL track do not', () => {
  R(); f.renderTrackTab('spring'); f.renderTrackTab('sql'); f.renderTrackTab('java');
  ok(getEl('panel-spring').innerHTML.indexOf('durgasoftonline.com') > 0, 'Spring links to durgasoftonline');
  eq(f.courseUrlFor('sql', 'sql-joins'), null, 'rebuilt SQL track is topic-based, no single course link');
  ok(getEl('panel-sql').innerHTML.indexOf('class="topic-link"') < 0, 'SQL rows are plain, not links');
  ok(getEl('panel-java').innerHTML.indexOf('class="topic-link"') < 0, 'Java has no course link (none given)');
});
t('course links: only the AWS SAA groups in Cloud link out, Docker/K8s do not', () => {
  ok(f.courseUrlFor('cloud', 'cl-saa-fund').indexOf('cantrill.io') > 0, 'AWS SAA group links to cantrill.io');
  eq(f.courseUrlFor('cloud', 'cl-docker'), null, 'Docker group has no course link');
});
t('SD is the real InterviewReady System Design course: 151 videos, all 4 modules present, links out', () => {
  R();
  const nVideos = g.TRACK_DEFS.sd.groups.reduce((a, x) => a + x.topics.length, 0);
  eq(nVideos, 151, '151 real videos across Basics/Concepts/HLD/Research Papers');
  ['Basics ·', 'Concepts ·', 'High Level Design ·', 'Research Paper Analysis ·'].forEach(prefix =>
    ok(g.TRACK_DEFS.sd.groups.some(x => x.name.indexOf(prefix) === 0), 'missing module: ' + prefix));
  f.renderTrackTab('sd');
  const h = getEl('panel-sd').innerHTML;
  ok(h.indexOf('interviewready.io') > 0, 'SD links to interviewready.io');
  ok(h.indexOf('Design an Emailing Service like Gmail') > 0, 'real HLD case study title present');
  ok(h.indexOf('Scaling Memcached at Facebook') > 0, 'real research paper title present');
});
t('setTrackTopic toggles done → not-started on second click', () => {
  R();
  const id = g.TRACK_DEFS.java.groups[0].topics[0].id;
  f.setTrackTopic('java', id, 'done', 'java-a');
  eq(global.__api.state.tracks.java[id], 'done');
  f.setTrackTopic('java', id, 'done', 'java-a');
  eq(global.__api.state.tracks.java[id], 'not-started', 'second click clears it');
});
t('in-progress is a distinct state and does not complete the item', () => {
  R();
  const id = g.TRACK_DEFS.java.groups[0].topics[0].id;
  f.setTrackTopic('java', id, 'in-progress', 'java-a');
  eq(global.__api.state.tracks.java[id], 'in-progress');
  ok(f.assignmentFor('2026-08-24', 'b').units.some(u => u.id === id), 'still scheduled');
});
t('force=true (sync path) does not toggle off', () => {
  R();
  const id = g.TRACK_DEFS.java.groups[0].topics[0].id;
  f.setTrackTopic('java', id, 'done', 'java-a', true);
  f.setTrackTopic('java', id, 'done', 'java-a', true);
  eq(global.__api.state.tracks.java[id], 'done', 'stays done');
});

S('11. UI — Budget & Rules');
t('budget totals 1512h over 189 days and sums to 100%', () => {
  R(); f.renderBudget();
  const h = getEl('panel-budget').innerHTML;
  ok(h.indexOf('1,512 hours') > 0, 'total shown');
  ok(h.indexOf('189 study days') > 0, 'day count shown');
  const pcts = [...h.matchAll(/(\d+\.\d)%<\/div>/g)].map(m => parseFloat(m[1]));
  const sum = pcts.reduce((a, b) => a + b, 0);
  ok(Math.abs(sum - 100) < 1.5, 'percentages sum to ~100, got ' + sum.toFixed(1));
});
t('budget lists AWS and both rotation streams', () => {
  const h = getEl('panel-budget').innerHTML;
  ['DSA (GFG)','Java','Spring','AWS (SAA course)','System Design'].forEach(n =>
    ok(h.indexOf(n) > 0, 'missing budget row: ' + n));
});
t('phase table covers all four phases plus buffer', () => {
  const h = getEl('panel-budget').innerHTML;
  ['Phase 1','Phase 2','Phase 3','Phase 4','Buffer'].forEach(n => ok(h.indexOf(n) > 0, 'missing phase: ' + n));
});
t('rules documents 4 slots, handover and no stale weekday rotation', () => {
  f.renderRules();
  const h = getEl('panel-rules').innerHTML;
  ok(h.indexOf('3 BIG BLOCKS') > 0 && h.indexOf('8 hours') > 0, 'structure header');
  ok(h.indexOf('HANDOVER') > 0, 'handover block');
  ok(h.indexOf('WEEKLY JAVA / SPRING') > 0, 'weekly rhythm documented');
  ok(h.indexOf('Mon / Wed / Fri') < 0, 'stale weekday rule removed');
  ok(h.toLowerCase().indexOf('genpact') < 0, 'genpact removed');
});

S('12. Pace card (ledger-driven)');
t('empty without a baseline; on-plan header on baseline day', () => {
  R(); global.__api.setToday(2026, 8, 24);
  eq(f.renderPace(), '', 'no baseline → no card');
  f.ensureLedger();
  const h = f.renderPace();
  ok(h.indexOf('Pace · on plan') > 0, 'green on-plan header on day 1');
  ok(h.indexOf('pace-flag behind') < 0, 'nothing behind on day 1');
  ok(h.indexOf('Progress tab') > 0, 'links to the Progress tab');
});
t('turns red and names the days behind once work is overdue', () => {
  R(); global.__api.setToday(2026, 8, 24); f.ensureLedger();
  global.__api.setToday(2026, 11, 23);
  const h = f.renderPace();
  ok(h.indexOf('pace-flag behind') > 0, 'behind flag present');
  ok(/\d+d behind/.test(h), 'shows how many days behind');
  ok(/overdue/.test(h), 'header counts overdue items');
});
t('a cleared stream reads complete', () => {
  R(); global.__api.setToday(2026, 8, 24); f.ensureLedger();
  g.TRACK_DEFS.sql.groups.forEach(grp => markTrackGroup('sql', grp.id));
  f.invalidatePlan();
  ok(f.renderPace().indexOf('✓ complete') > 0, 'complete flag present');
});

S('13. Persistence');
t('state survives a save/load round trip', () => {
  R();
  f.toggleSlot('2026-08-24', 'd');
  const raw = localStorage.getItem('java-prep-tracker-v2');
  const parsed = JSON.parse(raw);
  eq(parsed.version, '4.0', 'version bumped');
  ok(parsed.dailyLog['2026-08-24'].d.units.length === 4, 'log persisted');
  ok(Object.keys(parsed.tracks.cloud).length === 4, 'track state persisted');
});
t('a legacy v2 state without dailyLog is migrated by loadState, and stale Slot A data is dropped', () => {
  localStorage.setItem('java-prep-tracker-v2', JSON.stringify(
    {version:'2.0', gfg:{topics:{'basics-arrays':{vc:5,pc:3}}}, dailyChecks:{'2026-08-24':{a:true,b:true}}, tracks:{}}));
  const loaded = f.loadState();
  ok(loaded.dailyLog && typeof loaded.dailyLog === 'object', 'dailyLog backfilled');
  ok(loaded.gfg && loaded.gfg.topics, 'gfg present');
  eq(Object.keys(loaded.gfg.topics['basics-arrays'].done || {}).length, 0, 'old vc/pc counters wiped for a fresh video-level start');
  eq(loaded.dailyChecks['2026-08-24'].a, undefined, 'stale Slot A check dropped on migration');
  eq(loaded.dailyChecks['2026-08-24'].b, true, 'other slots untouched');
  ok(loaded.tracks && loaded.tracks.java, 'tracks backfilled');
  eq(loaded.version, '4.0', 'version bumped to 4.0');
});
t('a corrupt state falls back to defaults instead of throwing', () => {
  localStorage.setItem('java-prep-tracker-v2', '{not valid json');
  const loaded = f.loadState();
  ok(loaded.gfg && loaded.dailyChecks && loaded.tracks, 'defaults returned');
  eq(Object.keys(loaded.dailyChecks).length, 0, 'clean slate');
});

t('resetAll clears every part of the state, not just GFG', () => {
  R();
  f.toggleSlot('2026-08-24', 'a');
  f.toggleSlot('2026-08-24', 'd');
  f.setTrackTopic('java', g.TRACK_DEFS.java.groups[0].topics[0].id, 'done', 'java-a', true);
  ok(Object.keys(global.__api.state.dailyChecks).length > 0, 'state is dirty');
  f.resetAll();
  const st = global.__api.state;
  eq(Object.keys(st.dailyChecks).length, 0, 'daily checks cleared');
  eq(Object.keys(st.dailyLog).length, 0, 'daily log cleared');
  eq(Object.keys(st.tracks.java).length, 0, 'java track cleared');
  eq(Object.keys(st.tracks.cloud).length, 0, 'cloud track cleared');
  const gfgTotal = Object.values(st.gfg.topics).reduce((a, x) => a + Object.keys((x && x.done) || {}).length, 0);
  eq(gfgTotal, 0, 'gfg video completions cleared');
});
t('resetAll writes the cleared state back to storage (so a sync cannot resurrect it)', () => {
  const raw = JSON.parse(localStorage.getItem('java-prep-tracker-v2'));
  eq(Object.keys(raw.dailyChecks).length, 0, 'persisted state is clean');
  ok(raw.lastUpdated, 'saveState ran, so Firestore sync was triggered');
});

// ══════════════════════════════════════════════════════════════════════════
S('14. Order integrity — the queue is never reordered or skipped');
t('scheduled units follow curriculum order exactly, for every stream', () => {
  R();
  Object.keys(g.STREAMS).forEach(st => {
    const order = {}; f.streamUnits(st).forEach((u, i) => {
      order[u.kind === 'gfg' ? u.topic+':'+u.idx : u.id] = i; });
    let prev = -1;
    sessionsFor(st).forEach(s => s.units.forEach(u => {
      const k = u.kind === 'gfg' ? u.topic+':'+u.idx : u.id;
      ok(order[k] > prev, st + ' out of order at ' + k + ' (' + order[k] + ' after ' + prev + ')');
      prev = order[k];
    }));
  });
});
t('after partial completion, the schedule is exactly the not-done items in order', () => {
  R();
  g.TRACK_DEFS.java.groups[0].topics.forEach((tp, i) => {
    if (i % 3 === 0) f.setTrackTopic('java', tp.id, 'done', 'java-a', true); });
  f.invalidatePlan();
  const expected = f.streamUnits('java').filter(u => !f.unitDone(u)).map(u => u.id);
  const actual = [];
  sessionsFor('java').forEach(s => s.units.forEach(u => actual.push(u.id)));
  eq(actual.join('|'), expected.join('|'), 'scheduled set must equal remaining set, in order');
  console.log('        ' + actual.length + ' remaining Java topics scheduled, none skipped or repeated');
});
t('handover preserves the partner stream order too', () => {
  R();
  g.TRACK_DEFS.java.groups.forEach(grp => markTrackGroup('java', grp.id));
  f.invalidatePlan();
  const expected = f.streamUnits('spring').filter(u => !f.unitDone(u)).map(u => u.id);
  const actual = [];
  sessionsFor('spring').forEach(s => s.units.forEach(u => actual.push(u.id)));
  eq(actual.join('|'), expected.join('|'), 'Spring order intact across 188 handed-over sessions');
});
t('pulling up never drops the tail of a stream', () => {
  R();
  const lastBefore = f.streamUnits('aws').slice(-1)[0].id;
  g.TRACK_DEFS.cloud.groups.slice(2, 8).forEach(grp => markTrackGroup('cloud', grp.id));
  f.invalidatePlan();
  const all = []; sessionsFor('aws').forEach(s => s.units.forEach(u => all.push(u.id)));
  eq(all[all.length - 1], lastBefore, 'final lesson still scheduled');
});


// ══════════════════════════════════════════════════════════════════════════
S('9. Plan ledger — planned vs actual, days late, speed & ETA');
const grpOf = (track, id) => g.TRACK_DEFS[track].groups.find(x => x.topics.some(tp => tp.id === id)).id;
const doneTopic = (track, id) => f.setTrackTopic(track, id, 'done', grpOf(track, id), true);
const resetLedger = () => { R(); global.__api.setToday(2026, 8, 24); f.ensureLedger(); };

t('baseline: finished work is on time, open work gets a planned date', () => {
  R(); global.__api.setToday(2026, 8, 24);
  markTrackGroup('java', 'java-a');
  f.ensureLedger();
  const L = global.__api.state.baseline;
  eq(L.created, '2026-08-24', 'baseline date');
  const done0 = f.streamUnits('java')[0], open0 = f.streamUnits('java').find(u => !f.unitDone(u));
  eq(global.__api.state.doneOn[f.unitKey(done0)], 'pre', 'pre-baseline completion');
  ok(f.ledgerOf(done0).pre && f.ledgerOf(done0).late === 0, 'pre-baseline item is on time');
  ok(L.planned[f.unitKey(open0)] >= '2026-08-24', 'open item has a planned date');
  ok(!(f.unitKey(done0) in L.planned), 'done item has no planned date');
});
t('items that fit are planned; over-capacity surplus falls back to plan end', () => {
  resetLedger();
  const L = global.__api.state.baseline;
  // Streams whose content fits their sessions get every item a frozen date —
  // nothing is crammed past a session's hour budget any more. (DSA is excluded:
  // at the 2x practice multiplier it now saturates Slot A, so like Cloud a small
  // surplus is left unscheduled rather than crammed — asserted below.)
  ['java','spring','sql','sd','aws','handson'].forEach(st => {
    const miss = f.streamUnits(st).filter(u => !(f.unitKey(u) in L.planned)).length;
    eq(miss, 0, st + ' is fully planned');
  });
  // Cloud is authored with more material (~24h) than its rotation can hold
  // (~12h), so its surplus is intentionally left unscheduled instead of piled
  // onto a day — it reads as backlog/behind.
  const cloudMiss = f.streamUnits('clocal').filter(u => !(f.unitKey(u) in L.planned));
  ok(cloudMiss.length > 0, 'cloud is over-subscribed, surplus left unscheduled');
  // An unscheduled item still ledgers sanely: due by plan end, not late yet.
  const e = f.ledgerOf(cloudMiss[0]);
  eq(e.planned, g.PLAN_END, 'unscheduled item is due by the plan end date');
  eq(e.late, 0, 'and is not counted late at baseline');
});
t('a miss shows as late starting tomorrow, growing by a day each day', () => {
  resetLedger();
  const u = f.streamUnits('java')[0], k = f.unitKey(u);
  eq(global.__api.state.baseline.planned[k], '2026-08-24', 'planned for day 1');
  eq(f.ledgerOf(u).late, 0, 'not late on the day itself');
  global.__api.setToday(2026, 8, 25); eq(f.ledgerOf(u).late, 1, 'next day');
  global.__api.setToday(2026, 8, 28); eq(f.ledgerOf(u).late, 4, 'four days on');
});
t('completing late records planned vs actual dates', () => {
  resetLedger();
  const u = f.streamUnits('java')[0];
  global.__api.setToday(2026, 8, 27);
  doneTopic('java', u.id);
  const e = f.ledgerOf(u);
  ok(e.done && !e.pre, 'recorded as a real completion');
  eq(e.doneOn, '2026-08-27'); eq(e.planned, '2026-08-24'); eq(e.late, 3, 'days late');
  eq(global.__api.state.doneOn[f.unitKey(u)], '2026-08-27');
});
t('finishing early is a negative lateness', () => {
  resetLedger();
  const later = f.streamUnits('java')[40];
  const planned = global.__api.state.baseline.planned[f.unitKey(later)];
  ok(planned > '2026-08-24', 'item 40 is planned for later, got ' + planned);
  doneTopic('java', later.id);
  ok(f.ledgerOf(later).late < 0, 'early completion should be negative, got ' + f.ledgerOf(later).late);
});
t('unticking removes the completion date and the item can be late again', () => {
  resetLedger();
  const u = f.streamUnits('java')[0];
  doneTopic('java', u.id);
  ok(global.__api.state.doneOn[f.unitKey(u)], 'recorded');
  f.setTrackTopic('java', u.id, 'not-started', grpOf('java', u.id), true);
  ok(!global.__api.state.doneOn[f.unitKey(u)], 'cleared');
  global.__api.setToday(2026, 8, 26);
  eq(f.ledgerOf(u).late, 2, 'late again');
});
t('GFG video ticks and slot ticks are recorded too', () => {
  resetLedger();
  f.toggleVideo('basics-dsa-intro', 1);
  const v = f.ledgerOf({kind:'gfg', topic:'basics-dsa-intro', idx:1});
  ok(v.done && v.doneOn === '2026-08-24', 'video done today');
  const day = f.findDay('2026-08-24').day;
  const a = f.assignmentFor('2026-08-24', 'b');
  f.toggleSlot('2026-08-24', 'b');
  a.units.forEach(u => eq(global.__api.state.doneOn[f.unitKey(u)], '2026-08-24', u.name));
  f.toggleSlot('2026-08-24', 'b');
  a.units.forEach(u => ok(!global.__api.state.doneOn[f.unitKey(u)], 'untick clears ' + u.name));
});
t('speed: hours done per day over the window, with a projected finish', () => {
  resetLedger();
  const us = f.streamUnits('java').slice(0, 6);
  us.forEach(u => doneTopic('java', u.id));
  const h = us.reduce((a, u) => a + u.w, 0);
  const r = f.streamLedger('java');
  ok(Math.abs(r.windowW - h) < 1e-9, 'window hours');
  eq(r.days, 1, 'one day of history');
  ok(Math.abs(r.rate - h) < 1e-9, 'rate = hours / 1 day');
  ok(r.projected && r.projected > '2026-08-24', 'has an ETA: ' + r.projected);
  ok(r.plannedFinish && r.plannedRate > 0, 'has a planned finish and rate');
  ok(typeof r.slip === 'number', 'slip computed');
});
t('ETA always resolves (plan pace) and speeds up as backlog burns down', () => {
  resetLedger();
  const base = f.streamLedger('java');
  ok(base.projected, 'no progress still yields a date (plan pace)');
  ok(!base.liveSpeed, 'flagged as plan-based, not live speed');
  ok(Math.abs(f.daysBetween(base.projected, base.plannedFinish)) <= 3, 'plan-based ETA ≈ planned finish');
  f.streamUnits('java').slice(0, 5).forEach(u => doneTopic('java', u.id));
  const slow = f.streamLedger('java');
  ok(!slow.liveSpeed, 'one day of work is not yet enough to trust real speed');
  f.streamUnits('java').slice(5, 40).forEach(u => doneTopic('java', u.id));
  const fast = f.streamLedger('java').projected;
  ok(fast < slow.projected, 'clearing backlog still pulls the ETA earlier: ' + slow.projected + ' → ' + fast);
  console.log('        Java ETA ' + slow.projected + ' → ' + fast + ' (plan ' + f.streamLedger('java').plannedFinish + ')');
});
t('real speed engages once several active days accumulate', () => {
  resetLedger();                                  // Aug 24
  f.streamUnits('java').slice(0, 3).forEach(u => doneTopic('java', u.id));
  global.__api.setToday(2026, 8, 25); f.streamUnits('java').slice(3, 6).forEach(u => doneTopic('java', u.id));
  global.__api.setToday(2026, 8, 26); f.streamUnits('java').slice(6, 9).forEach(u => doneTopic('java', u.id));
  global.__api.setToday(2026, 8, 27); f.streamUnits('java').slice(9, 12).forEach(u => doneTopic('java', u.id));
  const r = f.streamLedger('java');
  ok(r.activeDays >= 4, 'a multi-day sample is observed: ' + r.activeDays);
  ok(r.liveSpeed, 'real speed now drives the ETA, not the plan pace');
  global.__api.setToday(2026, 8, 24);
});
t('an idle stream\'s ETA marches forward a day at a time', () => {
  resetLedger();
  const d0 = f.streamLedger('java').projected;
  global.__api.setToday(2026, 8, 25);
  const d1 = f.streamLedger('java').projected;
  global.__api.setToday(2026, 8, 28);
  const d3 = f.streamLedger('java').projected;
  ok(d1 > d0 && d3 > d1, 'idle ETA slides later: ' + d0 + ' → ' + d1 + ' → ' + d3);
});
t('speed uses a rolling window, so old bursts age out', () => {
  resetLedger();
  f.streamUnits('java').slice(0, 10).forEach(u => doneTopic('java', u.id));
  global.__api.setToday(2026, 9, 30);   // well past the 14-day window
  const r = f.streamLedger('java');
  eq(r.windowW, 0, 'completions older than the window do not count');
  ok(r.doneW > 0, 'but they still count as done since baseline');
});
t('overdue items are listed per stream, worst first', () => {
  resetLedger();
  global.__api.setToday(2026, 8, 30);
  const li = f.lateItems('java', '2026-08-30');
  ok(li.length > 0, 'something is overdue');
  for (let i = 1; i < li.length; i++) ok(li[i-1].late >= li[i].late, 'sorted by lateness');
  eq(f.streamLedger('java').late, li.length, 'count matches (java items stand alone)');
  ok(f.lateItems('dsa', '2026-08-30')[0].n >= 1, 'DSA rolls videos up per topic');
});
t('recently completed shows planned vs actual', () => {
  resetLedger();
  const u = f.streamUnits('spring')[0];
  global.__api.setToday(2026, 8, 26);
  doneTopic('spring', u.id);
  const rd = f.recentDone(5);
  eq(rd.length, 1); eq(rd[0].name, u.name); eq(rd[0].doneOn, '2026-08-26');
});
t('re-baselining forgives the past and restarts the counters', () => {
  resetLedger();
  global.__api.setToday(2026, 8, 30);
  ok(f.streamLedger('java').late > 0, 'late before');
  f.resetBaseline();
  eq(f.streamLedger('java').late, 0, 'nothing late right after re-baseline');
  eq(global.__api.state.baseline.created, '2026-08-30');
  global.__api.setToday(2026, 8, 31);
  ok(f.streamLedger('java').late > 0, 'and it starts counting again from tomorrow');
});
t('Today surfaces carried-over work: a skipped day shows an overdue banner, not fresh content', () => {
  resetLedger();                                  // baseline at Aug 24, nothing done
  global.__api.setToday(2026, 8, 24);
  f.renderToday();
  ok(getEl('panel-today').innerHTML.indexOf('Carried over') < 0, 'day 1 has nothing carried over');
  global.__api.setToday(2026, 8, 28);             // 4 days on, still nothing done
  f.invalidatePlan(); f.renderToday();
  const h = getEl('panel-today').innerHTML;
  ok(h.indexOf('Carried over') >= 0, 'overdue work is flagged as carried over on Today');
  ok(/Carried over · \d+ days behind/.test(h), 'and names how many days behind');
});
t('Today flags unscheduled backlog when a stream has more left than days hold', () => {
  resetLedger();
  global.__api.setToday(2027, 2, 23);             // SQL untouched, ~10 days left → more than fits
  f.invalidatePlan(); f.renderToday();
  const h = getEl('panel-today').innerHTML;
  ok(/more .*? items? behind/.test(h), 'backlog surplus is named on Today');
  ok(h.indexOf('to catch up') >= 0, 'and points to the track tab to catch up');
  global.__api.setToday(2026, 8, 24);
});
t('revision prompt survives a re-baseline (frontier fallback)', () => {
  resetLedger();                                   // Java week at Aug 24 (anchor = Aug 24)
  f.streamUnits('spring').slice(0, 4).forEach(u => doneTopic('spring', u.id));
  f.createBaseline();                              // re-baseline: completion dates collapse to 'pre'
  f.invalidatePlan(); f.renderToday();
  const h = getEl('panel-today').innerHTML;
  ok(/Revise last week's Spring/.test(h), 'Java week still shows Spring revision after a re-baseline');
  global.__api.setToday(2026, 8, 24);
});
t('the weekly rotation starts from Java at the (re)baseline week', () => {
  R();
  global.__api.setToday(2026, 8, 31);             // week 1 (would be Spring from plan start)
  f.ensureLedger();                               // baseline here → this week becomes the Java anchor
  ok(f.isJavaWeek('2026-08-31'), 'the baseline week is a Java week');
  ok(!f.isJavaWeek('2026-09-07'), 'the next week flips to Spring');
  global.__api.setToday(2026, 8, 24);
});
t('state shape is safe for old saves (no baseline) and for resetAll', () => {
  R();
  eq(global.__api.state.baseline, null, 'fresh state has no baseline');
  eq(f.ledgerOf(f.streamUnits('java')[0]), null, 'ledgerOf is inert without one');
  eq(f.ledgerChip({kind:'track', track:'java', id:f.streamUnits('java')[0].id}), '', 'no chip');
  global.__api.setToday(2026, 8, 24); f.ensureLedger();
  f.resetAll();
  ok(global.__api.state.baseline, 'resetAll re-establishes a baseline');
  eq(Object.keys(global.__api.state.baseline.planned).length > 0, true, 'with a full plan');
});
t('Progress tab, Today banner, track rows and GFG chips all render', () => {
  resetLedger();
  global.__api.setToday(2026, 8, 27);
  f.renderProgress();
  const html = getEl('panel-progress').innerHTML;
  ok(html.indexOf('Speed') >= 0 && html.indexOf('Expected finish') >= 0, 'speed/ETA section');
  ok(html.indexOf('d late') >= 0, 'overdue section');
  ok(f.renderLateBanner().indexOf('Behind plan') >= 0, 'banner flags lateness');
  f.renderTrackTab('java');
  ok(getEl('panel-java').innerHTML.indexOf('d late') >= 0, 'track rows show days late');
  const topic = g.GFG_MODULES[0].topics[0];
  ok(f.gfgTopicChip(topic).indexOf('late') >= 0, 'GFG topic shows days late');
  global.__api.setToday(2026, 8, 24);
  ok(f.renderLateBanner().indexOf('On plan') >= 0, 'on plan on baseline day');
});
global.__api.setToday(2026, 8, 24);

// ══════════════════════════════════════════════════════════════════════════
S('14. Program finish — one live date for everything');
t('program finish = the latest stream ETA, always a real date', () => {
  resetLedger();
  const pf = f.programFinish();
  ok(pf.anyOpen, 'work remains at the start');
  ok(pf.date, 'a concrete finish date');
  const latest = Object.keys(g.STREAMS)
    .map(st => f.streamLedger(st).projected).filter(Boolean).sort().slice(-1)[0];
  eq(pf.date, latest, 'equals the latest per-stream ETA');
  ok(pf.days > 0, 'days-from-today counter set');
});
t('the whole-program date slides forward while nothing gets done', () => {
  resetLedger();
  const a = f.programFinish('2026-08-24').date;
  const b = f.programFinish('2026-09-10').date;
  ok(b > a, 'idle program ETA moves later: ' + a + ' → ' + b);
});
t('a faster recent pace pulls both the track and program dates earlier', () => {
  resetLedger();
  // light pace: a few java topics on day 1
  f.streamUnits('java').slice(0, 4).forEach(u => doneTopic('java', u.id));
  const slowJava = f.streamLedger('java').projected;
  const slowProg = f.programFinish().date;
  // heavy pace: clear a big chunk more, same day
  f.streamUnits('java').slice(4, 60).forEach(u => doneTopic('java', u.id));
  const fastJava = f.streamLedger('java').projected;
  const fastProg = f.programFinish().date;
  ok(fastJava < slowJava, 'Java ETA pulled earlier: ' + slowJava + ' → ' + fastJava);
  ok(fastProg <= slowProg, 'program ETA not pushed later by faster work: ' + slowProg + ' → ' + fastProg);
});
t('a stream\'s first day of work cannot explode its ETA (cold-start speed)', () => {
  // Reproduces the real bug: a stream (here handson) whose only completion is a
  // single small exercise done "today", weeks after the baseline, used to divide
  // that day's work across the full 14-day window → a near-zero speed → an ETA
  // flung years out (the reported "Nov 2029 · 1131d"). Speed must be measured
  // from the first active day, so doing work can never push the ETA later.
  resetLedger();
  global.__api.setToday(2026, 10, 1);        // ~5 weeks in; the speed window is full
  const idle = f.streamLedger('handson').projected;   // nothing done → planned pace
  doneTopic('handson', f.streamUnits('handson')[0].id);  // one exercise, today
  f.invalidatePlan();
  const after = f.streamLedger('handson').projected;
  ok(after, 'still projects a date');
  ok(after <= idle, 'first-day work never pushes the ETA later: ' + idle + ' → ' + after);
  ok(after < '2028-01-01', 'ETA stays on a sane horizon, not years out: ' + after);
});
t('one completion cannot swing a stream to "behind" or wildly "ahead"', () => {
  // The other face of thin-data speed: ticking a single item used to snap the
  // ETA to that one day's cadence — a hair slow read as "4 days behind", a burst
  // read as "67 days ahead". Real speed is blended in by confidence, so one day
  // barely moves the projection off the planned pace.
  resetLedger();
  global.__api.setToday(2026, 10, 1);
  const before = f.streamLedger('sd').slip;
  doneTopic('sd', f.streamUnits('sd')[0].id);     // one item, today
  f.invalidatePlan();
  const after = f.streamLedger('sd').slip;
  ok(Math.abs(after - before) <= 5,
     'a single completion barely moves the slip: ' + before + ' → ' + after);
});
t('finishing a whole track drops it out of the program finish', () => {
  resetLedger();
  const withSql = f.programFinish();
  g.TRACK_DEFS.sql.groups.forEach(grp => markTrackGroup('sql', grp.id));
  f.invalidatePlan();
  const sqlRow = f.programFinish().perStream.find(p => p.st === 'sql');
  eq(sqlRow.open, 0, 'SQL now complete');
  eq(sqlRow.projected, null, 'and contributes no ETA');
});
t('the flash banner always renders a date, and completion when all done', () => {
  resetLedger();
  f.renderFinishFlash();
  const h = getEl('finish-flash').innerHTML;
  ok(h.indexOf('ALL TRACKS DONE BY') >= 0, 'labelled banner');
  ok(/\d{4}/.test(h), 'carries a year');
  ok(h.indexOf('target') >= 0, 'compared against the target date');
  // clear everything → completion state
  Object.keys(g.STREAMS).forEach(() => {});
  ['java','spring','sql','sd','cloud','handson'].forEach(tr =>
    g.TRACK_DEFS[tr].groups.forEach(grp => markTrackGroup(tr, grp.id)));
  g.GFG_MODULES.forEach(m => m.topics.forEach(t => markGfgVideos(t.id, t.v.length)));
  f.invalidatePlan();
  f.renderFinishFlash();
  ok(getEl('finish-flash').innerHTML.indexOf('complete') >= 0, 'shows complete when nothing is open');
});
global.__api.setToday(2026, 8, 24);

// ───────────────────────────────────────────────────────────────────────────
S('15. Study timer — per-account, click-driven, midnight finalize, light storage');

t('the timer is NOT stored in the synced STATE doc', () => {
  R(); global.__api.setToday(2026, 8, 24);
  ok(!('studyTimer' in global.__api.state), 'STATE carries no studyTimer field (stays a tiny live doc)');
});

t('a fresh timer is empty and dated to today', () => {
  global.__api.resetTimer(); global.__api.setTimer({date:'2026-08-24'});
  const t = global.__api.timer;
  eq(t.date, '2026-08-24', 'dated to today');
  eq(t.accumulatedSec, 0, 'starts at zero');
  eq(t.running, false, 'not running');
  eq(Object.keys(global.__api.timerHistory).length, 0, 'no history');
});

t('Start then Stop flips running, never auto-starts/stops', () => {
  global.__api.resetTimer(); global.__api.setTimer({date:'2026-08-24'});
  global.__api.setToday(2026, 8, 24); global.__api.setUser({uid:'u1'});
  f.startStudyTimer();
  ok(global.__api.timer.running === true, 'running after a click');
  ok(typeof global.__api.timer.startedAt === 'number', 'has a start stamp');
  f.stopStudyTimer();
  ok(global.__api.timer.running === false, 'stopped after a click');
  eq(global.__api.timer.startedAt, null, 'start stamp cleared');
  global.__api.setUser(null);
});

t('a click is required — no user, no start', () => {
  global.__api.resetTimer(); global.__api.setTimer({date:'2026-08-24'});
  global.__api.setToday(2026, 8, 24); global.__api.setUser(null);
  f.startStudyTimer();
  eq(global.__api.timer.running, false, 'start is a no-op without a signed-in user');
});

t('midnight finalizes the day into history and resets the counter', () => {
  global.__api.resetTimer();
  global.__api.setTimer({date:'2026-08-24', accumulatedSec:3600, sessions:[{start:1,end:2,sec:3600}]});
  global.__api.setToday(2026, 8, 25);
  const changed = f.reconcileStudyTimer();
  ok(changed, 'reconcile reports a rollover');
  eq(global.__api.timerHistory['2026-08-24'].total, 3600, 'yesterday banked to history');
  eq(global.__api.timerHistory['2026-08-24'].sessions.length, 1, 'with its sessions');
  eq(global.__api.timer.date, '2026-08-25', 'rolled to the new day');
  eq(global.__api.timer.accumulatedSec, 0, 'counter reset to zero');
  eq(global.__api.timer.sessions.length, 0, 'sessions cleared');
});

t('a timer running at midnight banks up to midnight, then stops (fresh click next day)', () => {
  global.__api.resetTimer();
  // started one hour before the midnight that ends Aug 24; reconcile closes the
  // interval at that midnight (simulated now = midnight of the new day)
  global.__api.setTimer({date:'2026-08-24', running:true, startedAt: f.dayEndMs('2026-08-24') - 3600*1000, accumulatedSec:0});
  global.__api.setToday(2026, 8, 25);
  f.reconcileStudyTimer();
  eq(global.__api.timerHistory['2026-08-24'].total, 3600, 'the pre-midnight hour is banked to Aug 24');
  eq(global.__api.timer.running, false, 'the timer is stopped for the new day');
  eq(global.__api.timer.accumulatedSec, 0, 'the new day starts empty');
});

t('an empty day just rolls forward — no phantom history entry', () => {
  global.__api.resetTimer(); global.__api.setTimer({date:'2026-08-24'});
  global.__api.setToday(2026, 8, 25);
  f.reconcileStudyTimer();
  ok(!global.__api.timerHistory['2026-08-24'], 'a day with no study logs nothing');
  eq(global.__api.timer.date, '2026-08-25', 'still advances the date');
});

t('history is pruned to the retention window, so storage stays bounded', () => {
  global.__api.resetTimer(); global.__api.setTimer({date:'2026-08-24', accumulatedSec:600});
  const hist = {};
  hist['2024-01-01'] = {total: 100, sessions: []};   // far older than 90 days
  hist['2026-08-23'] = {total: 200, sessions: []};   // recent
  global.__api.setHistory(hist);
  global.__api.setToday(2026, 8, 25);
  f.reconcileStudyTimer();   // prunes on rollover
  ok(!global.__api.timerHistory['2024-01-01'], 'a day past the 90-day window is dropped');
  ok(global.__api.timerHistory['2026-08-23'], 'recent history is kept');
});

t('yesterday is the benchmark and the timer tab renders it from history', () => {
  global.__api.resetTimer(); global.__api.setTimer({date:'2026-08-25'});
  global.__api.setToday(2026, 8, 25); global.__api.setUser({uid:'u1'});
  global.__api.setHistory({'2026-08-24': {total: 7200, sessions: [{start:1,end:2,sec:7200}]}});
  eq(f.timerYesterdayTotal(), 7200, 'benchmark reads yesterday from history');
  f.renderTimer();
  const h = getEl('panel-timer').innerHTML;
  ok(h.indexOf('Yesterday') >= 0, 'labels the yesterday benchmark');
  ok(h.indexOf('2h') >= 0, 'shows the 2h benchmark total');
  ok(h.indexOf('Daily history') >= 0, 'has a daily history section');
  global.__api.setUser(null); global.__api.resetTimer(); global.__api.setToday(2026, 8, 24);
});

t('a bare timezone date-string mismatch does NOT reset a running timer', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 24); global.__api.setUser({uid:'u1'});
  // Stored day is "ahead" of this device's clock (as if set in a later tz):
  // dayEndMs('2026-08-25') is well after the pinned now, so the day isn't over.
  global.__api.setTimer({date:'2026-08-25', accumulatedSec: 4*3600, running:true, startedAt: f.dayEndMs('2026-08-24')});
  const rolled = f.reconcileStudyTimer();
  ok(!rolled, 'no rollover — the stored day has not actually ended on the clock');
  eq(global.__api.timer.accumulatedSec, 4*3600, 'running time is preserved');
  ok(global.__api.timer.running, 'timer stays running');
  global.__api.setUser(null); global.__api.resetTimer();
});

t('sync status flag drives the badge text', () => {
  f.setTimerSync(true);
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 24); global.__api.setUser({uid:'u1'});
  f.renderTimer();
  ok(getEl('panel-timer').innerHTML.indexOf('not synced') >= 0, 'shows the not-synced warning when a write failed');
  f.setTimerSync(false);
  f.renderTimer();
  ok(getEl('panel-timer').innerHTML.indexOf('build ') >= 0, 'shows the build tag');
  global.__api.setUser(null); global.__api.resetTimer();
});

t('a remote update cannot wipe a running timer (stale-client guard)', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 24); global.__api.setUser({uid:'u1'});
  // locally: today, 2h banked and still running
  global.__api.setTimer({date:'2026-08-24', accumulatedSec: 7200, running:false});
  const before = global.__api.timer.accumulatedSec;
  // a stale/old client pushes a zeroed state for the SAME day
  f.applyRemoteTimer({date:'2026-08-24', accumulatedSec: 0, running:false, startedAt:null, sessions:[]});
  eq(global.__api.timer.accumulatedSec, before, 'the zeroing remote update is rejected — local time is kept');
});

t('a genuine remote Stop (more/equal time) is still applied', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 24); global.__api.setUser({uid:'u1'});
  global.__api.setTimer({date:'2026-08-24', accumulatedSec: 3600, running:true, startedAt: f.dayEndMs('2026-08-23')});
  // another device stopped at 2h — more banked time, no longer running
  f.applyRemoteTimer({date:'2026-08-24', accumulatedSec: 7200, running:false, startedAt:null, sessions:[{start:1,end:2,sec:7200}]});
  eq(global.__api.timer.accumulatedSec, 7200, 'the larger stopped state is adopted');
  ok(!global.__api.timer.running, 'and we stop too');
  global.__api.setUser(null); global.__api.resetTimer();
});

t('boundedLiveSec caps a stale/corrupt startedAt and never goes negative', () => {
  const now = Date.now();
  // an ancient startedAt (100h ago) can represent at most that day's own elapsed (<=24h)
  const capped = f.boundedLiveSec(now - 100*3600*1000, '2026-08-23');
  ok(capped <= 24*3600 + 1, 'ancient startedAt capped to <=24h: ' + capped);
  ok(capped > 23*3600, 'and credits the full day it legitimately had: ' + capped);
  // a future startedAt yields 0, not a negative clock
  eq(f.boundedLiveSec(now + 3600*1000, '2026-08-24'), 0, 'future startedAt = 0');
});

t('mergeSessions unions runs and dedups by start (keeps the longer)', () => {
  const a = [{start:1000, end:2000, sec:1000}, {start:5000, end:6000, sec:1000}];
  const b = [{start:5000, end:6500, sec:1500}, {start:9000, end:9500, sec:500}];  // same run at 5000, longer
  const m = f.mergeSessions(a, b);
  eq(m.length, 3, 'three distinct runs by start (5000 collapsed)');
  eq(m[0].start, 1000, 'sorted by start');
  eq(m[1].sec, 1500, 'the longer version of the shared run (5000) wins');
  eq(f.sessionsTotal(m), 1000 + 1500 + 500, 'total is the sum of the unioned runs');
});

t('mergeDayEntry never shrinks: union sessions, keep the larger total', () => {
  const correct = {total: 18360, sessions: [{start:1000, sec:11700}, {start:2000, sec:6660}]}; // 5:06
  const stale   = {total: 11700, sessions: [{start:1000, sec:11700}]};                          // 3:15 subset
  const m1 = f.mergeDayEntry(correct, stale);
  eq(m1.total, 18360, 'merging a stale subset in cannot drop the total');
  const m2 = f.mergeDayEntry(stale, correct);   // order must not matter
  eq(m2.total, 18360, 'and the reverse order is identical');
  const legacy = f.mergeDayEntry({total: 7200, sessions: []}, {total: 0, sessions: []});
  eq(legacy.total, 7200, 'a legacy day with a total but no sessions keeps its total');
});

t('a remote update for the SAME day cannot shrink the banked total', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 24); global.__api.setUser({uid:'u1'});
  global.__api.setTimer({date:'2026-08-24', accumulatedSec: 7200, running:false});
  f.applyRemoteTimer({date:'2026-08-24', accumulatedSec: 0, running:false, startedAt:null, sessions:[]});
  eq(global.__api.timer.accumulatedSec, 7200, 'a zeroing same-day remote is absorbed, not adopted — local time kept');
  global.__api.setUser(null); global.__api.resetTimer();
});

t('cross-device Stop: a remote stop with a session is adopted and we stop too', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 24); global.__api.setUser({uid:'u1'});
  global.__api.setTimer({date:'2026-08-24', accumulatedSec: 3600, running:true, startedAt: f.dayEndMs('2026-08-23')});
  f.applyRemoteTimer({date:'2026-08-24', accumulatedSec: 7200, running:false, startedAt:null, sessions:[{start:1,end:2,sec:7200}]});
  eq(global.__api.timer.accumulatedSec, 7200, 'the stopped run from the other device is unioned in');
  ok(!global.__api.timer.running, 'and this device shows stopped');
  global.__api.setUser(null); global.__api.resetTimer();
});

t('cross-device Start: a remote open run makes this device tick from the same startedAt', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 24); global.__api.setUser({uid:'u1'});
  global.__api.setTimer({date:'2026-08-24', accumulatedSec: 0, running:false});
  const started = f.dayEndMs('2026-08-23') + 1000;   // just after midnight, same day
  f.applyRemoteTimer({date:'2026-08-24', accumulatedSec: 0, running:true, startedAt: started, sessions:[]});
  ok(global.__api.timer.running, 'adopts the running state from the other device');
  eq(global.__api.timer.startedAt, started, 'from the identical shared start timestamp — clocks stay in lockstep');
  global.__api.setUser(null); global.__api.resetTimer();
});

t('a STALE older-day remote is ignored — it cannot drag us back a day', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 25); global.__api.setUser({uid:'u1'});
  // we are correctly on the new day with fresh time
  global.__api.setTimer({date:'2026-08-25', accumulatedSec: 1800, running:false});
  // a background tab that never rolled over pushes YESTERDAY's stale live doc
  f.applyRemoteTimer({date:'2026-08-24', accumulatedSec: 11700, running:false, startedAt:null, sessions:[{start:1,end:2,sec:11700}]});
  eq(global.__api.timer.date, '2026-08-25', 'we stay on today — the stale yesterday doc is not adopted');
  eq(global.__api.timer.accumulatedSec, 1800, 'and today\'s time is untouched');
  global.__api.setUser(null); global.__api.resetTimer();
});

t('REGRESSION (5:06→3:15): a stale device rolling an old day over cannot shrink finalized history', () => {
  global.__api.resetTimer(); global.__api.setUser({uid:'u1'});
  // history already holds the CORRECT finalized day (5:06, two real runs)
  global.__api.setHistory({'2026-08-24': {total: 18360, sessions: [{start:1000, end:12700, sec:11700}, {start:13000, end:19660, sec:6660}]}});
  // a stale device only ever saw the FIRST run (3:15) and now rolls that day over on the new day
  global.__api.setTimer({date:'2026-08-24', accumulatedSec: 11700, running:false, sessions:[{start:1000, end:12700, sec:11700}]});
  global.__api.setToday(2026, 8, 25);
  f.reconcileStudyTimer();
  eq(global.__api.timerHistory['2026-08-24'].total, 18360, 'the stale rollover merges in — the correct 5:06 is preserved, never dropped to 3:15');
  global.__api.setUser(null); global.__api.resetTimer();
});

t('fmtDur / fmtClock format sensibly', () => {
  eq(f.fmtDur(0), '0s'); eq(f.fmtDur(90), '1m'); eq(f.fmtDur(3600), '1h'); eq(f.fmtDur(5400), '1h 30m');
  eq(f.fmtClock(0), '0:00'); eq(f.fmtClock(65), '1:05'); eq(f.fmtClock(3665), '1:01:05');
});

t('streak counts consecutive 5h+ days ending today', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 25);
  // today banked 5h (meets the minimum), yesterday 6h, day before 2h (misses)
  global.__api.setTimer({date:'2026-08-25', accumulatedSec: 5*3600});
  global.__api.setHistory({
    '2026-08-24': {total: 6*3600, sessions: []},
    '2026-08-23': {total: 2*3600, sessions: []},
  });
  const s = f.studyStreak();
  eq(s.count, 2, 'today + yesterday both cleared 5h, day before broke it');
  ok(s.todayMet, 'today met the minimum');
});

t('an unmet today keeps the streak alive but flags it at risk', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 25);
  global.__api.setTimer({date:'2026-08-25', accumulatedSec: 2*3600});  // only 2h today
  global.__api.setHistory({'2026-08-24': {total: 5*3600, sessions: []}});
  const s = f.studyStreak();
  eq(s.count, 1, 'yesterday still counts — the live streak is 1, at risk today');
  ok(!s.todayMet, 'today has not hit 5h yet');
  eq(s.needSec, 3*3600, '3h still needed today to keep it');
});

t('a missed day resets the streak to zero', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 25);
  global.__api.setTimer({date:'2026-08-25', accumulatedSec: 0});
  global.__api.setHistory({'2026-08-24': {total: 2*3600, sessions: []}});  // yesterday missed
  eq(f.studyStreak().count, 0, 'no active streak when yesterday also missed');
});

t('best streak finds the longest historical run', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 25);
  global.__api.setTimer({date:'2026-08-25', accumulatedSec: 0});
  global.__api.setHistory({
    '2026-08-20': {total: 6*3600, sessions: []},
    '2026-08-21': {total: 6*3600, sessions: []},
    '2026-08-22': {total: 6*3600, sessions: []},   // a 3-day run
    '2026-08-23': {total: 1*3600, sessions: []},   // break
    '2026-08-24': {total: 6*3600, sessions: []},   // a 1-day run
  });
  eq(f.bestStudyStreak(), 3, 'longest consecutive 5h+ run is 3');
});

t('timer tab renders streak, mountain chart and heatmap', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 25); global.__api.setUser({uid:'u1'});
  global.__api.setTimer({date:'2026-08-25', accumulatedSec: 6*3600});
  global.__api.setHistory({'2026-08-24': {total: 6*3600, sessions: []}});
  f.renderTimer();
  const h = getEl('panel-timer').innerHTML;
  ok(h.indexOf('streak') >= 0, 'shows the streak card');
  ok(h.indexOf('mc-line') >= 0, 'renders the mountain line chart');
  ok(h.indexOf('5h goal') >= 0, 'draws the 5h goal line');
  ok(h.indexOf('hm-grid') >= 0, 'renders the heatmap grid');
  ok(h.indexOf('hm-4') >= 0, 'a 5h+ day shows the goal-met heatmap tier');
  ok(h.indexOf('mc-range') >= 0, 'shows the 7/15/30/60 range toggle');
  global.__api.setUser(null); global.__api.resetTimer();
});

t('the mountain range toggle switches the window and sticks', () => {
  global.__api.resetTimer(); global.__api.setToday(2026, 8, 25); global.__api.setUser({uid:'u1'});
  global.__api.setTimer({date:'2026-08-25', accumulatedSec: 6*3600});
  f.setMountainRange(60);
  f.renderTimer();
  const h = getEl('panel-timer').innerHTML;
  ok(h.indexOf('last 60 days') >= 0, 'chart redraws to the 60-day window');
  ok(/mc-range-btn active"[^>]*>60d/.test(h), 'the 60d button is marked active');
  f.setMountainRange(30);   // restore default for later tests
  global.__api.setUser(null); global.__api.resetTimer();
});

global.__api.setToday(2026, 8, 24);

// ══════════════════════════════════════════════════════════════════════════
console.log('\n' + '═'.repeat(70));
console.log('\x1b[1m  ' + pass + ' passed, ' + fail + ' failed\x1b[0m');
if (fails.length) { console.log('\n  Failures:'); fails.forEach(x => console.log('   • ' + x)); }
console.log('═'.repeat(70));
process.exit(fail ? 1 : 0);
