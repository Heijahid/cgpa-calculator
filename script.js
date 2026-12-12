// CGPA Calculator: logic + UI
const PRESETS = {
  'UGC-style 4.00 (used by BUET and many BD universities, verify yours)':
    'A+=4.00\nA=3.75\nA-=3.50\nB+=3.25\nB=3.00\nB-=2.75\nC+=2.50\nC=2.25\nD=2.00\nF=0.00',
  'US-style 4.0 (example)':
    'A=4.0\nA-=3.7\nB+=3.3\nB=3.0\nB-=2.7\nC+=2.3\nC=2.0\nC-=1.7\nD=1.0\nF=0.0',
};

// "A+=4.00" per line -> {"A+":4}
function parseScale(text) {
  const scale = {};
  for (const line of String(text).split('\n')) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(/^(.+?)\s*=\s*(\d+(?:\.\d+)?)$/);
    if (!m) throw new Error('Wrong line: "' + t + '" (use A+=4.00)');
    scale[m[1].trim()] = parseFloat(m[2]);
  }
  if (!Object.keys(scale).length) throw new Error('Grade scale is empty.');
  return scale;
}

// courses: [{credit, grade}] -> {gpa, credits, points} (gpa = null if no valid course)
function gpa(courses, scale) {
  let points = 0, credits = 0;
  for (const c of courses) {
    const cr = Number(c.credit);
    if (!(cr > 0) || scale[c.grade] === undefined) continue;
    points += cr * scale[c.grade];
    credits += cr;
  }
  return { gpa: credits ? points / credits : null, credits, points };
}

function cgpa(semesters, scale) {
  return gpa(semesters.flatMap(s => s.courses), scale);
}

// SGPA needed next term to reach the target CGPA
function requiredSgpa(currentCgpa, doneCredits, nextCredits, target) {
  if (!(nextCredits > 0)) return null;
  return (target * (doneCredits + nextCredits) - currentCgpa * doneCredits) / nextCredits;
}

if (typeof module !== 'undefined') module.exports = { parseScale, gpa, cgpa, requiredSgpa, PRESETS };

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'cgpa-calculator-v1';
  const presetNames = Object.keys(PRESETS);
  let state = { scaleText: PRESETS[presetNames[0]], semesters: [{ name: 'Semester 1', courses: [{ name: '', credit: 3, grade: 'A' }] }] };
  try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved && saved.semesters) state = saved; } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
  let scale = {};

  function loadScale() {
    try { scale = parseScale(state.scaleText); $('scaleErr').textContent = ''; return true; }
    catch (e) { $('scaleErr').textContent = e.message; return false; }
  }
  const fmt = v => v === null ? '–' : v.toFixed(2);

  function gradeOptions(sel) {
    return Object.keys(scale).map(g => `<option ${g === sel ? 'selected' : ''}>${esc(g)}</option>`).join('');
  }
  function render() {
    $('sems').innerHTML = state.semesters.map((s, si) => `
      <div class="card">
        <div class="row">
          <input class="grow" data-s="${si}" data-f="name" value="${esc(s.name)}" aria-label="Semester name">
          <b id="sg-${si}"></b>
          <button class="danger small" data-act="delsem" data-s="${si}">Remove</button>
        </div>
        ${s.courses.map((c, ci) => `
          <div class="row" style="margin-top:8px">
            <input class="grow" style="flex:3 1 120px" placeholder="Course (optional)" data-s="${si}" data-c="${ci}" data-f="name" value="${esc(c.name)}">
            <input type="number" min="0" step="0.25" style="flex:1 1 70px" placeholder="Credit" data-s="${si}" data-c="${ci}" data-f="credit" value="${esc(c.credit)}">
            <select style="flex:1 1 80px" data-s="${si}" data-c="${ci}" data-f="grade">${gradeOptions(c.grade)}</select>
            <button class="ghost small" data-act="delcourse" data-s="${si}" data-c="${ci}" aria-label="Remove course">✕</button>
          </div>`).join('')}
        <div style="margin-top:10px"><button class="ghost small" data-act="addcourse" data-s="${si}">+ Add course</button></div>
      </div>`).join('');
    summaries();
  }
  function summaries() {
    state.semesters.forEach((s, si) => {
      const g = gpa(s.courses, scale), el = $('sg-' + si);
      if (el) el.textContent = `SGPA ${fmt(g.gpa)} · ${g.credits} cr`;
    });
    const t = cgpa(state.semesters, scale);
    $('cgpa').textContent = fmt(t.gpa);
    $('credits').textContent = t.credits;
    save();
  }

  $('sems').addEventListener('input', e => {
    const d = e.target.dataset; if (d.f === undefined) return;
    const s = state.semesters[d.s];
    if (d.c !== undefined) s.courses[d.c][d.f] = e.target.value;
    else s[d.f] = e.target.value;
    summaries();
  });
  $('sems').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const { act, s, c } = b.dataset;
    if (act === 'addcourse') state.semesters[s].courses.push({ name: '', credit: 3, grade: Object.keys(scale)[0] });
    if (act === 'delcourse') state.semesters[s].courses.splice(c, 1);
    if (act === 'delsem') { if (!confirm('Remove this semester?')) return; state.semesters.splice(s, 1); }
    render();
  });
  $('addSem').onclick = () => { state.semesters.push({ name: 'Semester ' + (state.semesters.length + 1), courses: [{ name: '', credit: 3, grade: Object.keys(scale)[0] }] }); render(); };
  $('reset').onclick = () => { if (confirm('Delete all data?')) { state.semesters = [{ name: 'Semester 1', courses: [] }]; render(); } };

  // grade scale
  $('preset').innerHTML = presetNames.map(n => `<option>${esc(n)}</option>`).join('') + '<option value="">Custom (edit below)</option>';
  $('scaleText').value = state.scaleText;
  $('preset').onchange = () => { if ($('preset').value) { state.scaleText = PRESETS[$('preset').value]; $('scaleText').value = state.scaleText; if (loadScale()) render(); } };
  $('scaleText').oninput = () => { state.scaleText = $('scaleText').value; if (loadScale()) render(); };

  // target planner
  function planner() {
    const cur = parseFloat($('pCur').value), done = parseFloat($('pDone').value),
          next = parseFloat($('pNext').value), target = parseFloat($('pTarget').value);
    const out = $('pOut');
    if ([cur, done, next, target].some(isNaN)) { out.textContent = ''; return; }
    const need = requiredSgpa(cur, done, next, target), max = Math.max(...Object.values(scale));
    if (need === null) { out.textContent = ''; return; }
    out.textContent = need > max ? `You need SGPA ${need.toFixed(2)}, but max is ${max.toFixed(2)}. Not possible in one term; try a lower target or more terms.`
      : need <= 0 ? 'Target already secured even with the lowest grades.' : `You need SGPA ≥ ${need.toFixed(2)} next term.`;
  }
  ['pCur', 'pDone', 'pNext', 'pTarget'].forEach(id => $(id).addEventListener('input', planner));
  $('useMine').onclick = () => { const t = cgpa(state.semesters, scale); if (t.gpa !== null) { $('pCur').value = t.gpa.toFixed(2); $('pDone').value = t.credits; planner(); } };

  loadScale(); render();
}
