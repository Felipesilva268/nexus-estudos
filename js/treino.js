// =========================================================================
// TREINO (aba escondida)
// Segure o logo do Nexus para mostrar ou esconder a aba "Treino".
// Plano superior/inferior de 4 dias, registro diário, timer de descanso,
// histórico, gráficos de evolução e exportação do registro em PDF.
// Os dados ficam em appState.fitness e sincronizam junto com o resto.
// Carregado DEPOIS do app.js e ANTES do cloud.js.
// =========================================================================

(function () {
  const VIS_KEY = 'NEXUS_TREINO_VISIBLE';
  const LONG_PRESS_MS = 700;

  // ---------- Plano padrão (nome, séries, repetições, descanso em segundos) ----------
  const DEFAULT_PLAN = {
    A: { title: 'Superior', exercises: [
      ['Supino reto com barra', 4, '6-10', 120],
      ['Remada curvada na máquina', 3, '8-10', 90],
      ['Desenvolvimento com halteres', 3, '8-12', 90],
      ['Puxada frontal', 3, '10-12', 90],
      ['Rosca direta com barra', 3, '10-12', 60],
      ['Tríceps francês na polia', 3, '10-12', 60],
      ['Crucifixo inverso na máquina', 3, '12-15', 60]
    ] },
    B: { title: 'Inferior', exercises: [
      ['Agachamento livre', 4, '6-10', 120],
      ['Stiff', 3, '8-12', 90],
      ['Leg press 45°', 3, '10-12', 90],
      ['Cadeira flexora', 3, '10-15', 60],
      ['Panturrilha em pé', 4, '12-15', 60],
      ['Prancha', 3, '30-60 s', 60]
    ] },
    C: { title: 'Superior', exercises: [
      ['Supino inclinado com halteres', 4, '8-12', 120],
      ['Puxada com triângulo (pegada neutra)', 4, '8-12', 90],
      ['Remada baixa no cabo', 3, '10-12', 90],
      ['Crucifixo (voador ou crossover)', 3, '12-15', 60],
      ['Elevação lateral com halteres', 5, '12-20', 60],
      ['Rosca martelo', 3, '10-12', 60],
      ['Tríceps corda na polia', 3, '10-12', 60]
    ] },
    D: { title: 'Inferior', exercises: [
      ['Agachamento búlgaro', 3, '8-12/perna', 120],
      ['Elevação pélvica', 4, '8-12', 90],
      ['Cadeira extensora', 3, '12-15', 60],
      ['Mesa flexora', 3, '10-12', 60],
      ['Panturrilha sentado', 4, '12-20', 60],
      ['Elevação de pernas', 3, '10-15', 60]
    ] }
  };

  const uid = () => 'w_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = (s) => (typeof escapeHtml === 'function' ? escapeHtml(s ?? '') : String(s ?? ''));
  const toast = (msg, type = 'info') => { if (window.uiToast) uiToast(msg, { type }); };
  const haptic = (p) => { try { if ('vibrate' in navigator) navigator.vibrate(p); } catch {} };
  const today = () => (typeof getLocalDateStr === 'function' ? getLocalDateStr() : new Date().toISOString().slice(0, 10));

  function planFromDefault() {
    const plan = {};
    Object.entries(DEFAULT_PLAN).forEach(([k, v]) => {
      plan[k] = { title: v.title, exercises: v.exercises.map(([name, sets, reps, rest]) => ({ name, sets, reps, rest })) };
    });
    return plan;
  }

  // Primeiro treino registrado (22/12/2026, volta à academia)
  function seedLog() {
    const ex = (name, kgs, rest) => ({ name, rest, sets: kgs.map((kg) => ({ reps: 10, kg })) });
    return {
      id: 'w_seed_20261222',
      date: '2026-12-22',
      treino: 'A',
      bodyWeight: 115,
      sleepHours: 5,
      effort: 7,
      pain: 'Ombro esquerdo, muito pouco',
      supplements: 'Creatina 6 g · Polivitamínico A–Z (Italiana)',
      notes: 'Voltando à academia: repetições fixas em 10 nas primeiras semanas. Supino: fiz 3 séries (o plano tem 4). Tríceps francês trocado por tríceps na polia. Rosca direta feita na polia.',
      exercises: [
        ex('Supino reto com barra', [30, 40, 50], 120),
        ex('Remada curvada com barra', [30, 40, 50], 90),
        ex('Desenvolvimento com halteres', [14, 14, 14], 90),
        ex('Puxada frontal', [60, 60, 60], 90),
        ex('Rosca direta na polia', [35, 35, 35], 60),
        ex('Tríceps na polia', [35, 35, 35], 60),
        ex('Crucifixo inverso na máquina', [50, 50, 50], 60)
      ],
      updatedAt: Date.now()
    };
  }

  // Garante que appState.fitness existe e está completo (o Firebase apaga arrays vazios)
  function normalizeFitness(state) {
    if (!state || typeof state !== 'object') return state;
    if (!state.fitness || typeof state.fitness !== 'object') {
      state.fitness = { plan: planFromDefault(), logs: [seedLog()] };
    }
    const f = state.fitness;
    if (!f.plan || typeof f.plan !== 'object') f.plan = planFromDefault();
    ['A', 'B', 'C', 'D'].forEach((k) => {
      if (!f.plan[k]) f.plan[k] = planFromDefault()[k];
      f.plan[k].exercises = Array.isArray(f.plan[k].exercises) ? f.plan[k].exercises : [];
    });
    if (!f.appliedOps || typeof f.appliedOps !== 'object') f.appliedOps = {};
    if (!f.health || typeof f.health !== 'object') f.health = {};   // saúde do dia (relógio), por data
    f.logs = Array.isArray(f.logs) ? f.logs : (f.logs && typeof f.logs === 'object' ? Object.values(f.logs) : []);
    f.logs.forEach((l) => {
      l.exercises = Array.isArray(l.exercises) ? l.exercises : [];
      l.exercises.forEach((e) => { e.sets = Array.isArray(e.sets) ? e.sets : []; });
    });
    return state;
  }

  // Encaixa no carregamento e na sincronização do app
  if (typeof window.normalizeCloudData === 'function') {
    const originalNormalize = window.normalizeCloudData;
    window.normalizeCloudData = function (data) { return normalizeFitness(originalNormalize(data)); };
  }
  if (typeof window.updateAllUI === 'function') {
    const originalUpdate = window.updateAllUI;
    window.updateAllUI = function (...args) {
      const r = originalUpdate.apply(this, args);
      try {
        normalizeFitness(appState);
        const pane = document.getElementById('tab-treino');
        // Só redesenha se a aba estiver aberta e ninguém estiver digitando nela
        if (pane && pane.classList.contains('active') && !pane.contains(document.activeElement)) render();
      } catch (e) { console.warn('[treino]', e); }
      return r;
    };
  }

  // =========================================================================
  // VISIBILIDADE (segurar o logo)
  // =========================================================================
  const isVisible = () => localStorage.getItem(VIS_KEY) === '1';

  function applyVisibility() {
    const show = isVisible();
    document.getElementById('navTreinoItem')?.classList.toggle('d-none', !show);
    document.getElementById('drawerTreinoCol')?.classList.toggle('d-none', !show);
    const pane = document.getElementById('tab-treino');
    if (!show && pane && pane.classList.contains('active')) {
      if (typeof switchMobileTab === 'function') switchMobileTab('#tab-dashboard');
    }
  }

  function toggleVisibility() {
    localStorage.setItem(VIS_KEY, isVisible() ? '0' : '1');
    applyVisibility();
    haptic([20, 60, 20]);
    toast(isVisible() ? 'Aba Treino visível no menu' : 'Aba Treino escondida', isVisible() ? 'success' : 'info');
  }

  function setupLongPress() {
    const brand = document.querySelector('#mainAppHeader .brand');
    if (!brand) return;
    let timer = null, startX = 0, startY = 0, fired = false;
    const cancel = () => { clearTimeout(timer); timer = null; };
    brand.addEventListener('pointerdown', (e) => {
      fired = false; startX = e.clientX; startY = e.clientY;
      cancel();
      timer = setTimeout(() => { fired = true; timer = null; toggleVisibility(); }, LONG_PRESS_MS);
    });
    brand.addEventListener('pointermove', (e) => {
      if (timer && (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10)) cancel();
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => brand.addEventListener(ev, cancel));
    brand.addEventListener('contextmenu', (e) => e.preventDefault());
    brand.addEventListener('click', (e) => { if (fired) { e.preventDefault(); e.stopPropagation(); } }, true);
  }

  // =========================================================================
  // REGISTRO (estado da tela)
  // =========================================================================
  let curDate = today();
  let view = 'registrar';   // 'registrar' | 'relatorios'
  let curTreino = 'A';
  let picked = false;        // true quando o treino foi escolhido na mão
  let draft = null;          // registro que ainda não foi salvo
  let saveTimer = null;
  let chartLoadInst = null, chartWeightInst = null, chartExercise = null;
  let healthDate = null, hlCharts = [];

  // Os treinos não têm dia fixo: se já existe registro na data, abre ele;
  // senão, sugere o treino que está há mais tempo sem ser feito.
  function suggestTreino(date) {
    const keys = ['A', 'B', 'C', 'D'];
    const logs = fitness().logs;
    const sameDay = logs.filter((l) => l.date === date && keys.includes(l.treino))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (sameDay.length) return sameDay[0].treino;
    const last = (k) => logs.reduce((m, l) => (l.treino === k && l.date < date && l.date > m ? l.date : m), '');
    return keys.reduce((best, k) => (last(k) < last(best) ? k : best));
  }

  const fitness = () => normalizeFitness(appState).fitness;
  const findLog = (date, treino) => fitness().logs.find((l) => l.date === date && l.treino === treino);

  function buildDraft(date, treino) {
    const p = fitness().plan[treino];
    const sleep = appState.sleepLog?.[date];
    return {
      id: uid(), date, treino,
      bodyWeight: null, sleepHours: sleep ?? null, effort: null,
      pain: '', supplements: lastSupplements(), notes: '',
      exercises: p.exercises.map((e) => ({
        name: e.name, rest: e.rest, planSets: e.sets, planReps: e.reps,
        sets: Array.from({ length: e.sets }, () => ({ reps: null, kg: lastKg(e.name) }))
      }))
    };
  }

  function lastKg(name) {
    const logs = [...fitness().logs].sort((a, b) => b.date.localeCompare(a.date));
    for (const l of logs) {
      const e = l.exercises.find((x) => x.name === name);
      const kgs = e?.sets.map((s) => s.kg).filter((v) => v != null);
      if (kgs && kgs.length) return kgs[kgs.length - 1];
    }
    return null;
  }

  function lastSupplements() {
    const logs = [...fitness().logs].sort((a, b) => b.date.localeCompare(a.date));
    return logs.find((l) => l.supplements)?.supplements || '';
  }

  function currentLog() {
    const found = findLog(curDate, curTreino);
    if (found) { draft = null; return found; }
    if (!draft || draft.date !== curDate || draft.treino !== curTreino) draft = buildDraft(curDate, curTreino);
    return draft;
  }

  // Na primeira alteração, o rascunho vira um registro de verdade
  function touch() {
    const log = currentLog();
    if (log === draft) { fitness().logs.push(draft); draft = null; }
    log.updatedAt = Date.now();
    if (log.sleepHours != null && !isNaN(log.sleepHours)) {
      appState.sleepLog = appState.sleepLog || {};
      appState.sleepLog[log.date] = Number(log.sleepHours);
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveState({ render: false }); setSaved(true); }, 500);
    setSaved(false);
    return log;
  }

  function setSaved(ok) {
    const el = document.getElementById('trSaveState');
    if (el) el.innerHTML = ok ? '<i class="bi bi-cloud-check"></i> Salvo' : '<i class="bi bi-arrow-repeat"></i> Salvando…';
  }

  const parseNum = (v) => {
    const s = String(v ?? '').trim().replace(',', '.');
    if (s === '') return null;
    const n = Number(s);
    return isNaN(n) ? null : n;
  };
  const fmtNum = (n) => (n == null || n === '' ? '' : String(n).replace('.', ','));
  const fmtRest = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec}s`);
  const fmtDateBR = (d) => { const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}`; };
  const toMin = (hhmm) => { const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  function durationMin(log) {
    const a = toMin(log.startTime), b = toMin(log.endTime);
    if (a == null || b == null) return null;
    return b >= a ? b - a : b + 1440 - a;
  }
  const fmtDur = (min) => (min == null ? '–' : min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min} min`);
  const waterMl = (date) => Number(appState.hydration?.[date]) || 0;
  const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

  // Linhas de informação do dia (usadas nos relatórios e no PDF)
  function logInfo(log) {
    const info = [];
    if (log.startTime || log.endTime) {
      const dur = durationMin(log);
      info.push(['Horário', `${log.startTime || '?'} – ${log.endTime || '?'}${dur != null ? ` (${fmtDur(dur)})` : ''}`]);
    }
    if (log.bodyWeight != null) info.push(['Peso corporal', `${fmtNum(log.bodyWeight)} kg`]);
    if (log.sleepHours != null) info.push(['Sono (noite anterior)', `${fmtNum(log.sleepHours)} h`]);
    if (waterMl(log.date)) info.push(['Água no dia', `${fmtNum(Math.round(waterMl(log.date) / 100) / 10)} L`]);
    if (log.cardioType || log.cardioMin != null || log.cardioKm != null) {
      info.push(['Cardio', [log.cardioType, log.cardioMin != null ? `${fmtNum(log.cardioMin)} min` : '', log.cardioKm != null ? `${fmtNum(log.cardioKm)} km` : ''].filter(Boolean).join(' · ')]);
    }
    if (log.effort != null) info.push(['Esforço do treino (0–10)', String(log.effort)]);
    if (log.supplements) info.push(['Suplementos', log.supplements]);
    if (log.caffeine) info.push(['Cafeína / energéticos', log.caffeine]);
    if (log.steps != null && !(fitness().health[log.date] || {}).steps) info.push(['Passos no dia', Number(log.steps).toLocaleString('pt-BR')]);
    if (log.pain) info.push(['Dor / desconforto', log.pain]);
    return info;
  }
  const weekday = (d) => ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][new Date(d + 'T12:00:00').getDay()];

  // =========================================================================
  // DESENHO DA ABA
  // =========================================================================
  function render() {
    const pane = document.getElementById('tab-treino');
    if (!pane) return;
    const header = `
      <h2 class="section-title">Treino</h2>
      <div class="tr-seg mb-3" role="tablist">
        <button type="button" class="tr-seg-btn ${view === 'registrar' ? 'active' : ''}" data-tr="view" data-v="registrar"><i class="bi bi-pencil-square"></i> Registrar</button>
        <button type="button" class="tr-seg-btn ${view === 'saude' ? 'active' : ''}" data-tr="view" data-v="saude"><i class="bi bi-heart-pulse"></i> Saúde</button>
        <button type="button" class="tr-seg-btn ${view === 'relatorios' ? 'active' : ''}" data-tr="view" data-v="relatorios"><i class="bi bi-file-earmark-text"></i> Relatórios <span class="tr-count">${reportItems().length}</span></button>
      </div>`;
    if (view === 'relatorios') { pane.innerHTML = header + reportsView(); return; }
    if (view === 'saude') { pane.innerHTML = header + healthView(); renderHealthCharts(); return; }

    if (!picked) curTreino = suggestTreino(curDate);
    const plan = fitness().plan;
    const log = currentLog();
    const saved = log !== draft;

    pane.innerHTML = header + `

      <div class="nexus-card p-3 p-md-4 mb-3">
        <div class="row g-2 align-items-end">
          <div class="col-6 col-md-3">
            <label class="form-label small mb-1" for="trDate">Data</label>
            <input type="date" id="trDate" class="form-control" value="${esc(curDate)}">
          </div>
          <div class="col-6 col-md-4">
            <label class="form-label small mb-1" for="trTreino">Treino</label>
            <select id="trTreino" class="form-select">
              ${['A', 'B', 'C', 'D'].map((k) => `<option value="${k}" ${k === curTreino ? 'selected' : ''}>${k} – ${esc(plan[k].title)}</option>`).join('')}
            </select>
          </div>
          <div class="col-12 col-md-5 d-flex gap-2 justify-content-md-end align-items-center">
            <span class="small text-secondary me-auto me-md-2" id="trSaveState">${saved ? '<i class="bi bi-cloud-check"></i> Salvo' : '<i class="bi bi-pencil"></i> Novo registro'}</span>
            <button type="button" class="btn btn-outline-nexus btn-sm" data-tr="pdf" ${saved ? '' : 'disabled'}><i class="bi bi-filetype-pdf"></i> PDF</button>
            <button type="button" class="btn btn-outline-nexus btn-sm" data-tr="delete" ${saved ? '' : 'disabled'} title="Excluir registro"><i class="bi bi-trash"></i></button>
          </div>
        </div>
      </div>

      <div class="nexus-card p-3 mb-3">
        <div class="row g-2 align-items-end">
          <div class="col-6"><label class="form-label small mb-1">Início</label>
            <div class="input-group input-group-sm">
              <input type="time" class="form-control" data-field="startTime" value="${esc(log.startTime || '')}">
              <button type="button" class="btn btn-outline-nexus" data-tr="now" data-f="startTime">Agora</button>
            </div></div>
          <div class="col-6"><label class="form-label small mb-1">Fim</label>
            <div class="input-group input-group-sm">
              <input type="time" class="form-control" data-field="endTime" value="${esc(log.endTime || '')}">
              <button type="button" class="btn btn-outline-nexus" data-tr="now" data-f="endTime">Agora</button>
            </div></div>
          <div class="col-12 small text-secondary"><i class="bi bi-clock"></i> Duração: <b id="trDuration">${fmtDur(durationMin(log))}</b></div>
        </div>
      </div>

      <div id="trExercises">${log.exercises.map((e, i) => exerciseCard(e, i)).join('')}</div>
      <button type="button" class="btn btn-outline-nexus w-100 mb-3" data-tr="add-ex"><i class="bi bi-plus-lg"></i> Adicionar exercício</button>

      <div class="nexus-card p-3 p-md-4 mb-3">
        <h5 class="fw-bold mb-3 text-info">Cardio</h5>
        <div class="row g-2">
          <div class="col-12 col-md-6"><label class="form-label small mb-1">Tipo</label>
            <input class="form-control" data-field="cardioType" value="${esc(log.cardioType || '')}" placeholder="Esteira, bike, caminhada…"></div>
          <div class="col-6 col-md-3"><label class="form-label small mb-1">Tempo (min)</label>
            <input class="form-control" inputmode="decimal" data-field="cardioMin" value="${fmtNum(log.cardioMin)}" placeholder="20"></div>
          <div class="col-6 col-md-3"><label class="form-label small mb-1">Distância (km)</label>
            <input class="form-control" inputmode="decimal" data-field="cardioKm" value="${fmtNum(log.cardioKm)}" placeholder="2,5"></div>
        </div>
      </div>

      <div class="nexus-card p-3 p-md-4 mb-3">
        <h5 class="fw-bold mb-3 text-info">Registro do dia</h5>
        <div class="row g-2">
          <div class="col-6 col-md-3"><label class="form-label small mb-1">Peso (kg)</label>
            <input class="form-control" inputmode="decimal" data-field="bodyWeight" value="${fmtNum(log.bodyWeight)}" placeholder="115"></div>
          <div class="col-6 col-md-3"><label class="form-label small mb-1">Sono (h)</label>
            <input class="form-control" inputmode="decimal" data-field="sleepHours" value="${fmtNum(log.sleepHours)}" placeholder="7"></div>
          <div class="col-6 col-md-3"><label class="form-label small mb-1">Água (L)</label>
            <input class="form-control" inputmode="decimal" data-field="waterL" value="${waterMl(log.date) ? fmtNum(Math.round(waterMl(log.date) / 100) / 10) : ''}" placeholder="2,5"></div>
          <div class="col-6 col-md-3"><label class="form-label small mb-1">Esforço (0–10)</label>
            <input class="form-control" inputmode="numeric" data-field="effort" value="${fmtNum(log.effort)}" placeholder="7"></div>
          <div class="col-12 col-md-6"><label class="form-label small mb-1">Dor / desconforto</label>
            <input class="form-control" data-field="pain" value="${esc(log.pain)}" placeholder="Nenhuma"></div>
          <div class="col-12 col-md-6"><label class="form-label small mb-1">Suplementos</label>
            <input class="form-control" data-field="supplements" value="${esc(log.supplements)}" placeholder="Creatina 6 g"></div>
          <div class="col-6 col-md-3"><label class="form-label small mb-1">Passos no dia</label>
            <input class="form-control" inputmode="numeric" data-field="steps" value="${log.steps != null ? log.steps : ''}" placeholder="10000"></div>
          <div class="col-6 col-md-3"><label class="form-label small mb-1">Cafeína no dia (mg)</label>
            <input class="form-control" inputmode="numeric" data-hfield="caffeineMg" value="${fmtNum((fitness().health[log.date] || {}).caffeineMg)}" placeholder="0"></div>
          <div class="col-6 col-md-3"><label class="form-label small mb-1">Taurina no dia (mg)</label>
            <input class="form-control" inputmode="numeric" data-hfield="taurineMg" value="${fmtNum((fitness().health[log.date] || {}).taurineMg)}" placeholder="0"></div>
          <div class="col-12"><label class="form-label small mb-1">Observações</label>
            <textarea class="form-control" rows="2" data-field="notes" placeholder="Trocas de exercício, como se sentiu…">${esc(log.notes)}</textarea></div>
        </div>
      </div>

      <h2 class="section-title sub">Evolução</h2>
      <div class="row g-3 mb-3">
        <div class="col-12 col-lg-7">
          <div class="nexus-card p-3 p-md-4 h-100">
            <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
              <h5 class="fw-bold mb-0 text-info">Carga máxima (kg)</h5>
              <select id="trChartExercise" class="form-select form-select-sm" style="max-width: 60%">${exerciseOptions()}</select>
            </div>
            <div style="height: 240px;"><canvas id="trChartLoad"></canvas></div>
          </div>
        </div>
        <div class="col-12 col-lg-5">
          <div class="nexus-card p-3 p-md-4 h-100">
            <h5 class="fw-bold mb-2 text-info">Peso corporal (kg)</h5>
            <div style="height: 240px;"><canvas id="trChartWeight"></canvas></div>
          </div>
        </div>
        <div class="col-12">
          <div class="nexus-card p-3 p-md-4">
            <h5 class="fw-bold mb-2 text-info">Volume por treino (kg)</h5>
            <div style="height: 220px;"><canvas id="trChartVolume"></canvas></div>
          </div>
        </div>
      </div>
      <div class="mb-5"></div>
    `;
    renderCharts();
  }

  function exerciseCard(e, i) {
    const planTxt = e.planSets ? `Plano: ${e.planSets} × ${esc(e.planReps)}` : '';
    return `
      <div class="nexus-card p-3 mb-2 tr-ex" data-ex="${i}">
        <div class="d-flex align-items-center gap-2 mb-2">
          <input class="form-control form-control-sm fw-semibold tr-ex-name" data-exfield="name" value="${esc(e.name)}">
          <button type="button" class="btn btn-nexus btn-sm text-nowrap" data-tr="rest" title="Iniciar descanso">
            <i class="bi bi-stopwatch"></i> ${fmtRest(Number(e.rest) || 90)}</button>
        </div>
        ${planTxt ? `<div class="small text-secondary mb-2">${planTxt} · descanso ${fmtRest(Number(e.rest) || 90)}</div>` : ''}
        <div class="tr-sets">
          <div class="tr-set tr-set-head"><span>Série</span><span>Reps</span><span>Carga (kg)</span></div>
          ${e.sets.map((s, j) => `
            <div class="tr-set" data-set="${j}">
              <span class="tr-set-n">${j + 1}</span>
              <input class="form-control form-control-sm" inputmode="numeric" data-setfield="reps" value="${fmtNum(s.reps)}" placeholder="10">
              <input class="form-control form-control-sm" inputmode="decimal" data-setfield="kg" value="${fmtNum(s.kg)}" placeholder="kg">
            </div>`).join('')}
        </div>
        <div class="d-flex gap-2 mt-2">
          <button type="button" class="btn btn-outline-nexus btn-sm" data-tr="add-set"><i class="bi bi-plus"></i> Série</button>
          <button type="button" class="btn btn-outline-nexus btn-sm" data-tr="del-set" ${e.sets.length ? '' : 'disabled'}><i class="bi bi-dash"></i> Série</button>
          <button type="button" class="btn btn-outline-nexus btn-sm ms-auto" data-tr="del-ex" title="Remover exercício"><i class="bi bi-x-lg"></i></button>
        </div>
      </div>`;
  }

  // ---------- Saúde do dia (dados do relógio) ----------
  const fmtMinTxt = (m) => (m == null ? null : m >= 60 ? `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, '0')}` : `${Math.round(m)} min`);
  const fmtShort = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const intBR = (n) => Number(n).toLocaleString('pt-BR');
  const FIT_AXES = [
    ['body', 'Composição corporal'],
    ['cardio', 'Cardio'],
    ['endurance', 'Resistência'],
    ['flexibility', 'Flexibilidade'],
    ['strength', 'Força']
  ];
  function activityParts(h) {
    const p = [];
    if (h.kcalTotal != null) p.push(`gasto total ${intBR(h.kcalTotal)} kcal`);
    if (h.exerciseKcal != null) p.push(`exercício ${intBR(h.exerciseKcal)} kcal`);
    if (h.activeMin != null) p.push(`${fmtMinTxt(h.activeMin)} em atividade`);
    if (h.activeHours != null) p.push(`${h.activeHours} h com movimento`);
    if (h.peakHour) p.push(`pico ${h.peakHour}`);
    return p;
  }
  const walkTxt = (w) => [w.time, w.min != null ? fmtMinTxt(w.min) : '', w.km != null ? `${fmtNum(w.km)} km` : ''].filter(Boolean).join(' · ');
  const AGES_BANDS = [[118, 298, 'Baixo', '#3b9cff'], [298, 330, 'Adequado', '#3fca2a'], [330, 510, 'Alto', '#facc15'], [510, 640, 'Muito alto', '#f97316']];
  const agesLevel = (v) => (AGES_BANDS.find(([a, b]) => v >= a && v < b) || (v >= 640 ? AGES_BANDS[3] : AGES_BANDS[0]))[2];
  const napTxt = (n) => [`${n.start} – ${n.end}`, n.min != null ? fmtMinTxt(n.min) : '', ...[['profundo', n.deep], ['REM', n.rem], ['leve', n.light], ['acordado', n.awake]].filter(([, v]) => v).map(([k, v]) => `${k} ${fmtMinTxt(v)}`)].filter(Boolean).join(' · ');
  const watchTxt = (ws) => [`${ws.count} ${ws.count === 1 ? 'sessão' : 'sessões'}`, ws.min != null ? fmtMinTxt(ws.min) : '', ws.kcal != null ? `${intBR(ws.kcal)} kcal` : ''].filter(Boolean).join(' · ');
  function weekParts(w) {
    const p = [];
    if (w.workoutMin != null) p.push(`${fmtMinTxt(w.workoutMin)} de treino`);
    if (w.hrExercise != null) p.push(`FC ${w.hrExercise} bpm no exercício`);
    if (w.activeMin != null) p.push(`${fmtMinTxt(w.activeMin)} ativo`);
    if (w.steps != null) p.push(`${intBR(w.steps)} passos (${intBR(Math.round(w.steps / 7))}/dia)`);
    if (w.walkSpeed != null) p.push(`caminhada ${fmtNum(w.walkSpeed)} km/h`);
    return p;
  }

  function healthRows(date) {
    const h = fitness().health[date];
    if (!h) return [];
    const rows = [];
    if (h.sleepReal != null || h.sleepStart) {
      const parts = [];
      if (h.sleepStart && h.sleepEnd) parts.push(`${h.sleepStart} – ${h.sleepEnd}`);
      if (h.sleepReal != null) parts.push(`${fmtMinTxt(h.sleepReal)} de sono real`);
      if (h.sleepTotal != null) parts.push(`${fmtMinTxt(h.sleepTotal)} no total`);
      if (h.inBed != null) parts.push(`${fmtMinTxt(h.inBed)} na cama`);
      rows.push(['Sono (noite anterior)', parts.join(' · ')]);
    }
    (h.naps || []).forEach((n) => rows.push(['Cochilo', napTxt(n)]));
    if (h.sleepRealTotal != null) rows.push(['Sono real no dia (com cochilos)', fmtMinTxt(h.sleepRealTotal)]);
    if (h.sleepScore != null || h.efficiency != null) {
      rows.push(['Pontuação de sono', [h.sleepScore != null ? String(h.sleepScore) : '', h.efficiency != null ? `rendimento ${fmtNum(h.efficiency)}%` : ''].filter(Boolean).join(' · ')]);
    }
    const fases = [['Profundo', h.deep], ['REM', h.rem], ['Leve', h.light], ['Acordado', h.awake]].filter(([, v]) => v != null).map(([k, v]) => `${k} ${fmtMinTxt(v)}`);
    if (fases.length) rows.push(['Fases do sono', fases.join(' · ')]);
    if (h.latency != null) rows.push(['Latência do sono', fmtMinTxt(h.latency)]);
    if (h.spo2Avg != null) rows.push(['Oxigênio no sono', `média ${fmtNum(h.spo2Avg)}%${h.spo2Below90 != null ? ` · ${fmtNum(h.spo2Below90)} min abaixo de 90%` : ''}`]);
    if (h.hrSleep != null) rows.push(['Frequência cardíaca no sono', `${fmtNum(h.hrSleep)} bpm`]);
    if (h.hrv != null) rows.push(['Variação da FC (VFC) no sono', `${fmtNum(h.hrv)} ms`]);
    if (h.hrRest != null) rows.push(['Frequência cardíaca em repouso', `${fmtNum(h.hrRest)} bpm`]);
    if (h.respRate != null) rows.push(['Respiração no sono', `${fmtNum(h.respRate)} por min`]);
    if (h.skinTemp != null) rows.push(['Temperatura da pele', `${h.skinTemp > 0 ? '+' : ''}${fmtNum(h.skinTemp)} °C vs. referência`]);
    if (h.energyScore != null) rows.push(['Pontuação de energia', String(h.energyScore)]);
    if (h.vitalsOut != null) rows.push(['Sinais vitais no sono', h.vitalsOut ? `${h.vitalsOut} fora do intervalo${h.vitalsOutWhich ? ` (${h.vitalsOutWhich})` : ''}` : 'todos no intervalo']);
    if (h.agesIndex != null) rows.push(['Índice AGEs', `${h.agesIndex} · ${agesLevel(h.agesIndex)} (adequado 298–330)`]);
    if (h.steps != null) rows.push(['Passos', [Number(h.steps).toLocaleString('pt-BR'), h.km != null ? `${fmtNum(h.km)} km` : '', h.kcal != null ? `${fmtNum(h.kcal)} kcal` : '', h.floors != null ? `${h.floors} andares` : ''].filter(Boolean).join(' · ')]);
    const act = activityParts(h);
    if (act.length) rows.push(['Atividade do dia', act.join(' · ')]);
    (h.walks || []).forEach((w) => rows.push(['Caminhada automática', walkTxt(w)]));
    if (h.fitnessIndex) rows.push(['Índice de condicionamento', `${h.fitnessIndex.score} (${FIT_AXES.filter(([k]) => h.fitnessIndex[k] != null).map(([k, n]) => `${n} ${h.fitnessIndex[k]}`).join(' · ')})`]);
    if (h.week) {
      const w = h.week;
      rows.push([`Últimos 7 dias${w.from && w.to ? ` (${fmtShort(w.from)}–${fmtShort(w.to)})` : ''}`, weekParts(w).join(' · ')]);
      if (w.watchSessions) rows.push(['Treinos no relógio (semana)', watchTxt(w.watchSessions)]);
    }
    const comp = [];
    if (h.weight != null) comp.push(['Peso (balança/relógio)', `${fmtNum(h.weight)} kg`]);
    if (h.fatPct != null) comp.push(['Gordura corporal', `${fmtNum(h.fatPct)}%`]);
    if (h.fatMass != null) comp.push(['Massa gorda', `${fmtNum(h.fatMass)} kg`]);
    if (h.muscle != null) comp.push(['Músculo esquelético', `${fmtNum(h.muscle)} kg`]);
    if (h.bodyWater != null) comp.push(['Água corporal', `${fmtNum(h.bodyWater)} kg`]);
    if (h.bmi != null) comp.push(['IMC', fmtNum(h.bmi)]);
    if (h.bmr != null) comp.push(['Metabolismo basal', `${Number(h.bmr).toLocaleString('pt-BR')} kcal`]);
    if (comp.length && h.compositionTime) comp[0][1] += ` (medido às ${h.compositionTime})`;
    rows.push(...comp);
    if (h.caffeineMg != null) rows.push(['Cafeína no dia', `${Number(h.caffeineMg).toLocaleString('pt-BR')} mg`]);
    if (h.taurineMg != null) rows.push(['Taurina no dia', `${Number(h.taurineMg).toLocaleString('pt-BR')} mg`]);
    if (h.supplements) rows.push(['Suplementos', h.supplements]);
    if (h.notes) rows.push(['Observações de saúde', h.notes]);
    return rows;
  }
  const tableHtml = (rows) => `<table class="tr-rtable mb-3">${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>`;

  // Itens dos relatórios: treinos + dias só com dados de saúde (descanso)
  function reportItems() {
    const items = fitness().logs.map((l) => ({ kind: 'log', date: l.date, log: l }));
    const withLog = new Set(fitness().logs.map((l) => l.date));
    Object.keys(fitness().health).forEach((d) => { if (!withLog.has(d)) items.push({ kind: 'health', date: d }); });
    return items.sort((a, b) => b.date.localeCompare(a.date) || (a.log && b.log ? b.log.treino.localeCompare(a.log.treino) : 0));
  }

  // ---------- Painel visual de saúde ----------
  const STAGES = [
    ['awake', 'Acordado', '#ff7a95'],
    ['rem', 'REM', '#b3a8ff'],
    ['light', 'Leve', '#8f86f5'],
    ['deep', 'Profundo', '#5b4ee8']
  ];
  const tile = (label, value, sub, extra = '') => `
    <div class="hl-tile ${extra}">
      <div class="hl-k">${label}</div>
      <div class="hl-v">${value}</div>
      ${sub ? `<div class="hl-sub">${sub}</div>` : ''}
    </div>`;
  const big = (n, unit) => `${esc(String(n))}${unit ? `<span class="hl-u">${unit}</span>` : ''}`;

  // Pentágono do índice de condicionamento (0–100 em cada eixo)
  function radarSvg(fi) {
    const cx = 130, cy = 128, R = 72;
    const pt = (i, r) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / FIT_AXES.length;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const poly = (r) => FIT_AXES.map((_, i) => pt(i, r).map((n) => n.toFixed(1)).join(',')).join(' ');
    const rings = [0.25, 0.5, 0.75, 1].map((f) => `<polygon class="hl-rad-ring" points="${poly(R * f)}"/>`).join('');
    const spokes = FIT_AXES.map((_, i) => { const [x, y] = pt(i, R); return `<line class="hl-rad-ring" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('');
    const vals = FIT_AXES.map(([k], i) => pt(i, (R * Math.max(0, Math.min(100, Number(fi[k]) || 0))) / 100));
    const area = `<polygon class="hl-rad-area" points="${vals.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}"/>`;
    const dots = vals.map(([x, y]) => `<circle class="hl-rad-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`).join('');
    const labels = FIT_AXES.map(([k, n], i) => {
      const [x, y] = pt(i, R + 20);
      const anchor = Math.abs(x - cx) < 4 ? 'middle' : x > cx ? 'start' : 'end';
      const short = n === 'Composição corporal' ? 'Composição' : n;
      const dy = i === 0 ? -14 : y > cy ? 4 : -4;
      return `<text class="hl-rad-lbl" x="${x.toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}">${short}</text>
        <text class="hl-rad-val" x="${x.toFixed(1)}" y="${(y + dy + 15).toFixed(1)}" text-anchor="${anchor}">${fi[k] ?? '–'}</text>`;
    }).join('');
    return `<svg viewBox="0 0 260 252" role="img" aria-label="Índice de condicionamento por área">${rings}${spokes}${area}${dots}${labels}</svg>`;
  }

  function fitnessCard(fi) {
    const axes = FIT_AXES.filter(([k]) => fi[k] != null);
    const max = Math.max(...axes.map(([k]) => fi[k]));
    const min = Math.min(...axes.map(([k]) => fi[k]));
    const names = (v) => axes.filter(([k]) => fi[k] === v).map(([, n]) => n);
    const list = (arr) => (arr.length > 1 ? `${arr.slice(0, -1).join(', ')} e ${arr[arr.length - 1]}` : arr[0]);
    const rows = axes.slice().sort((a, b) => fi[b[0]] - fi[a[0]]).map(([k, n]) => `
      <div class="hl-mrow">
        <span class="hl-leg-n">${n}</span>
        <div class="hl-mtrack"><div class="hl-mfill" style="width:${Math.max(2, fi[k])}%"></div></div>
        <span class="hl-leg-v">${fi[k]}</span>
      </div>`).join('');
    return `
      <div class="hl-title mb-2">Condicionamento físico</div>
      <div class="hl-card mb-3">
        <div class="hl-fit">
          <div class="hl-fit-score">
            <div class="hl-k">Índice geral</div>
            <div class="hl-fit-big">${fi.score ?? '–'}<span class="hl-u">/100</span></div>
            <div class="hl-sub mt-2">Mais alto: <b>${list(names(max))}</b> (${max})</div>
            ${min < max ? `<div class="hl-sub">Mais baixo: <b>${list(names(min))}</b> (${min})</div>` : ''}
          </div>
          <div class="hl-radar">${radarSvg(fi)}</div>
        </div>
        <div class="hl-mlist mt-2">${rows}</div>
      </div>`;
  }

  function weekCard(w) {
    const t = [];
    if (w.workoutMin != null) t.push(tile('Tempo de treino', big(fmtMinTxt(w.workoutMin)), 'no período'));
    if (w.hrExercise != null) t.push(tile('FC no exercício', big(w.hrExercise, ' bpm'), 'média'));
    if (w.activeMin != null) t.push(tile('Tempo ativo', big(fmtMinTxt(w.activeMin)), `≈ ${fmtMinTxt(Math.round(w.activeMin / 7))} por dia`));
    if (w.steps != null) t.push(tile('Passos', big(intBR(w.steps)), `média ${intBR(Math.round(w.steps / 7))}/dia`));
    if (w.walkSpeed != null) t.push(tile('Veloc. de caminhada', big(fmtNum(w.walkSpeed), ' km/h'), 'média'));
    if (w.watchSessions) t.push(tile('Treinos no relógio', big(w.watchSessions.count, w.watchSessions.count === 1 ? ' sessão' : ' sessões'), [w.watchSessions.min != null ? fmtMinTxt(w.watchSessions.min) : '', w.watchSessions.kcal != null ? `${intBR(w.watchSessions.kcal)} kcal` : '', 'semana dom–sáb'].filter(Boolean).join(' · ')));
    return `
      <div class="d-flex justify-content-between align-items-baseline mb-2">
        <div class="hl-title">Últimos 7 dias</div>
        <div class="hl-sub">${w.from && w.to ? `${fmtShort(w.from)} – ${fmtShort(w.to)}` : ''}</div>
      </div>
      <div class="hl-grid mb-3">${t.join('')}</div>`;
  }

  function healthPanel(date) {
    const h = fitness().health[date];
    if (!h) return '';
    let html = '';

    // Destaques
    const tops = [];
    if (h.sleepReal != null) tops.push(tile(h.naps && h.naps.length ? 'Sono real (noite)' : 'Sono real', big(fmtMinTxt(h.sleepReal)), [h.sleepStart && h.sleepEnd ? `${esc(h.sleepStart)} → ${esc(h.sleepEnd)}` : '', h.sleepRealTotal != null ? `${fmtMinTxt(h.sleepRealTotal)} com cochilos` : ''].filter(Boolean).join(' · ')));
    if (h.sleepScore != null) tops.push(tile('Pontuação de sono', big(h.sleepScore, '/100'), h.efficiency != null ? `rendimento ${fmtNum(h.efficiency)}%` : ''));
    if (h.energyScore != null) tops.push(tile('Energia', big(h.energyScore, '/100'), 'pontuação do dia'));
    if (h.steps != null) tops.push(tile('Passos', big(Number(h.steps).toLocaleString('pt-BR')), [h.km != null ? `${fmtNum(h.km)} km` : '', h.kcal != null ? `${fmtNum(h.kcal)} kcal` : '', h.floors != null ? `${h.floors} andares` : ''].filter(Boolean).join(' · ')));
    if (tops.length) html += `<div class="hl-grid mb-3">${tops.join('')}</div>`;

    // Atividade do dia
    const act = [];
    if (h.kcalTotal != null) act.push(tile('Gasto total', big(intBR(h.kcalTotal), ' kcal'), 'calorias do dia'));
    if (h.exerciseKcal != null) act.push(tile('Exercício', big(intBR(h.exerciseKcal), ' kcal'), 'calorias do exercício'));
    if (h.activeMin != null) act.push(tile('Tempo em atividade', big(fmtMinTxt(h.activeMin)), h.activeHours != null ? `${h.activeHours} h com movimento` : ''));
    if (h.peakHour) act.push(tile('Período mais ativo', big(esc(h.peakHour)), 'passos e calorias'));
    if (act.length || (h.walks || []).length) {
      html += `<div class="hl-title mb-2">Atividade do dia</div>`;
      if (act.length) html += `<div class="hl-grid mb-2">${act.join('')}</div>`;
      (h.walks || []).forEach((w) => {
        html += `
          <div class="tr-exrow d-flex align-items-center gap-2 mb-2">
            <i class="bi bi-person-walking" style="color:#34d399"></i>
            <div class="tr-exname me-auto">Caminhada automática</div>
            <div class="tr-exvol">${esc(walkTxt(w))}</div>
          </div>`;
      });
      html += '<div class="mb-3"></div>';
    }


    // Fases do sono
    const st = STAGES.filter(([k]) => h[k] != null);
    if (st.length) {
      const total = st.reduce((n, [k]) => n + Number(h[k]), 0) || 1;
      const segs = STAGES.slice().reverse().filter(([k]) => h[k] != null)
        .map(([k, name, c]) => `<div class="hl-seg" style="flex:${h[k]};background:${c}" title="${name}: ${fmtMinTxt(h[k])} (${Math.round((h[k] / total) * 100)}%)"></div>`).join('');
      html += `
        <div class="hl-card mb-3">
          <div class="d-flex justify-content-between align-items-baseline mb-2">
            <div class="hl-title">Fases do sono</div>
            <div class="hl-sub">${h.sleepTotal != null ? `${fmtMinTxt(h.sleepTotal)} no total` : ''}${h.latency != null ? ` · latência ${fmtMinTxt(h.latency)}` : ''}</div>
          </div>
          <div class="hl-bar">${segs}</div>
          <div class="hl-legend">
            ${STAGES.slice().reverse().filter(([k]) => h[k] != null).map(([k, name, c]) => `
              <div class="hl-leg"><span class="hl-dot" style="background:${c}"></span><span class="hl-leg-n">${name}</span><span class="hl-leg-v">${fmtMinTxt(h[k])}</span><span class="hl-leg-p">${Math.round((h[k] / total) * 100)}%</span></div>`).join('')}
          </div>
        </div>`;
    }

    // Cochilos
    if ((h.naps || []).length) {
      html += '<div class="hl-title mb-2">Cochilos</div>';
      h.naps.forEach((n) => {
        html += `
          <div class="tr-exrow mb-2">
            <div class="d-flex align-items-center gap-2">
              <i class="bi bi-moon" style="color:#b3a8ff"></i>
              <div class="tr-exname me-auto">${esc(n.start)} – ${esc(n.end)}</div>
              <div class="tr-exvol">${fmtMinTxt(n.min)}</div>
            </div>
            <div class="tr-sets-chips">${[['Profundo', n.deep], ['REM', n.rem], ['Leve', n.light], ['Acordado', n.awake]].filter(([, v]) => v != null).map(([k, v]) => `<span class="tr-setchip">${k} ${fmtMinTxt(v)}</span>`).join('')}${n.spo2Avg != null ? `<span class="tr-setchip">O₂ ${n.spo2Avg}%</span>` : ''}${n.hr != null ? `<span class="tr-setchip">FC ${n.hr} bpm</span>` : ''}</div>
          </div>`;
      });
      html += '<div class="mb-3"></div>';
    }

    // Sinais durante o sono
    const vit = [];
    if (h.spo2Avg != null) vit.push(tile('Oxigênio no sono', big(fmtNum(h.spo2Avg), '%'), h.spo2Below90 != null ? `${fmtNum(h.spo2Below90)} min abaixo de 90%` : '', h.spo2Below90 > 0 ? 'hl-warn' : ''));
    if (h.hrSleep != null) vit.push(tile('Frequência cardíaca', big(fmtNum(h.hrSleep), ' bpm'), 'média no sono'));
    if (h.respRate != null) vit.push(tile('Respiração', big(fmtNum(h.respRate), '/min'), 'média no sono'));
    if (h.skinTemp != null) vit.push(tile('Temperatura da pele', big(`${h.skinTemp > 0 ? '+' : ''}${fmtNum(h.skinTemp)}`, ' °C'), 'vs. referência'));
    if (h.vitalsOut != null) vit.push(tile('Sinais vitais', big(h.vitalsOut ? `${h.vitalsOut} fora` : 'Normais'), h.vitalsOut ? `do intervalo${h.vitalsOutWhich ? ` · ${esc(h.vitalsOutWhich)}` : ''}` : 'todos no intervalo', h.vitalsOut ? 'hl-warn' : ''));
    if (h.hrv != null) vit.push(tile('VFC', big(fmtNum(h.hrv), ' ms'), 'variação da FC no sono'));
    if (h.hrRest != null) vit.push(tile('FC em repouso', big(fmtNum(h.hrRest), ' bpm'), ''));
    if (vit.length) html += `<div class="hl-title mb-2">Durante o sono</div><div class="hl-grid mb-3">${vit.join('')}</div>`;

    // Composição corporal
    if (h.weight != null || h.fatPct != null) {
      const comp = [];
      if (h.weight != null) comp.push(tile('Peso', big(fmtNum(h.weight), ' kg'), h.compositionTime ? `medido às ${esc(h.compositionTime)}` : ''));
      if (h.fatPct != null) comp.push(tile('Gordura corporal', big(fmtNum(h.fatPct), '%'), h.fatMass != null ? `${fmtNum(h.fatMass)} kg` : ''));
      if (h.muscle != null) comp.push(tile('Músculo esquelético', big(fmtNum(h.muscle), ' kg'), ''));
      if (h.bodyWater != null) comp.push(tile('Água corporal', big(fmtNum(h.bodyWater), ' kg'), ''));
      if (h.bmi != null) comp.push(tile('IMC', big(fmtNum(h.bmi)), ''));
      if (h.bmr != null) comp.push(tile('Metabolismo basal', big(Number(h.bmr).toLocaleString('pt-BR'), ' kcal'), 'gasto em repouso'));
      let bar = '';
      if (h.weight != null && h.fatMass != null) {
        const lean = Math.max(0, h.weight - h.fatMass);
        bar = `
          <div class="hl-bar hl-bar-thin mt-1 mb-2">
            <div class="hl-seg" style="flex:${h.fatMass};background:#f59e0b" title="Massa gorda: ${fmtNum(h.fatMass)} kg"></div>
            <div class="hl-seg" style="flex:${lean};background:#34d399" title="Massa magra: ${fmtNum(Math.round(lean * 10) / 10)} kg"></div>
          </div>
          <div class="hl-legend hl-legend-row mb-3">
            <div class="hl-leg"><span class="hl-dot" style="background:#f59e0b"></span><span class="hl-leg-n">Massa gorda</span><span class="hl-leg-v">${fmtNum(h.fatMass)} kg</span></div>
            <div class="hl-leg"><span class="hl-dot" style="background:#34d399"></span><span class="hl-leg-n">Massa magra</span><span class="hl-leg-v">${fmtNum(Math.round(lean * 10) / 10)} kg</span></div>
          </div>`;
      }
      html += `<div class="hl-title mb-2">Composição corporal</div>${bar}<div class="hl-grid mb-3">${comp.join('')}</div>`;
    }
    if (h.agesIndex != null) {
      const v = h.agesIndex, lo = 118, hi = 640;
      const pos = Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
      const lvl = agesLevel(v);
      html += `
        <div class="hl-title mb-2">Saúde metabólica</div>
        <div class="hl-card mb-3">
          <div class="d-flex justify-content-between align-items-baseline">
            <div><div class="hl-k">Índice AGEs</div><div class="hl-v">${v}<span class="hl-u">média diária</span></div></div>
            <div class="fw-semibold" style="color:${AGES_BANDS.find((b) => b[2] === lvl)[3]}">${lvl}</div>
          </div>
          <div class="hl-ages mt-3"><div class="hl-ages-mark" style="left:${pos}%"></div>
            <div class="hl-bar hl-bar-thin">${AGES_BANDS.map(([a, b, , c]) => `<div class="hl-seg" style="flex:${b - a};background:${c}"></div>`).join('')}</div>
          </div>
          <div class="d-flex justify-content-between hl-sub mt-1">${[118, 298, 330, 510, 640].map((n) => `<span>${n}</span>`).join('')}</div>
          <div class="hl-sub mt-2">Faixa adequada: 298–330. Medido pelo relógio (produtos de glicação).</div>
        </div>`;
    }
    if (h.fitnessIndex) html += fitnessCard(h.fitnessIndex);
    if (h.week) html += weekCard(h.week);
    const cons = [];
    if (waterMl(date)) cons.push(tile('Água', big(fmtNum(Math.round(waterMl(date) / 100) / 10), ' L'), 'no dia'));
    if (h.caffeineMg != null) cons.push(tile('Cafeína', big(Number(h.caffeineMg).toLocaleString('pt-BR'), ' mg'), 'no dia', h.caffeineMg > 400 ? 'hl-warn' : ''));
    if (h.taurineMg != null) cons.push(tile('Taurina', big(Number(h.taurineMg).toLocaleString('pt-BR'), ' mg'), 'no dia'));
    if (cons.length || h.supplements) html += `<div class="hl-title mb-2">Consumo do dia</div>${cons.length ? `<div class="hl-grid mb-2">${cons.join('')}</div>` : ''}${h.supplements ? `<div class="tr-chips mb-3"><div class="tr-chip"><span>Suplementos</span>${esc(h.supplements)}</div></div>` : '<div class="mb-3"></div>'}`;
    if (h.notes) html += `<div class="small text-secondary mb-3">${esc(h.notes)}</div>`;
    return html;
  }

  function healthView() {
    const dates = Object.keys(fitness().health).sort().reverse();
    if (!dates.length) return '<div class="nexus-card p-4 text-secondary">Ainda não há dados de saúde. Me mande os prints do relógio que eu registro.</div>';
    if (!healthDate || !dates.includes(healthDate)) healthDate = dates[0];
    return `
      <div class="d-flex align-items-center gap-2 mb-3">
        <select id="hlDate" class="form-select" style="max-width: 260px">
          ${dates.map((d) => `<option value="${d}" ${d === healthDate ? 'selected' : ''}>${fmtDateBR(d)} · ${weekday(d)}</option>`).join('')}
        </select>
      </div>
      ${healthPanel(healthDate)}
      <h2 class="section-title sub">Evolução</h2>
      <div class="row g-3 mb-5">
        <div class="col-12 col-lg-4"><div class="hl-card h-100"><div class="hl-title mb-2">Sono por noite (h)</div><div style="height:200px"><canvas id="hlChartSleep"></canvas></div></div></div>
        <div class="col-12 col-lg-4"><div class="hl-card h-100"><div class="hl-title mb-2">Passos por dia</div><div style="height:200px"><canvas id="hlChartSteps"></canvas></div></div></div>
        <div class="col-12 col-lg-4"><div class="hl-card h-100"><div class="hl-title mb-2">Gordura corporal (%)</div><div style="height:200px"><canvas id="hlChartFat"></canvas></div></div></div>
        <div class="col-12 col-lg-4"><div class="hl-card h-100"><div class="hl-title mb-2">Cafeína por dia (mg)</div><div style="height:200px"><canvas id="hlChartCaf"></canvas></div></div></div>
        ${Object.values(fitness().health).filter((h) => h.fitnessIndex).length >= 2 ? '<div class="col-12 col-lg-4"><div class="hl-card h-100"><div class="hl-title mb-2">Índice de condicionamento</div><div style="height:200px"><canvas id="hlChartFit"></canvas></div></div></div>' : ''}
      </div>`;
  }

  function renderHealthCharts() {
    if (typeof Chart === 'undefined') return;
    hlCharts.forEach((c) => c.destroy()); hlCharts = [];
    const H = fitness().health;
    const short = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
    const sleep = {};
    Object.entries(appState.sleepLog || {}).forEach(([d, v]) => { if (v) sleep[d] = Number(v); });
    Object.entries(H).forEach(([d, h]) => { const r = h.sleepRealTotal ?? h.sleepReal; if (r != null) sleep[d] = Math.round(r / 6) / 10; });
    const days = (obj) => Object.keys(obj).sort().slice(-14);
    const opts = (unit) => ({
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${String(c.parsed.y).replace('.', ',')}${unit}` } } },
      scales: { y: { beginAtZero: unit !== '%', grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } }, x: { grid: { display: false }, ticks: { color: '#94a3b8' } } }
    });
    const mk = (id, type, keys, vals, color, unit) => {
      const el = document.getElementById(id);
      if (!el) return;
      hlCharts.push(new Chart(el, {
        type,
        data: { labels: keys.map(short), datasets: [{ data: vals, backgroundColor: type === 'bar' ? color : color + '26', borderColor: color, borderWidth: 2, borderRadius: 4, borderSkipped: false, maxBarThickness: 28, fill: type === 'line', tension: 0.25, pointRadius: 4 }] },
        options: opts(unit)
      }));
    };
    const sk = days(sleep); mk('hlChartSleep', 'bar', sk, sk.map((d) => sleep[d]), '#8f86f5', ' h');
    const caf = {}; Object.entries(H).forEach(([d, h]) => { if (h.caffeineMg != null) caf[d] = h.caffeineMg; });
    const ck = days(caf); mk('hlChartCaf', 'bar', ck, ck.map((d) => caf[d]), '#f472b6', ' mg');
    const steps = {}; Object.entries(H).forEach(([d, h]) => { if (h.steps != null) steps[d] = h.steps; });
    fitness().logs.forEach((l) => { if (l.steps != null && steps[l.date] == null) steps[l.date] = l.steps; });
    const pk = days(steps); mk('hlChartSteps', 'bar', pk, pk.map((d) => steps[d]), '#34d399', ' passos');
    const fat = {}; Object.entries(H).forEach(([d, h]) => { if (h.fatPct != null) fat[d] = h.fatPct; });
    const fk = days(fat); mk('hlChartFat', 'line', fk, fk.map((d) => fat[d]), '#f59e0b', '%');
    const fit = {}; Object.entries(H).forEach(([d, h]) => { if (h.fitnessIndex && h.fitnessIndex.score != null) fit[d] = h.fitnessIndex.score; });
    const xk = days(fit); mk('hlChartFit', 'line', xk, xk.map((d) => fit[d]), '#7c83ff', '');
  }

  function healthCard(date) {
    const rows = healthRows(date);
    return `
      <details class="nexus-card mb-2 tr-report">
        <summary class="p-3 d-flex align-items-center gap-2">
          <div class="tr-badge tr-badge-rest"><i class="bi bi-moon-stars"></i></div>
          <div class="me-auto">
            <div class="fw-semibold">${fmtDateBR(date)} · Descanso</div>
            <div class="small text-secondary">${weekday(date)} · saúde do dia</div>
          </div>
          <i class="bi bi-chevron-down tr-report-chev"></i>
        </summary>
        <div class="px-3 pb-3">
          ${healthPanel(date) || tableHtml(rows)}
          <button type="button" class="btn btn-nexus btn-sm" data-tr="pdf-health" data-date="${esc(date)}"><i class="bi bi-filetype-pdf"></i> Baixar PDF</button>
        </div>
      </details>`;
  }

  const sortedLogs = () => [...fitness().logs].sort((a, b) => b.date.localeCompare(a.date) || b.treino.localeCompare(a.treino));

  // Relatórios: todos os registros salvos, para ver na tela ou baixar em PDF.
  // Os PDFs são montados na hora a partir dos dados, então estão sempre atualizados.
  function reportsView() {
    const logs = reportItems();
    if (!logs.length) return sheetCard() + '<div class="nexus-card p-4 text-secondary">Nenhum treino registrado ainda.</div>';
    return sheetCard() + `
      <div class="d-flex gap-2 align-items-center mb-3">
        <div class="small text-secondary me-auto">${logs.length} ${logs.length === 1 ? 'relatório' : 'relatórios'} · toque para ver</div>
        <button type="button" class="btn btn-nexus btn-sm" data-tr="pdf-all"><i class="bi bi-download"></i> Baixar todos (PDF)</button>
      </div>
      ${logs.map((it) => (it.kind === 'log' ? reportCard(it.log) : healthCard(it.date))).join('')}
      <div class="mb-5"></div>`;
  }

  const exVolume = (e) => e.sets.reduce((n, x) => n + (Number(x.reps) || 0) * (Number(x.kg) || 0), 0);
  const logVolume = (l) => l.exercises.reduce((n, e) => n + exVolume(e), 0);

  // Painel visual de um treino (usado nos relatórios)
  function treinoPanel(l) {
    const sets = l.exercises.reduce((n, e) => n + e.sets.length, 0);
    const vol = logVolume(l);
    const dur = durationMin(l);
    const tops = [];
    if (dur != null) tops.push(tile('Duração', big(fmtDur(dur)), `${esc(l.startTime)} → ${esc(l.endTime)}`));
    tops.push(tile('Volume total', big(Math.round(vol).toLocaleString('pt-BR'), ' kg'), 'repetições × carga'));
    tops.push(tile('Séries', big(sets), `${l.exercises.length} exercícios`));
    if (l.effort != null) tops.push(tile('Esforço', big(l.effort, '/10'), ''));
    let html = `<div class="hl-grid mb-3">${tops.join('')}</div>`;

    const chips = [];
    const chip = (k, v) => chips.push(`<div class="tr-chip"><span>${k}</span>${esc(v)}</div>`);
    if (l.bodyWeight != null) chip('Peso', `${fmtNum(l.bodyWeight)} kg`);
    if (l.sleepHours != null) chip('Sono', `${fmtNum(l.sleepHours)} h`);
    if (waterMl(l.date)) chip('Água', `${fmtNum(Math.round(waterMl(l.date) / 100) / 10)} L`);
    if (l.steps != null && !(fitness().health[l.date] || {}).steps) chip('Passos', Number(l.steps).toLocaleString('pt-BR'));
    if (l.cardioType || l.cardioMin != null) chip('Cardio', [l.cardioType, l.cardioMin != null ? `${fmtNum(l.cardioMin)} min` : '', l.cardioKm != null ? `${fmtNum(l.cardioKm)} km` : ''].filter(Boolean).join(' · '));
    if (l.supplements) chip('Suplementos', l.supplements);
    if (l.caffeine) chip('Cafeína', l.caffeine);
    if (l.pain) chip('Dor', l.pain);
    if (chips.length) html += `<div class="tr-chips mb-3">${chips.join('')}</div>`;

    const maxVol = Math.max(1, ...l.exercises.map(exVolume));
    html += `<div class="hl-title mb-2">Exercícios</div><div class="tr-exlist mb-3">${l.exercises.map((e) => {
      const v = exVolume(e);
      return `
        <div class="tr-exrow">
          <div class="d-flex align-items-baseline gap-2">
            <div class="tr-exname me-auto">${esc(e.name)}</div>
            <div class="tr-exvol">${v ? `${Math.round(v).toLocaleString('pt-BR')} kg` : ''}</div>
          </div>
          <div class="tr-sets-chips">${e.sets.map((x) => `<span class="tr-setchip">${x.reps ?? '–'}${x.kg != null ? ` × ${fmtNum(x.kg)} kg` : ' reps'}</span>`).join('')}</div>
          ${v ? `<div class="tr-volbar"><div style="width:${Math.max(4, (v / maxVol) * 100)}%"></div></div>` : ''}
        </div>`;
    }).join('')}</div>`;
    if (l.notes) html += `<div class="small text-secondary mb-3"><b class="text-body">Observações:</b> ${esc(l.notes)}</div>`;
    return html;
  }

  function reportCard(l) {
    const plan = fitness().plan[l.treino] || { title: '' };
    const sets = l.exercises.reduce((n, e) => n + e.sets.length, 0);
    const vol = logVolume(l);
    return `
      <details class="nexus-card mb-2 tr-report">
        <summary class="p-3 d-flex align-items-center gap-2">
          <div class="tr-badge">${esc(l.treino)}</div>
          <div class="me-auto">
            <div class="fw-semibold">${fmtDateBR(l.date)} · ${esc(plan.title)}</div>
            <div class="small text-secondary">${weekday(l.date)} · ${sets} séries${vol ? ` · ${Math.round(vol).toLocaleString('pt-BR')} kg de volume` : ''}${durationMin(l) != null ? ` · ${fmtDur(durationMin(l))}` : ''}</div>
          </div>
          <i class="bi bi-chevron-down tr-report-chev"></i>
        </summary>
        <div class="px-3 pb-3">
          ${treinoPanel(l)}
          ${healthRows(l.date).length ? `<div class="hl-title mb-2">Saúde do dia (relógio)</div>${healthPanel(l.date)}` : ''}
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-nexus btn-sm" data-tr="pdf" data-id="${esc(l.id)}"><i class="bi bi-filetype-pdf"></i> Baixar PDF</button>
            <button type="button" class="btn btn-outline-nexus btn-sm" data-tr="open" data-id="${esc(l.id)}"><i class="bi bi-pencil"></i> Editar</button>
          </div>
        </div>
      </details>`;
  }

  function allExerciseNames() {
    const names = new Set();
    fitness().logs.forEach((l) => l.exercises.forEach((e) => { if (e.name && e.sets.some((s) => s.kg != null)) names.add(e.name); }));
    return [...names].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  function exerciseOptions() {
    const names = allExerciseNames();
    if (!chartExercise || !names.includes(chartExercise)) {
      const firstOfToday = currentLog().exercises.map((e) => e.name).find((n) => names.includes(n));
      chartExercise = firstOfToday || names[0] || '';
    }
    if (!names.length) return '<option>Sem dados</option>';
    return names.map((n) => `<option ${n === chartExercise ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }

  function renderCharts() {
    if (typeof Chart === 'undefined') return;
    const logs = [...fitness().logs].sort((a, b) => a.date.localeCompare(b.date));
    const grid = { color: 'rgba(255,255,255,0.05)' };
    const base = {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { grid, ticks: { color: '#94a3b8' } }, x: { grid: { display: false }, ticks: { color: '#94a3b8' } } }
    };
    const short = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);

    const pts = [];
    logs.forEach((l) => {
      const e = l.exercises.find((x) => x.name === chartExercise);
      const kgs = e?.sets.map((s) => s.kg).filter((v) => v != null) || [];
      if (kgs.length) pts.push([short(l.date), Math.max(...kgs)]);
    });
    if (chartLoadInst) chartLoadInst.destroy();
    const c1 = document.getElementById('trChartLoad');
    if (c1) chartLoadInst = new Chart(c1, {
      type: 'line',
      data: { labels: pts.map((p) => p[0]), datasets: [{ data: pts.map((p) => p[1]), borderColor: '#7c83ff', backgroundColor: 'rgba(124,131,255,0.15)', fill: true, tension: 0.25, pointRadius: 4 }] },
      options: base
    });

    const wMap = {};
    logs.forEach((l) => { if (l.bodyWeight) wMap[l.date] = l.bodyWeight; });
    Object.entries(fitness().health).forEach(([d, h]) => { if (h && h.weight) wMap[d] = h.weight; });
    const wts = Object.keys(wMap).sort().map((d) => [short(d), wMap[d]]);
    if (chartWeightInst) chartWeightInst.destroy();
    const c2 = document.getElementById('trChartWeight');
    if (c2) chartWeightInst = new Chart(c2, {
      type: 'line',
      data: { labels: wts.map((p) => p[0]), datasets: [{ data: wts.map((p) => p[1]), borderColor: '#34d399', backgroundColor: 'rgba(52,211,153,0.12)', fill: true, tension: 0.25, pointRadius: 4 }] },
      options: base
    });

    // Volume por treino (cor por tipo de treino: superior x inferior)
    if (window.__trVolChart) window.__trVolChart.destroy();
    const c3 = document.getElementById('trChartVolume');
    const vl = logs.filter((l) => logVolume(l) > 0);
    if (c3) window.__trVolChart = new Chart(c3, {
      type: 'bar',
      data: { labels: vl.map((l) => `${short(l.date)} ${l.treino}`), datasets: [{ data: vl.map((l) => Math.round(logVolume(l))),
        backgroundColor: vl.map((l) => (['A', 'C'].includes(l.treino) ? '#7c83ff' : '#34d399')), borderRadius: 4, borderSkipped: false, maxBarThickness: 32 }] },
      options: Object.assign({}, base, { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.parsed.y.toLocaleString('pt-BR')} kg` } } } })
    });
  }

  // =========================================================================
  // EVENTOS
  // =========================================================================
  function setupEvents() {
    const pane = document.getElementById('tab-treino');
    if (!pane) return;

    pane.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.id === 'trDate') { curDate = t.value || today(); picked = false; draft = null; render(); }
      else if (t.id === 'trTreino') { curTreino = t.value; picked = true; draft = null; render(); }
      else if (t.id === 'trChartExercise') { chartExercise = t.value; renderCharts(); }
      else if (t.id === 'hlDate') { healthDate = t.value; render(); }
    });

    pane.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset.hfield) {
        const f = fitness();
        const d = currentLog().date;
        f.health[d] = Object.assign({}, f.health[d] || {}, { [t.dataset.hfield]: parseNum(t.value) });
        clearTimeout(saveTimer);
        setSaved(false);
        saveTimer = setTimeout(() => { saveState({ render: false }); setSaved(true); }, 500);
        return;
      }
      if (t.dataset.field) {
        const log = touch();
        const f = t.dataset.field;
        if (f === 'waterL') {
          const l = parseNum(t.value);
          appState.hydration = appState.hydration || {};
          appState.hydration[log.date] = l == null ? 0 : Math.round(l * 1000);
          if (typeof updateHydrationUI === 'function') { try { updateHydrationUI(); } catch {} }
          return;
        }
        log[f] = ['bodyWeight', 'sleepHours', 'effort', 'cardioMin', 'cardioKm', 'steps'].includes(f) ? parseNum(t.value) : t.value;
        if (f === 'startTime' || f === 'endTime') { const d = document.getElementById('trDuration'); if (d) d.textContent = fmtDur(durationMin(log)); }
        if (f === 'sleepHours' && log.sleepHours != null) { appState.sleepLog = appState.sleepLog || {}; appState.sleepLog[log.date] = log.sleepHours; }
        return;
      }
      const card = t.closest('.tr-ex');
      if (!card) return;
      const log = touch();
      const e = log.exercises[Number(card.dataset.ex)];
      if (!e) return;
      if (t.dataset.exfield === 'name') e.name = t.value;
      if (t.dataset.setfield) {
        const s = e.sets[Number(t.closest('.tr-set').dataset.set)];
        if (s) s[t.dataset.setfield] = parseNum(t.value);
      }
    });

    pane.addEventListener('click', async (ev) => {
      const btn = ev.target.closest('[data-tr]');
      if (!btn) return;
      const action = btn.dataset.tr;
      const card = btn.closest('.tr-ex');
      const idx = card ? Number(card.dataset.ex) : -1;

      if (action === 'view') {
        view = btn.dataset.v; render(); window.scrollTo({ top: 0 });
      } else if (action === 'sheet-save') {
        const v = (document.getElementById('trSheetUrl')?.value || '').trim();
        if (v && !/^https:\/\/docs\.google\.com\/spreadsheets\//.test(v)) { toast('Esse não parece um link de planilha do Google.', 'error'); return; }
        fitness().sheetCsvUrl = v;
        await saveState({ render: false });
        render();
        toast(v ? 'Link salvo' : 'Planilha desconectada', 'success');
        if (v) syncSheet({ manual: true });
      } else if (action === 'sheet-sync') {
        syncSheet({ manual: true });
      } else if (action === 'now') {
        const log = touch();
        log[btn.dataset.f] = nowHHMM();
        render();
      } else if (action === 'pdf-health') {
        exportHealthPdf(btn.dataset.date);
      } else if (action === 'pdf-all') {
        exportAllPdf();
      } else if (action === 'rest') {
        const e = currentLog().exercises[idx];
        startRest(Number(e?.rest) || 90, e?.name || '');
      } else if (action === 'add-set') {
        const e = touch().exercises[idx];
        const last = e.sets[e.sets.length - 1];
        e.sets.push({ reps: last?.reps ?? null, kg: last?.kg ?? null });
        render();
      } else if (action === 'del-set') {
        const e = touch().exercises[idx];
        e.sets.pop();
        render();
      } else if (action === 'del-ex') {
        const e = currentLog().exercises[idx];
        const ok = window.uiConfirm ? await uiConfirm(`Remover "${e?.name}" deste registro?`) : confirm('Remover exercício?');
        if (!ok) return;
        touch().exercises.splice(idx, 1);
        render();
      } else if (action === 'add-ex') {
        const name = window.uiPrompt ? await uiPrompt('Nome do exercício', { placeholder: 'Ex.: Tríceps na polia' }) : prompt('Nome do exercício');
        if (!name) return;
        touch().exercises.push({ name: String(name).trim(), rest: 60, sets: [{ reps: null, kg: null }, { reps: null, kg: null }, { reps: null, kg: null }] });
        render();
      } else if (action === 'delete') {
        const log = findLog(curDate, curTreino);
        if (!log) return;
        const ok = window.uiConfirm ? await uiConfirm(`Excluir o registro de ${fmtDateBR(log.date)} (Treino ${log.treino})? Isso não pode ser desfeito.`) : confirm('Excluir registro?');
        if (!ok) return;
        fitness().logs = fitness().logs.filter((l) => l !== log);
        await saveState({ render: false });
        draft = null; render();
        toast('Registro excluído');
      } else if (action === 'open') {
        const log = fitness().logs.find((l) => l.id === btn.dataset.id);
        if (!log) return;
        curDate = log.date; curTreino = log.treino; picked = true; draft = null; view = 'registrar';
        render(); window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (action === 'pdf') {
        const log = btn.dataset.id ? fitness().logs.find((l) => l.id === btn.dataset.id) : findLog(curDate, curTreino);
        if (log) exportPdf(log);
      }
    });

    document.addEventListener('shown.bs.tab', (e) => {
      if (e.target?.getAttribute('data-bs-target') === '#tab-treino') { render(); syncSheet(); }
    });
  }

  // =========================================================================
  // TIMER DE DESCANSO
  // =========================================================================
  let restEnd = 0, restInterval = null, restLabel = '';

  function ensureRestBar() {
    let bar = document.getElementById('trRestBar');
    if (bar) return bar;
    bar = document.createElement('div');
    bar.id = 'trRestBar';
    bar.className = 'tr-rest-bar';
    bar.innerHTML = `
      <i class="bi bi-stopwatch"></i>
      <div class="tr-rest-info"><div class="tr-rest-time" id="trRestTime">0:00</div><div class="tr-rest-label" id="trRestLabel"></div></div>
      <button type="button" class="btn btn-outline-nexus btn-sm" id="trRestPlus">+15s</button>
      <button type="button" class="btn btn-outline-nexus btn-sm" id="trRestStop"><i class="bi bi-x-lg"></i></button>`;
    document.body.appendChild(bar);
    bar.querySelector('#trRestPlus').addEventListener('click', () => { restEnd += 15000; tickRest(); });
    bar.querySelector('#trRestStop').addEventListener('click', stopRest);
    return bar;
  }

  function startRest(seconds, name) {
    const bar = ensureRestBar();
    restEnd = Date.now() + seconds * 1000;
    restLabel = name ? `Descanso · ${name}` : 'Descanso';
    document.getElementById('trRestLabel').textContent = restLabel;
    const nav = document.getElementById('mobileBottomNav');
    bar.style.bottom = nav && nav.offsetHeight && getComputedStyle(nav).display !== 'none' ? `${nav.offsetHeight + 10}px` : '16px';
    bar.classList.add('show');
    clearInterval(restInterval);
    restInterval = setInterval(tickRest, 250);
    tickRest();
    unlockAudio();
  }

  function tickRest() {
    const left = Math.max(0, Math.round((restEnd - Date.now()) / 1000));
    const el = document.getElementById('trRestTime');
    if (el) el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (left <= 0 && restInterval) {
      clearInterval(restInterval); restInterval = null;
      haptic([300, 150, 300, 150, 300]);
      beep();
      toast('Descanso acabou! Bora para a próxima série 💪', 'success');
      setTimeout(() => document.getElementById('trRestBar')?.classList.remove('show'), 2500);
    }
  }

  function stopRest() {
    clearInterval(restInterval); restInterval = null;
    document.getElementById('trRestBar')?.classList.remove('show');
  }

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && restInterval) tickRest(); });

  let audioCtx = null;
  function unlockAudio() {
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch {}
  }
  function beep() {
    try {
      unlockAudio();
      [0, 0.35, 0.7].forEach((t) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = 880; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.3, audioCtx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.25);
        o.connect(g).connect(audioCtx.destination);
        o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.3);
      });
    } catch {}
  }

  // =========================================================================
  // PDF
  // =========================================================================
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Falha ao carregar ' + src));
      document.head.appendChild(s);
    });
  }

  async function ensurePdfLibs() {
    if (!window.jspdf) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    const probe = new window.jspdf.jsPDF();
    if (typeof probe.autoTable !== 'function') await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  }

  const joinUnique = (arr, suffix = '') => {
    const vals = arr.filter((v) => v != null && v !== '');
    if (!vals.length) return '–';
    return new Set(vals).size === 1 ? `${fmtNum(vals[0])}${suffix}` : vals.map(fmtNum).join(' / ') + suffix;
  };

  // Desenha um registro na página atual do documento
  function drawLog(doc, log) {
    const plan = fitness().plan[log.treino] || { title: '' };
    const left = 18;

    doc.setTextColor(0);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(17);
    doc.text(`Registro de treino – ${fmtDateBR(log.date)}`, left, 22);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90);
    doc.text(`Treino ${log.treino} – ${plan.title} · ${weekday(log.date)}`, left, 29);
    doc.setTextColor(0);

    const info = logInfo(log);

    const tableStyle = { font: 'helvetica', fontSize: 10, cellPadding: 2.4, lineColor: [181, 181, 181], lineWidth: 0.2, textColor: 20 };
    let y = 35;
    if (info.length) {
      doc.autoTable({ startY: y, body: info, theme: 'grid', styles: tableStyle, margin: { left, right: left },
        columnStyles: { 0: { fontStyle: 'bold', fillColor: [239, 239, 239], cellWidth: 55 } } });
      y = doc.lastAutoTable.finalY + 8;
    }
    y = drawHealth(doc, log.date, y, tableStyle);

    doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
    doc.text('Exercícios', left, y); y += 3;
    const rows = log.exercises.map((e) => [
      e.name, String(e.sets.length), joinUnique(e.sets.map((s) => s.reps)),
      joinUnique(e.sets.map((s) => s.kg), ' kg'), e.rest ? fmtRest(Number(e.rest)).replace(/^(\d+):00$/, '$1 min') : '–'
    ]);
    doc.autoTable({
      startY: y, head: [['Exercício', 'Séries', 'Reps', 'Carga', 'Descanso']], body: rows, theme: 'grid',
      styles: tableStyle, margin: { left, right: left },
      headStyles: { fillColor: [227, 227, 227], textColor: 20, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [247, 247, 247] },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' } }
    });
    y = doc.lastAutoTable.finalY + 8;

    if (log.notes) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
      doc.text('Observações', left, y); y += 6;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      doc.text(doc.splitTextToSize(log.notes, 210 - left * 2), left, y);
    }

    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(140);
    doc.text('Gerado pelo Nexus', left, 287);
  }

  function drawHealth(doc, date, y, tableStyle) {
    const rows = healthRows(date);
    if (!rows.length) return y;
    const left = 18;
    doc.setTextColor(0);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
    doc.text('Saúde do dia (relógio)', left, y); y += 3;
    doc.autoTable({ startY: y, body: rows, theme: 'grid', styles: tableStyle, margin: { left, right: left },
      columnStyles: { 0: { fontStyle: 'bold', fillColor: [239, 239, 239], cellWidth: 55 } } });
    return doc.lastAutoTable.finalY + 8;
  }

  // Página de um dia sem treino (só saúde)
  function drawHealthDay(doc, date) {
    const left = 18;
    doc.setTextColor(0);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(17);
    doc.text(`Registro do dia – ${fmtDateBR(date)}`, left, 22);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90);
    doc.text(`Dia de descanso · ${weekday(date)}`, left, 29);
    const tableStyle = { font: 'helvetica', fontSize: 10, cellPadding: 2.4, lineColor: [181, 181, 181], lineWidth: 0.2, textColor: 20 };
    const water = waterMl(date);
    let y = 35;
    if (water) {
      doc.autoTable({ startY: y, body: [['Água no dia', `${fmtNum(Math.round(water / 100) / 10)} L`]], theme: 'grid', styles: tableStyle, margin: { left, right: left },
        columnStyles: { 0: { fontStyle: 'bold', fillColor: [239, 239, 239], cellWidth: 55 } } });
      y = doc.lastAutoTable.finalY + 8;
    }
    drawHealth(doc, date, y, tableStyle);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(140);
    doc.text('Gerado pelo Nexus', left, 287);
  }

  async function exportHealthPdf(date) {
    try {
      toast('Gerando PDF…');
      await ensurePdfLibs();
      const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
      drawHealthDay(doc, date);
      doc.save(`Saude ${date}.pdf`);
    } catch (e) {
      console.error(e);
      toast('Não consegui gerar o PDF. Confira a internet e tente de novo.', 'error');
    }
  }

  async function exportPdf(log) {
    try {
      toast('Gerando PDF…');
      await ensurePdfLibs();
      const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
      drawLog(doc, log);
      doc.save(`Treino ${log.date} - Treino ${log.treino}.pdf`);
    } catch (e) {
      console.error(e);
      toast('Não consegui gerar o PDF. Confira a internet e tente de novo.', 'error');
    }
  }

  // Todos os registros num PDF só, um por página, do mais antigo para o mais novo
  async function exportAllPdf() {
    const logs = reportItems().reverse();
    if (!logs.length) return;
    try {
      toast(`Gerando PDF com ${logs.length} ${logs.length === 1 ? 'dia' : 'dias'}…`);
      await ensurePdfLibs();
      const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
      logs.forEach((it, i) => { if (i) doc.addPage(); if (it.kind === 'log') drawLog(doc, it.log); else drawHealthDay(doc, it.date); });
      doc.save(`Registros ${logs[0].date} a ${logs[logs.length - 1].date}.pdf`);
    } catch (e) {
      console.error(e);
      toast('Não consegui gerar o PDF. Confira a internet e tente de novo.', 'error');
    }
  }

  // =========================================================================
  // PLANILHA DO CLAUDE
  // O Claude escreve entradas numa planilha do Google ("Nexus – Entradas do Claude").
  // A planilha é publicada como CSV e o link fica salvo em appState.fitness.sheetCsvUrl.
  // Cada linha: ID | Data | Tipo | Dados (JSON) | Observação.
  // Tipos: agua {ml}, sono {h}, treino {treino, campos..., exercises?}.
  // Todas as entradas "definem" valores (não somam), então aplicar de novo não estraga nada.
  // =========================================================================
  let lastSyncAt = 0, syncing = false, lastSyncMsg = '';

  function sheetCard() {
    const url = fitness().sheetCsvUrl || '';
    return `
      <details class="nexus-card mb-3 tr-report" ${url ? '' : 'open'}>
        <summary class="p-3 d-flex align-items-center gap-2">
          <div class="me-auto">
            <div class="fw-semibold"><i class="bi bi-table"></i> Planilha do Claude</div>
            <div class="small text-secondary" id="trSheetStatus">${url ? esc(lastSyncMsg || 'Conectada') : 'Não conectada'}</div>
          </div>
          <i class="bi bi-chevron-down tr-report-chev"></i>
        </summary>
        <div class="px-3 pb-3">
          <label class="form-label small mb-1" for="trSheetUrl">Link CSV publicado da planilha</label>
          <input id="trSheetUrl" class="form-control form-control-sm mb-2" value="${esc(url)}" placeholder="https://docs.google.com/spreadsheets/d/e/…/pub?…output=csv">
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-outline-nexus btn-sm" data-tr="sheet-save">Salvar link</button>
            <button type="button" class="btn btn-nexus btn-sm" data-tr="sheet-sync" ${url ? '' : 'disabled'}><i class="bi bi-arrow-repeat"></i> Sincronizar agora</button>
          </div>
        </div>
      </details>`;
  }

  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim() !== ''));
  }

  function normDate(d) {
    d = String(d || '').trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return null;
  }

  const opKey = (id) => String(id).replace(/[.#$/[\]]/g, '_');
  const LOG_FIELDS = ['bodyWeight', 'sleepHours', 'effort', 'pain', 'supplements', 'caffeine', 'steps', 'notes', 'startTime', 'endTime', 'cardioType', 'cardioMin', 'cardioKm'];

  function applyOp(date, tipo, data) {
    tipo = String(tipo || '').trim().toLowerCase();
    if (tipo === 'agua' || tipo === 'água') {
      appState.hydration = appState.hydration || {};
      appState.hydration[date] = Math.max(0, Math.round(Number(data.ml) || 0));
      return true;
    }
    if (tipo === 'saude' || tipo === 'saúde') {
      const f = fitness();
      f.health[date] = Object.assign({}, f.health[date] || {}, data);
      const real = data.sleepRealTotal ?? data.sleepReal;
      if (real != null) { appState.sleepLog = appState.sleepLog || {}; appState.sleepLog[date] = Math.round(real / 6) / 10; }
      return true;
    }
    if (tipo === 'plano') {
      // Troca/ajusta um exercício do plano: {treino, from, to, sets?, reps?, rest?}
      const t = String(data.treino || '').toUpperCase();
      const p = fitness().plan[t];
      if (!p || !data.from) return false;
      const ex = p.exercises.find((e) => String(e.name).toLowerCase() === String(data.from).toLowerCase());
      if (!ex) return false;
      if (data.to) ex.name = data.to;
      ['sets', 'reps', 'rest'].forEach((k) => { if (data[k] != null) ex[k] = data[k]; });
      return true;
    }
    if (tipo === 'sono') {
      const h = Number(data.h);
      if (isNaN(h)) return false;
      appState.sleepLog = appState.sleepLog || {};
      appState.sleepLog[date] = h;
      fitness().logs.filter((l) => l.date === date).forEach((l) => { l.sleepHours = h; });
      return true;
    }
    if (tipo === 'treino') {
      const t = String(data.treino || '').toUpperCase();
      if (!['A', 'B', 'C', 'D'].includes(t)) return false;
      let log = findLog(date, t);
      if (!log) {
        // Sem lista de exercícios na entrada, o registro nasce com os exercícios do plano
        log = buildDraft(date, t);
        fitness().logs.push(log);
      }
      LOG_FIELDS.forEach((k) => { if (k in data) log[k] = data[k]; });
      if (Array.isArray(data.exercises)) {
        log.exercises = data.exercises.map((e) => ({
          name: String(e.name || ''), rest: Number(e.rest) || 60,
          sets: Array.isArray(e.sets) ? e.sets.map((x) => ({ reps: x.reps ?? null, kg: x.kg ?? null })) : []
        }));
      }
      if (log.sleepHours != null) { appState.sleepLog = appState.sleepLog || {}; appState.sleepLog[date] = log.sleepHours; }
      log.updatedAt = Date.now();
      if (draft && draft.date === date && draft.treino === t) draft = null;
      return true;
    }
    return false;
  }

  function setSheetStatus(msg) {
    lastSyncMsg = msg;
    const el = document.getElementById('trSheetStatus');
    if (el) el.textContent = msg;
  }

  async function syncSheet({ manual = false } = {}) {
    const url = fitness().sheetCsvUrl;
    if (!url || syncing) return;
    if (!window.NexusCloud || !NexusCloud.isSignedIn()) return;
    if (!manual && Date.now() - lastSyncAt < 60000) return;
    syncing = true; lastSyncAt = Date.now();
    try {
      const res = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const rows = parseCsv(await res.text());
      const applied = fitness().appliedOps;
      let count = 0, bad = 0;
      rows.slice(1).forEach(([id, date, tipo, dados]) => {
        if (!id || applied[opKey(id)]) return;
        const d = normDate(date);
        let data = {};
        try { data = dados ? JSON.parse(dados) : {}; } catch { bad++; return; }
        if (d && applyOp(d, tipo, data)) { applied[opKey(id)] = Date.now(); count++; } else bad++;
      });
      const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      setSheetStatus(`Sincronizada às ${hora}${count ? ` · ${count} nova(s)` : ''}${bad ? ` · ${bad} com erro` : ''}`);
      if (count) {
        await saveState({ render: false });
        if (typeof updateHydrationUI === 'function') { try { updateHydrationUI(); } catch {} }
        const pane = document.getElementById('tab-treino');
        if (pane && pane.classList.contains('active') && !pane.contains(document.activeElement)) render();
        toast(`${count} ${count === 1 ? 'entrada do Claude aplicada' : 'entradas do Claude aplicadas'}`, 'success');
      } else if (manual) toast('Nada novo na planilha');
    } catch (e) {
      console.warn('[treino] planilha:', e);
      setSheetStatus('Não consegui ler a planilha. Confira o link.');
      if (manual) toast('Não consegui ler a planilha. Confira o link e a internet.', 'error');
    } finally { syncing = false; }
  }

  // =========================================================================
  // INÍCIO
  // =========================================================================
  window.addEventListener('DOMContentLoaded', () => {
    setupLongPress();
    setupEvents();
    applyVisibility();
  });
  // Só depois do login e dos dados da nuvem carregados
  document.addEventListener('nexus:ready', () => syncSheet());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncSheet(); });

  window.NexusTreino = { render, toggleVisibility, exportPdf, exportAllPdf, startRest, syncSheet };
})();
