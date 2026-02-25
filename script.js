// Core app
let transactions = JSON.parse(localStorage.getItem("transactions")) || [];

// normalize
transactions.forEach(t => {
  if (!t) return;
  if (t.amount !== undefined) t.amount = Number(t.amount);
  if (!t.timestamp) t.timestamp = new Date().toISOString();
});

// budgets storage and AI model placeholders
let budgets = JSON.parse(localStorage.getItem('budgets')) || {};
let aiModel = null;
let aiPrediction = null;
let currentLang = 'ru';
let lastDeleted = null; // {tx, index}
let undoTimer = null;

// Centralized translations used across UI and alerts
const TRANSLATIONS = {
  ru: {
    balance: 'Баланс', addOperation: 'Операция қосу', addBtn: 'Добавить',
    exportCsv: '📤 Export CSV', exportJson: '📤 Export JSON', saveBudgets: 'Сохранить бюджеты', trainAi: 'Обучить модель', genDemo: 'Сгенерировать демо-данные', clearDemo: 'Очистить демо-данные', labelMerge: 'Merge', labelReplace: 'Replace',
    tabs: { transactions: 'Транзакции', charts: 'Диаграммы', settings: 'Настройки' }, title: '💰 Money Tracker',
    amountPlaceholder: 'Сумма', typeIncome: 'Доход', typeExpense: 'Расход', history: 'История', budgetsTitle: 'Бюджеты по категориям', recommendationsTitle: 'Рекомендации ИИ', undoLabel: 'Отменить', deletedMsg: 'Удалено',
    enterValidAmount: 'Введите корректную сумму', confirmDelete: 'Удалить операцию', confirmGenerateDemo: 'Сгенерировать демонстрационные данные (заменит текущие транзакции)?', demoCreated: 'Демо-данные созданы', confirmClearDemo: 'Удалить все транзакции и демо-данные?', clearedAll: 'Все транзакции удалены. (Резервная копия хранится в localStorage.transactions_backup)', importSelectFile: 'Выберите файл для импорта', importedCount: 'Импортировано записей:', insufficientData: 'Статус: недостаточно данных (нужно ≥3 месяцев)'
  },
  kz: {
    balance: 'Баланс', addOperation: 'Операция қосу', addBtn: 'Қосу',
    exportCsv: '📤 Export CSV', exportJson: '📤 Export JSON', saveBudgets: 'Бюджет сақт.', trainAi: 'Оқыту', genDemo: 'Демо деректер', clearDemo: 'Тазалау', labelMerge: 'Merge', labelReplace: 'Replace',
    tabs: { transactions: 'Транзакциялар', charts: 'Диаграммалар', settings: 'Баптаулар' }, title: '💰 Money Tracker',
    amountPlaceholder: 'Сома', typeIncome: 'Түсім', typeExpense: 'Шығын', history: 'Тарих', budgetsTitle: 'Категориялар бойынша бюджет', recommendationsTitle: 'ИИ ұсыныстары', undoLabel: 'Болдырмау', deletedMsg: 'Жойылды',
    enterValidAmount: 'Дұрыс соманы енгізіңіз', confirmDelete: 'Операцияны жою', confirmGenerateDemo: 'Демо деректерді құру (қазіргі транзакцияларды ауыстырады)?', demoCreated: 'Демо деректер жасалды', confirmClearDemo: 'Барлық транзакциялар мен демоны жою?', clearedAll: 'Барлық транзакциялар жойылды. (Сақтық көшірме localStorage.transactions_backup-та)', importSelectFile: 'Файл таңдаңыз', importedCount: 'Импортталған жазбалар:', insufficientData: 'Кемінде 3 ай болу қажет'
  },
  en: {
    balance: 'Balance', addOperation: 'Add Transaction', addBtn: 'Add',
    exportCsv: '📤 Export CSV', exportJson: '📤 Export JSON', saveBudgets: 'Save budgets', trainAi: 'Train model', genDemo: 'Generate demo', clearDemo: 'Clear demo', labelMerge: 'Merge', labelReplace: 'Replace',
    tabs: { transactions: 'Transactions', charts: 'Charts', settings: 'Settings' }, title: '💰 Money Tracker',
    amountPlaceholder: 'Amount', typeIncome: 'Income', typeExpense: 'Expense', history: 'History', budgetsTitle: 'Budgets by category', recommendationsTitle: 'AI recommendations', undoLabel: 'Undo', deletedMsg: 'Deleted',
    enterValidAmount: 'Enter a valid amount', confirmDelete: 'Delete transaction', confirmGenerateDemo: 'Generate demo data (will replace current transactions)?', demoCreated: 'Demo data created', confirmClearDemo: 'Delete all transactions and demo data?', clearedAll: 'All transactions deleted. (Backup is in localStorage.transactions_backup)', importSelectFile: 'Select a file to import', importedCount: 'Imported records:', insufficientData: 'Need at least 3 months of data'
  }
};

function t(key){ try{ return (TRANSLATIONS[currentLang] && TRANSLATIONS[currentLang][key]) || (TRANSLATIONS['ru'] && TRANSLATIONS['ru'][key]) || key; }catch(e){ return key; } }

// Non-blocking toast notifications
function showToast(message, type='info', duration=4000){
  try{
    const container = document.getElementById('toasts');
    if (!container){ console.warn('Toast container missing:', message); return; }
    const node = document.createElement('div');
    node.className = 'toast ' + (type || 'info');
    node.textContent = message;
    container.appendChild(node);
    // animate in
    requestAnimationFrame(()=> node.classList.add('visible'));
    // remove after duration
    setTimeout(()=>{
      try{ node.classList.remove('visible'); setTimeout(()=>{ node.remove(); }, 260); }catch(e){}
    }, duration || 4000);
  }catch(e){ console.error('showToast error', e); }
}

const balanceEl = () => document.getElementById("balance");
const historyEl = () => document.getElementById("history");

function addTransaction() {
  const addBtn = document.getElementById('addBtn');
  if (addBtn) addBtn.disabled = true;
  try {
    const amount = parseFloat(document.getElementById("amount").value);
    const type = document.getElementById("type").value;
    const categoryEl = document.getElementById("category");
    const category = (type === 'income') ? 'Доход' : (categoryEl ? categoryEl.value : 'Другое');

    if (isNaN(amount) || amount <= 0) {
      showToast(t('enterValidAmount'), 'error');
      return;
    }

    const transaction = { amount, type, category, timestamp: new Date().toISOString() };
    transactions.push(transaction);
    saveToStorage();
    updateUI();
    try{ updateBudgetsList(); }catch(e){}
    clearInputs();
    // focus the amount input for quick next entry
    const amountInput = document.getElementById('amount'); if (amountInput){ amountInput.focus(); amountInput.select(); }
  } finally {
    if (addBtn) addBtn.disabled = false;
  }
}

function saveToStorage() { localStorage.setItem("transactions", JSON.stringify(transactions)); }
function clearInputs() { document.getElementById("amount").value = ""; }

/* ===== Languages ===== */
function setLang(lang){
  if (!lang) return;
  currentLang = lang;
  const tObj = TRANSLATIONS[lang] || TRANSLATIONS['ru'];
  try{ const bt = document.getElementById('balanceText'); if (bt) bt.textContent = tObj.balance; }catch(e){}
  try{ const ao = document.getElementById('addOperationText'); if (ao) ao.textContent = tObj.addOperation; }catch(e){}
  try{ const ab = document.getElementById('addBtn'); if (ab) ab.textContent = tObj.addBtn; }catch(e){}
  try{ const exCsv = document.getElementById('exportCsvBtn'); if (exCsv) exCsv.textContent = tObj.exportCsv; }catch(e){}
  try{ const exJson = document.getElementById('exportJsonBtn'); if (exJson) exJson.textContent = tObj.exportJson; }catch(e){}
  try{ const sb = document.getElementById('saveBudgetsBtn'); if (sb) sb.textContent = tObj.saveBudgets; }catch(e){}
  try{ const tr = document.getElementById('trainAiBtn'); if (tr) tr.textContent = tObj.trainAi; }catch(e){}
  try{ const gd = document.getElementById('genDemoBtn'); if (gd) gd.textContent = tObj.genDemo; }catch(e){}
  try{ const cd = document.getElementById('clearDemoBtn'); if (cd) cd.textContent = tObj.clearDemo; }catch(e){}
  try{ const lm = document.getElementById('labelMerge'); if (lm) lm.textContent = tObj.labelMerge; }catch(e){}
  try{ const lr = document.getElementById('labelReplace'); if (lr) lr.textContent = tObj.labelReplace; }catch(e){}
  try{ if (tObj.tabs){ document.querySelectorAll('.tab-btn').forEach(btn=>{ const key = btn.getAttribute('data-tab'); if (key && tObj.tabs[key]) btn.textContent = tObj.tabs[key]; }); } }catch(e){}
  try{ if (tObj.title) { const h1 = document.querySelector('header h1'); if (h1) h1.textContent = tObj.title; document.title = tObj.title.replace(/^[^\s]+/, 'Money Tracker'); } }catch(e){}

  // placeholders & selects
  try{ const amt = document.getElementById('amount'); if (amt) amt.placeholder = tObj.amountPlaceholder || amt.placeholder; }catch(e){}
  try{ const typeSel = document.getElementById('type'); if (typeSel){ const inc = typeSel.querySelector('option[value="income"]'); const exp = typeSel.querySelector('option[value="expense"]'); if (inc) inc.textContent = tObj.typeIncome || inc.textContent; if (exp) exp.textContent = tObj.typeExpense || exp.textContent; } }catch(e){}
  // categories: translate visible labels but keep values stable
  try{
    const cat = document.getElementById('category'); if (cat){
      const catMap = {
        ru: ['Еда','Транспорт','Развлечения','Дом','Другое'],
        kz: ['Азық-түлік','Көлік','Ойын-сауық','Үй','Басқа'],
        en: ['Food','Transport','Entertainment','Home','Other']
      };
      const labels = catMap[lang] || catMap['ru'];
      Array.from(cat.options).forEach((opt,i)=>{ opt.textContent = labels[i] || opt.textContent; });
    }
  }catch(e){}

  // update static headings
  try{ const hist = document.querySelector('#transactions h3'); if (hist) hist.textContent = tObj.addOperation; }catch(e){}
  try{ const hist2 = document.getElementById('historyTitle'); if (hist2) hist2.textContent = tObj.history || 'История'; }catch(e){}

  // persist
  try{ localStorage.setItem('lang', lang); }catch(e){}
}

/* UI update */
function updateUI() {
  let balance = 0;
  const history = historyEl();
  if (history) history.innerHTML = "";

  transactions.forEach((t, index) => {
    const amt = Number(t.amount) || 0;
    if (t.type === "income") balance += amt; else balance -= amt;

    const li = document.createElement("li");
    li.className = 'history-item';
    const dt = t.timestamp ? new Date(t.timestamp) : new Date();
    const dateStr = dt.toLocaleDateString();
    const timeStr = dt.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
    const emoji = getCategoryEmoji(t.category);
    const amtClass = t.type === 'income' ? 'income-val' : 'expense-val';
    li.innerHTML = `
      <div class="history-row">
        <div>
          <strong>${emoji} ${t.category}</strong>
          <div class="meta">${dateStr} · ${timeStr}</div>
          <div class="amount ${amtClass}">${t.type === "income" ? "+" : "-"}${amt} ₸</div>
        </div>
        <button class="delete-btn" data-idx="${index}">✕</button>
      </div>
    `;
    if (history) history.appendChild(li);
  });

  const be = balanceEl(); if (be) be.textContent = balance + " ₸";
  if (be) { be.textContent = formatNumber(balance) + " ₸"; be.classList.add('pulse'); setTimeout(()=>be.classList.remove('pulse'),300); }
  // show last transaction trend (up/down)
  try{
    const trendEl = document.getElementById('balanceTrend');
    if (trendEl){
      const last = transactions.length ? transactions[transactions.length-1] : null;
      if (last){
        if (last.type === 'income') { trendEl.textContent = '▲'; trendEl.className = 'balance-up'; }
        else { trendEl.textContent = '▼'; trendEl.className = 'balance-down'; }
      } else { trendEl.textContent = ''; trendEl.className = ''; }
    }
  }catch(e){ }
  computeForecast();
  updateExpenseChart();
  renderTrendChart();
  computeRecommendations();
}

// delegate delete
document.addEventListener('click', function(e){
  if (e.target && e.target.matches('.delete-btn')){
    const idx = Number(e.target.getAttribute('data-idx'));
    deleteTransaction(idx);
  }
});

function deleteTransaction(index){
  // confirm deletion
  const tx = transactions[index];
  if (!tx) return;
  // remove and offer undo
  lastDeleted = { tx: JSON.parse(JSON.stringify(tx)), index };
  transactions.splice(index,1);
  saveToStorage(); updateUI();
  try{ updateBudgetsList(); }catch(e){}
  showSnackbar(`${lastDeleted.tx.category} ${lastDeleted.tx.type === 'income' ? '+' : '-'}${formatNumber(lastDeleted.tx.amount)} ₸`, 6000);
}

function showSnackbar(message, duration = 6000){
  try{
    const sb = document.getElementById('snackbar');
    const msg = document.getElementById('snackbarMsg');
    const undoBtn = document.getElementById('snackbarUndo');
    if (!sb || !msg || !undoBtn) return;
    msg.textContent = message;
    // localize undo button label if available
    try{ undoBtn.textContent = TRANSLATIONS[currentLang] && TRANSLATIONS[currentLang].undoLabel ? TRANSLATIONS[currentLang].undoLabel : 'Отменить'; }catch(e){}
    sb.removeAttribute('hidden');
    // clear existing timer
    if (undoTimer) { clearTimeout(undoTimer); undoTimer = null; }
    const hide = ()=>{ try{ sb.setAttribute('hidden',''); }catch(e){} lastDeleted = null; };
    undoBtn.onclick = function(){
      // restore
      if (!lastDeleted) { hide(); return; }
      const obj = lastDeleted;
      // restore at original index
      const idx = Math.min(obj.index, transactions.length);
      transactions.splice(idx, 0, obj.tx);
      saveToStorage(); updateUI();
      hide();
      if (undoTimer){ clearTimeout(undoTimer); undoTimer = null; }
    };
    undoTimer = setTimeout(()=>{ hide(); undoTimer = null; }, duration);
  }catch(e){ console.error('showSnackbar error', e); }
}

function getCategoryEmoji(cat){
  const map = { 'Еда':'🍔', 'Транспорт':'🚕', 'Развлечения':'🎮', 'Дом':'🏠', 'Другое':'📦', 'Доход':'💰' };
  return map[cat] || '💸';
}

/* ===== Forecast (Holt's linear method - double exp smoothing) ===== */
function holtForecast(series, alpha=0.6, beta=0.2, steps=1){
  if (!series || series.length === 0) return 0;
  if (series.length === 1) return series[0];
  let l = series[0];
  let b = series.length > 1 ? series[1] - series[0] : 0;
  for (let i=1;i<series.length;i++){
    const x = series[i];
    const lastL = l;
    l = alpha * x + (1 - alpha) * (l + b);
    b = beta * (l - lastL) + (1 - beta) * b;
  }
  return Math.round(l + b * steps);
}

function computeForecast(){
  if (!transactions || transactions.length === 0) return setForecastText("");
  const monthly = {};
  transactions.forEach(t => {
    const d = t.timestamp ? new Date(t.timestamp) : new Date();
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    const val = (t.type === 'income') ? Number(t.amount) : -Number(t.amount);
    monthly[key] = (monthly[key] || 0) + val;
  });
  const months = Object.keys(monthly).sort();
  if (months.length === 0) return setForecastText("");
  const series = months.map(m => monthly[m]);
  const useAdv = !!document.getElementById('useAdvancedForecast') && document.getElementById('useAdvancedForecast').checked;
  let pred = 0;
  if (useAdv) pred = holtForecast(series, 0.5, 0.15, 1);
  else pred = holtForecast(series, 0.7, 0.2, 1);
  const sign = pred > 0 ? '+' : (pred < 0 ? '-' : '');
  setForecastText(`Прогноз (след. мес.): ${sign}${Math.abs(pred)} ₸`);
}

function setForecastText(text){
  const el = document.getElementById('forecastText');
  if (el) el.textContent = text;
}

/* ===== Charts ===== */
let expenseChart = null;
let trendChart = null;
let expenseChartOverview = null;

function createExpenseChart(){
  const ctxEl = document.getElementById('expenseChart');
  if (!ctxEl) return null;
  const ctx = ctxEl.getContext('2d');
  return new Chart(ctx, {
    type: 'pie',
    data: { labels: [], datasets: [{ label: 'Расходы', data: [], backgroundColor: [], borderColor: [], borderWidth:1 }] },
    options: { responsive:true, animation: { animateRotate: true, animateScale: true, duration: 800, easing: 'easeOutQuart' }, plugins:{legend:{position:'bottom'}, title:{display:false}, tooltip:{callbacks:{label:function(c){const label=c.label||'';const value=c.formattedValue||c.raw||0;return `${label}: ${value} ₸`}}}} }
  });
}

function createExpenseOverviewChart(){
  const ctxEl = document.getElementById('expenseChartOverview');
  if (!ctxEl) return null;
  const ctx = ctxEl.getContext('2d');
  return new Chart(ctx, {
    type: 'pie',
    data: { labels: [], datasets: [{ label: 'Расходы', data: [], backgroundColor: [], borderColor: [], borderWidth:1 }] },
    options: { responsive:true, animation: { animateRotate: true, animateScale: true, duration: 700, easing: 'easeOutCubic' }, plugins:{legend:{position:'bottom'}, tooltip:{callbacks:{label:function(c){const label=c.label||'';const value=c.formattedValue||c.raw||0;return `${label}: ${value} ₸`}}}} }
  });
}

function createTrendChart(){
  const el = document.getElementById('trendChart'); if (!el) return null;
  const ctx = el.getContext('2d');
  return new Chart(ctx, {
    type: 'line',
    data: { labels: [], datasets: [{ label: 'Баланс (месяц)', data: [], borderColor: 'rgba(124,58,237,1)', backgroundColor: 'rgba(124,58,237,0.2)', tension:0.25 }] },
    options: { responsive:true, animation: { duration: 900, easing: 'easeOutQuart' }, plugins:{legend:{position:'bottom'}} , scales:{y:{beginAtZero:false}} }
  });
}

function updateExpenseChart(){
  if (!expenseChart) expenseChart = createExpenseChart();
  if (!expenseChartOverview) expenseChartOverview = createExpenseOverviewChart();
  if (!expenseChart && !expenseChartOverview) return;
  const optionEls = Array.from(document.querySelectorAll('#category option'));
  const allCategories = optionEls.map(o => o.value);
  const sums = {};
  allCategories.forEach(c=>sums[c]=0);
  transactions.forEach(t=>{ const amt=Number(t.amount)||0; if (t.type==='expense'){ const cat=t.category||'Другое'; if (!(cat in sums)) sums[cat]=0; sums[cat]+=Math.abs(amt); } });
  const labels=[]; const data=[]; const bg=[]; const border=[];
  const colorMap = { 'Еда':['rgba(219,39,119,0.8)','rgba(219,39,119,1)'],'Развлечения':['rgba(54,162,235,0.8)','rgba(54,162,235,1)'],'Транспорт':['rgba(234,179,8,0.8)','rgba(234,179,8,1)'],'Дом':['rgba(124,58,237,0.8)','rgba(124,58,237,1)'],'Другое':['rgba(75,192,192,0.8)','rgba(75,192,192,1)'] };
  Object.keys(sums).forEach(cat=>{ const val=Math.round(sums[cat]); if (val>0){ labels.push(`${cat} — ${val} ₸`); data.push(val); const c=colorMap[cat]||['rgba(99,102,241,0.8)','rgba(99,102,241,1)']; bg.push(c[0]); border.push(c[1]); } });
  const total = data.reduce((a,b)=>a+b,0)||1;
  const labelsWithPct = labels.map((lab,i)=>{ const pct=Math.round((data[i]/total)*100); return `${lab} (${pct}%)`; });
  if (expenseChart) {
    expenseChart.data.labels = labelsWithPct;
    expenseChart.data.datasets[0].data = data;
    expenseChart.data.datasets[0].backgroundColor = bg;
    expenseChart.data.datasets[0].borderColor = border;
    expenseChart.update();
    try{ if (expenseChart.canvas) { expenseChart.canvas.style.opacity = 1; expenseChart.canvas.style.transform = 'translateY(0)'; } }catch(e){}
  }
  // update expense total summary under the pie chart
  try{
    const sumExpenses = data.reduce((a,b)=>a+b,0);
    const sumEl = document.getElementById('expenseSummary');
    if (sumEl) sumEl.innerHTML = `Всего расходов:<span class=\"amount\"> ${formatNumber(sumExpenses)} ₸</span>`;
  }catch(e){ console.warn('update expense summary failed', e); }
  if (expenseChartOverview) {
    expenseChartOverview.data.labels = labelsWithPct;
    expenseChartOverview.data.datasets[0].data = data;
    expenseChartOverview.data.datasets[0].backgroundColor = bg;
    expenseChartOverview.data.datasets[0].borderColor = border;
    expenseChartOverview.update();
    try{ if (expenseChartOverview.canvas) { expenseChartOverview.canvas.style.opacity = 1; expenseChartOverview.canvas.style.transform = 'translateY(0)'; } }catch(e){}
  }
}

function renderTrendChart(){
  if (!trendChart) trendChart = createTrendChart();
  if (!trendChart) return;
  const monthly = {};
  transactions.forEach(t=>{ const d = t.timestamp ? new Date(t.timestamp) : new Date(); const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; const val = (t.type==='income')?Number(t.amount):-Number(t.amount); monthly[key] = (monthly[key]||0)+val; });
  const months = Object.keys(monthly).sort();
  const labels = months.map(m=>m);
  // cumulative or monthly sums
  const data = months.map(m=>monthly[m]);
  trendChart.data.labels = labels;
  trendChart.data.datasets[0].data = data;
  trendChart.update();
  try{ if (trendChart.canvas) { trendChart.canvas.style.opacity = 1; trendChart.canvas.style.transform = 'translateY(0)'; } }catch(e){}
}

// Animate charts sequentially: update expense chart first, then trend chart after delay
function animateChartsSequentially(delayMs = 600){
  try{
    updateExpenseChart();
    if (expenseChart && expenseChart.resize) expenseChart.resize();
  }catch(e){ console.warn('expense chart update failed', e); }
  setTimeout(()=>{
    try{
      renderTrendChart();
      if (trendChart && trendChart.resize) trendChart.resize();
      // recompute recommendations after trend chart renders
      try{ computeRecommendations(); }catch(e){}
    }catch(e){ console.warn('trend chart update failed', e); }
  }, Math.max(200, delayMs));
}

// format numbers with thousand separators
function formatNumber(n){
  try{ const sign = n < 0 ? '-' : ''; const v = Math.abs(Number(n)||0); return sign + v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }catch(e){ return String(n); }
}

// Compute simple recommendations based on history (heuristic ML-like suggestions)
function computeRecommendations(){
  const out = document.getElementById('recommendationsContent');
  if (!out) return;
  if (!transactions || transactions.length === 0){ out.textContent = 'Нет данных для анализа.'; return; }
  // totals
  let totalIncome = 0, totalExpense = 0;
  const catSums = {};
  transactions.forEach(t=>{ const amt = Number(t.amount)||0; if (t.type==='income') totalIncome += amt; else { totalExpense += amt; const c=t.category||'Другое'; catSums[c]=(catSums[c]||0)+Math.abs(amt); } });
  // monthly series for forecast
  const monthly = {};
  transactions.forEach(t=>{ const d = t.timestamp ? new Date(t.timestamp) : new Date(); const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; const val = (t.type === 'income') ? Number(t.amount) : -Number(t.amount); monthly[key] = (monthly[key] || 0) + val; });
  const months = Object.keys(monthly).sort();
  const series = months.map(m=>monthly[m]);
  const nextPred = holtForecast(series, 0.7, 0.2, 1);

  // If an AI model prediction exists, mention it (alternative forecast)
  if (typeof aiPrediction === 'number'){
    suggestions.unshift(`ИИ (модель) прогноз: <span class=\"bold\">${formatNumber(aiPrediction)} ₸</span>`);
  }

  // top categories
  const cats = Object.keys(catSums).map(k=>({k,v:catSums[k]})).sort((a,b)=>b.v-a.v);
  const top = cats.slice(0,3);

  // suggestions: if predicted next month is negative or expenses > income, recommend cuts
  let suggestions = [];
  if (nextPred < 0 || totalExpense > totalIncome){
    const need = Math.max(0, Math.abs(nextPred));
    suggestions.push(`Прогноз на следующий месяц: <span class=\"bold\">${formatNumber(nextPred)} ₸</span>. Рекомендуется сократить расходы на ≈ <span class=\"bold\">${formatNumber(need)}</span> ₸.`);
    if (top.length){
      suggestions.push('Сосредоточьтесь на сокращении трат по категориям:');
      top.forEach((c,i)=>{
        const pct = Math.round((c.v / totalExpense) * 100) || 0;
        suggestions.push(`${i+1}. ${c.k}: ${formatNumber(c.v)} ₸ (${pct}% от расходов)`);
      });
      suggestions.push('Попробуйте уменьшить расходы в 1-й и 2-й категории на 10–30% чтобы увидеть эффект.');
    }
  } else {
    suggestions.push(`Прогноз положительный: <span class=\"bold\">${formatNumber(nextPred)} ₸</span>. Можно откладывать часть дохода.`);
    if (top.length){ suggestions.push('Основные расходы: ' + top.map(t=>`${t.k} (${formatNumber(t.v)} ₸)`).join(', ')); }
    suggestions.push('Рассмотрите цель: откладывать 10% поступлений в сбережения.');
  }

  // render
  out.innerHTML = '';
  const p = document.createElement('div'); p.innerHTML = `<div>${suggestions.join('<br>')}</div>`; out.appendChild(p);
}

/* init */
window.addEventListener('load', ()=>{
  // Setup tab switching with hash routing
  function switchToTab(tab, pushHash = true){
    if (!tab) return;
    const btn = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
    if (btn){ document.querySelectorAll('.tab-btn').forEach(x=>x.classList.remove('active')); btn.classList.add('active'); }
    document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
    const panel = document.getElementById(tab); if (panel) panel.classList.add('active');
    try{
      if (tab === 'charts'){
        // animate pie first, then render trend chart after a short delay
        animateChartsSequentially(600);
      } else if (tab === 'overview'){
        updateExpenseChart();
        if (expenseChartOverview && expenseChartOverview.resize) expenseChartOverview.resize();
      }
    }catch(err){ console.warn('chart update on tab switch failed', err); }
    if (pushHash) {
      try{ if (location.hash.replace('#','') !== tab) location.hash = `#${tab}`; }catch(e){}
    }
  }

  // wire tab buttons
  document.querySelectorAll('.tab-btn').forEach(b=>b.addEventListener('click', (e)=>{
    const tab = e.currentTarget.getAttribute('data-tab');
    switchToTab(tab, true);
  }));

  // react to back/forward or manual hash change
  window.addEventListener('hashchange', ()=>{
    const h = (location.hash || '').replace('#','');
    if (h) switchToTab(h, false);
  });

  // create charts and render
  expenseChart = createExpenseChart();
  trendChart = createTrendChart();
  // determine initial tab from hash or default to 'transactions'
  const initTab = (location.hash || '').replace('#','') || 'transactions';
  updateUI();
  switchToTab(initTab, false);

  // default language is restored below from localStorage (or user picks)
  // language dropdown toggle and selection
  try{
    const langBtn = document.getElementById('langBtn');
    const langDropdown = document.getElementById('langDropdown');
    if (langBtn && langDropdown){
      langBtn.addEventListener('click', (ev)=>{ ev.stopPropagation(); const hidden = langDropdown.hasAttribute('hidden'); if (hidden) { langDropdown.removeAttribute('hidden'); } else { langDropdown.setAttribute('hidden',''); } });
      // choose language
      Array.from(langDropdown.querySelectorAll('button[data-lang]')).forEach(b=>{
        b.addEventListener('click', (ev)=>{
          const l = b.getAttribute('data-lang'); try{ setLang(l); }catch(e){}
          // update button text
          try{ langBtn.textContent = (l||'RU').toUpperCase() + ' ▾'; }catch(e){}
          langDropdown.setAttribute('hidden','');
          // persist
          try{ localStorage.setItem('lang', l); }catch(e){}
        });
      });
      // close on outside click
      document.addEventListener('click', ()=>{ try{ langDropdown.setAttribute('hidden',''); }catch(e){} });
      // restore saved lang or default to Russian
      try{ const saved = localStorage.getItem('lang'); if (saved) { setLang(saved); if (langBtn) langBtn.textContent = saved.toUpperCase() + ' ▾'; } else { setLang('ru'); if (langBtn) langBtn.textContent = 'RU ▾'; } }catch(e){}
    }
  }catch(e){ console.warn('lang UI init failed', e); }
  // recompute forecast when user toggles advanced forecast
  const adv = document.getElementById('useAdvancedForecast');
  if (adv) adv.addEventListener('change', ()=>{ computeForecast(); });

  // theme toggle wiring: toggle body.light-theme and persist
  try{
    const themeToggle = document.getElementById('themeToggle');
    const applyTheme = (t)=>{
      try{
        if (t === 'light') document.body.classList.add('light-theme'); else document.body.classList.remove('light-theme');
        try{ localStorage.setItem('theme', t); }catch(e){}
      }catch(e){ }
    };
    // restore saved theme
    try{ const savedTheme = localStorage.getItem('theme') || 'light'; applyTheme(savedTheme); }catch(e){}
    if (themeToggle){ themeToggle.addEventListener('click', ()=>{
      const isLight = document.body.classList.contains('light-theme'); applyTheme(isLight ? 'dark' : 'light');
    });
  }
  }catch(e){ console.warn('theme toggle init failed', e); }

  // attach add button handler (ensure works even if inline onclick fails)
  const addBtn = document.getElementById('addBtn');
  if (addBtn) {
    addBtn.removeAttribute('onclick');
    addBtn.addEventListener('click', (e)=>{ e.preventDefault(); try{ addTransaction(); }catch(err){ console.error('addTransaction error', err); showToast('Ошибка при добавлении операции, см. консоль', 'error'); } });
  }
  // submit on Enter in amount input
  const amountInput = document.getElementById('amount');
  if (amountInput) amountInput.addEventListener('keydown', (e)=>{ if (e.key === 'Enter') { e.preventDefault(); addTransaction(); } });
  // re-render when category/type change
  const cat = document.getElementById('category'); if (cat) cat.addEventListener('change', ()=>{ updateExpenseChart(); });
  const typ = document.getElementById('type');
  function updateTypeUI(){
    const wrap = document.getElementById('categoryWrap');
    const t = typ ? typ.value : 'expense';
    if (wrap){
      if (t === 'income') wrap.classList.add('hidden'); else wrap.classList.remove('hidden');
    }
  }
  if (typ){ typ.addEventListener('change', ()=>{ updateTypeUI(); updateExpenseChart(); }); }
  // set initial visibility
  try{ updateTypeUI(); }catch(e){}
  // ensure charts resize on window resize
  window.addEventListener('resize', ()=>{ try{ if (expenseChart && expenseChart.resize) expenseChart.resize(); if (trendChart && trendChart.resize) trendChart.resize(); if (expenseChartOverview && expenseChartOverview.resize) expenseChartOverview.resize(); }catch(e){} });

  // export buttons
  const expCsv = document.getElementById('exportCsvBtn');
  if (expCsv) expCsv.addEventListener('click', ()=>{ try{ exportTransactionsCSV(); }catch(e){ console.error(e); showToast('Export failed', 'error'); } });
  const expJson = document.getElementById('exportJsonBtn');
  if (expJson) expJson.addEventListener('click', ()=>{ try{ exportTransactionsJSON(); }catch(e){ console.error(e); showToast('Export failed', 'error'); } });

  // simulate stipend
  const simBtn = document.getElementById('simulateBtn');
  if (simBtn) simBtn.addEventListener('click', ()=>{
    const valEl = document.getElementById('simulateAmount');
    const v = valEl ? Number(valEl.value) : 0;
    if (!v || isNaN(v)) { showToast(t('enterValidAmount'), 'error'); return; }
    const res = simulateStipend(v);
    showToast(`Прогноз: через месяц остаток ≈ ${res} ₸`, 'info', 6000);
  });
});

function downloadBlob(filename, content, type='text/csv;charset=utf-8'){
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
}

function exportTransactionsCSV(){
  const rows = [['timestamp','type','category','amount']];
  transactions.forEach(t=>{ rows.push([t.timestamp || '', t.type || '', t.category || '', String(t.amount || 0)]); });
  const csv = rows.map(r=>r.map(field=>`"${String(field).replace(/"/g,'""')}"`).join(',')).join('\n');
  downloadBlob('transactions.csv', csv, 'text/csv;charset=utf-8');
}

function exportTransactionsJSON(){
  const json = JSON.stringify(transactions, null, 2);
  downloadBlob('transactions.json', json, 'application/json;charset=utf-8');
}

function getCurrentBalance(){
  return (transactions || []).reduce((s,t)=> s + ((t.type==='income')?Number(t.amount): -Number(t.amount)), 0);
}

function simulateStipend(amount){
  // compute predicted monthly net (existing forecast) and add stipend to it
  if (!transactions || transactions.length === 0){
    const current = 0;
    const pred = amount; // if no history, assume stipend is the net change
    return current + pred;
  }
  // compute monthly series used by forecast
  const monthly = {};
  transactions.forEach(t => {
    const d = t.timestamp ? new Date(t.timestamp) : new Date();
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    const val = (t.type === 'income') ? Number(t.amount) : -Number(t.amount);
    monthly[key] = (monthly[key] || 0) + val;
  });
  const months = Object.keys(monthly).sort();
  const series = months.map(m => monthly[m]);
  const basePred = holtForecast(series, 0.7, 0.2, 1);
  const predWithStipend = Math.round(basePred + Number(amount));
  const currentBalance = getCurrentBalance();
  const predictedBalance = currentBalance + predWithStipend;
  // update forecast text with simulated info
  setForecastText(`Прогноз (след. мес.): ${basePred >=0 ? '+' : ''}${basePred} ₸ · с ${amount} → ${predWithStipend >=0?'+':''}${predWithStipend} ₸. Баланс ≈ ${predictedBalance} ₸`);
  return predictedBalance;
}

/* ===== Import ===== */
function parseCSV(content){
  // simple CSV parser supporting quoted fields
  const rows = [];
  let i = 0; const len = content.length;
  let field = '';
  let row = [];
  let inQuotes = false;
  while(i < len){
    const ch = content[i];
    if (inQuotes){
      if (ch === '"'){
        if (i+1 < len && content[i+1] === '"'){ field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      } else { field += ch; i++; continue; }
    }
    if (ch === '"'){ inQuotes = true; i++; continue; }
    if (ch === ','){ row.push(field); field = ''; i++; continue; }
    if (ch === '\r'){ i++; continue; }
    if (ch === '\n'){ row.push(field); field = ''; rows.push(row); row = []; i++; continue; }
    field += ch; i++;
  }
  // last field
  if (field !== '' || row.length > 0){ row.push(field); rows.push(row); }
  return rows;
}

function importTransactionsCSV(text, mode='merge'){
  const rows = parseCSV(text);
  if (rows.length === 0) return 0;
  // header detection
  let start = 0; const header = rows[0].map(c=>String(c).trim().toLowerCase());
  const hasHeader = header.includes('timestamp') || header.includes('type') || header.includes('category');
  if (hasHeader) start = 1;
  const parsed = [];
  for(let i = start; i < rows.length; i++){
    const r = rows[i];
    if (!r || r.length === 0) continue;
    const ts = r[0] || new Date().toISOString();
    const type = r[1] || 'expense';
    const category = r[2] || 'Другое';
    const amount = Number((r[3] || r[2] || 0));
    if (isNaN(amount)) continue;
    parsed.push({ timestamp: ts, type, category, amount });
  }
  if (parsed.length === 0) return 0;
  if (mode === 'replace'){
    transactions = parsed;
  } else {
    // merge: avoid exact duplicates (timestamp+type+amount+category)
    const existingSet = new Set(transactions.map(t => `${t.timestamp}|${t.type}|${t.category}|${t.amount}`));
    parsed.forEach(p => { const key = `${p.timestamp}|${p.type}|${p.category}|${p.amount}`; if (!existingSet.has(key)) { transactions.push(p); existingSet.add(key); } });
  }
  // normalize amounts
  transactions.forEach(t => { if (t.amount !== undefined) t.amount = Number(t.amount); if (!t.timestamp) t.timestamp = new Date().toISOString(); });
  saveToStorage(); updateUI();
  try{ updateBudgetsList(); }catch(e){}
  return parsed.length;
}

function importTransactionsJSON(text, mode='merge'){
  try{
    const data = JSON.parse(text);
    if (!Array.isArray(data)) return 0;
    const parsed = data.map(d=>({ timestamp: d.timestamp || new Date().toISOString(), type: d.type || 'expense', category: d.category || 'Другое', amount: Number(d.amount || 0) }));
    if (mode === 'replace') transactions = parsed; else {
      const existing = new Set(transactions.map(t => `${t.timestamp}|${t.type}|${t.category}|${t.amount}`));
      parsed.forEach(p=>{ const key = `${p.timestamp}|${p.type}|${p.category}|${p.amount}`; if (!existing.has(key)){ transactions.push(p); existing.add(key); } });
    }
      transactions.forEach(t=>{ if (t.amount !== undefined) t.amount = Number(t.amount); if (!t.timestamp) t.timestamp = new Date().toISOString(); });
      saveToStorage(); updateUI();
      try{ updateBudgetsList(); }catch(e){}
      return parsed.length;
  }catch(e){ console.error('import JSON failed', e); return 0; }
}

// hook import UI
window.addEventListener('load', ()=>{
  const importBtn = document.getElementById('importBtn');
  const importFile = document.getElementById('importFile');
  if (importBtn && importFile){
    importBtn.addEventListener('click', ()=>{
      const files = importFile.files; if (!files || files.length === 0){ showToast(t('importSelectFile'), 'error'); return; }
      const f = files[0];
      const mode = document.querySelector('input[name="importMode"]:checked') ? document.querySelector('input[name="importMode"]:checked').value : 'merge';
      const reader = new FileReader();
      reader.onload = function(ev){
        const text = String(ev.target.result || '');
        const name = (f.name || '').toLowerCase();
        let count = 0;
        if (name.endsWith('.json') || f.type.indexOf('json') !== -1){ count = importTransactionsJSON(text, mode); }
        else { count = importTransactionsCSV(text, mode); }
        showToast(t('importedCount') + ' ' + count, 'success');
      };
      reader.onerror = function(){ showToast('Не удалось прочитать файл', 'error'); };
      reader.readAsText(f, 'utf-8');
    });
  }
});

// Automated test runner remains compatible (trigger via ?test=true)
function runAutomatedTests(){
  try{
    const original = JSON.parse(localStorage.getItem('transactions')) || [];
    const sample = [ { amount: 5000, type: 'income', category: 'Доход', timestamp: new Date().toISOString() }, { amount: 2000, type: 'expense', category: 'Еда' }, { amount: 1500, type: 'expense', category: 'Развлечения', timestamp: new Date().toISOString() }, { amount: 800, type: 'expense', category: 'Транспорт' } ];
    localStorage.setItem('transactions', JSON.stringify(sample));
    transactions = JSON.parse(localStorage.getItem('transactions')) || [];
    transactions.forEach(t=>{ if (t.amount!==undefined) t.amount = Number(t.amount); if (!t.timestamp) t.timestamp = new Date().toISOString(); });
    updateUI();
    const results = [];
    const expectedBalance = sample.reduce((s,t)=>s + ((t.type==='income')?Number(t.amount):-Number(t.amount)),0);
    const shownBalance = Number(String(document.getElementById('balance').textContent).replace(/[^0-9-]/g,'')) || 0;
    results.push({name:'Balance check', ok: expectedBalance===shownBalance, expected: expectedBalance, actual: shownBalance});
    const stored = JSON.parse(localStorage.getItem('transactions')) || [];
    let tsOk=true, numOk=true; stored.forEach(t=>{ if (!t.timestamp) tsOk=false; if (typeof t.amount !== 'number') numOk=false; });
    results.push({name:'Timestamps present', ok:tsOk}); results.push({name:'Amounts numeric', ok:numOk});
    const chartLabels = expenseChart ? (expenseChart.data.labels||[]) : [];
    results.push({name:'Chart labels present', ok:chartLabels.length>0, labels:chartLabels});
    const beforeLen = stored.length; deleteTransaction(0); const afterStored = JSON.parse(localStorage.getItem('transactions')) || [];
    results.push({name:'Delete transaction', ok: afterStored.length === beforeLen - 1});
    localStorage.setItem('transactions', JSON.stringify(original)); transactions = original; updateUI();
    let out = document.getElementById('testResults'); if (!out) { out = document.createElement('pre'); out.id='testResults'; out.style.cssText='position:fixed;right:10px;bottom:10px;max-width:320px;max-height:60vh;overflow:auto;background:#0b1220;color:#dbeafe;padding:10px;border-radius:8px;z-index:9999;font-size:12px;'; document.body.appendChild(out); }
    out.textContent = 'Automated test results:\n' + results.map(r=>`${r.name}: ${r.ok ? 'OK' : 'FAIL'}${r.expected!==undefined ? ` (expected ${r.expected}, actual ${r.actual})` : ''}${r.labels ? `\n labels: ${JSON.stringify(r.labels)}` : ''}`).join('\n');
    console.log('Automated test results', results);
  }catch(e){ console.error('Test runner error', e); }
}

if (typeof window !== 'undefined' && window.location && window.location.search && window.location.search.indexOf('test=true') !== -1){ window.addEventListener('load', runAutomatedTests); }

// --- Budgets & AI helpers ---
function renderBudgetsForm(){
  const container = document.getElementById('budgetsForm');
  if (!container) return;
  container.innerHTML = '';
  // get categories from select
  const optionEls = Array.from(document.querySelectorAll('#category option'));
  const cats = optionEls.map(o=>o.value);
  cats.forEach(c => {
    const input = document.createElement('input');
    input.type = 'number'; input.placeholder = '0'; input.value = budgets[c] || '';
    input.setAttribute('data-cat', c);
    const row = document.createElement('div'); row.className = 'budget-row';
    const label = document.createElement('label'); label.textContent = c;
    row.appendChild(label); row.appendChild(input);
    container.appendChild(row);
  });
}

function saveBudgetsFromForm(){
  const container = document.getElementById('budgetsForm'); if (!container) return;
  const inputs = Array.from(container.querySelectorAll('input[data-cat]'));
  inputs.forEach(inp=>{
    const cat = inp.getAttribute('data-cat'); const val = Number(inp.value) || 0; if (val>0) budgets[cat]=val; else delete budgets[cat];
  });
  localStorage.setItem('budgets', JSON.stringify(budgets));
  updateBudgetsList();
}

function computeCategorySums(){
  const catSums = {};
  transactions.forEach(t=>{ if (t.type==='expense'){ const c=t.category||'Другое'; catSums[c]=(catSums[c]||0)+Math.abs(Number(t.amount)||0); } });
  return catSums;
}

function updateBudgetsList(){
  const list = document.getElementById('budgetsList'); if (!list) return;
  list.innerHTML = '';
  const catSums = computeCategorySums();
  const keys = Object.keys(budgets);
  if (keys.length === 0){ list.textContent = 'Бюджеты не заданы.'; return; }
  keys.forEach(k=>{
    const goal = Number(budgets[k]||0);
    const used = Math.round(catSums[k]||0);
    const pct = goal>0 ? Math.min(100, Math.round((used/goal)*100)) : 0;
    const item = document.createElement('div'); item.className='budget-item';
    const meta = document.createElement('div'); meta.className='meta'; meta.innerHTML = `<span>${k}</span><span>${formatNumber(used)} / ${formatNumber(goal)} ₸</span>`;
    const bar = document.createElement('div'); bar.className='progress-bar'; const fill = document.createElement('div'); fill.className='progress-fill'; if (pct>100) fill.classList.add('progress-danger'); fill.style.width = Math.min(100,pct)+'%'; bar.appendChild(fill);
    item.appendChild(meta); item.appendChild(bar); list.appendChild(item);
  });
}

async function trainAiModel(){
  const status = document.getElementById('aiStatus'); if (status) status.textContent = 'Статус: обучение (в воркере)...';
  // prepare monthly series
  const monthly = {};
  transactions.forEach(t=>{ const d = t.timestamp ? new Date(t.timestamp) : new Date(); const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; const val = (t.type === 'income') ? Number(t.amount) : -Number(t.amount); monthly[key] = (monthly[key] || 0) + val; });
  const months = Object.keys(monthly).sort();
  if (months.length < 3){ if (status) status.textContent = 'Статус: недостаточно данных (нужно ≥3 месяцев)'; return; }
  const series = months.map(m=>monthly[m]).map(v=>Number(v)||0);

  // try to train inside a Web Worker
  if (typeof Worker === 'undefined'){
    if (status) status.textContent = 'Статус: Web Worker не поддерживается в этом браузере';
    return;
  }

  try{
    const worker = new Worker('aiWorker.js');
    // disable train button while working
    const trainBtn = document.getElementById('trainAiBtn'); if (trainBtn) trainBtn.disabled = true;
    worker.postMessage({ series });
    worker.onmessage = function(ev){
      const d = ev.data || {};
      if (d.status === 'done'){
        aiPrediction = Number(d.prediction) || 0;
        if (status) status.textContent = `Статус: обучено — прогноз: ${formatNumber(aiPrediction)} ₸`;
        computeRecommendations(); updateBudgetsList();
        if (trainBtn) trainBtn.disabled = false;
        try{ worker.terminate(); }catch(e){}
      } else if (d.status === 'progress'){
        const pct = d.totalEpochs ? Math.round((d.epoch / d.totalEpochs) * 100) : d.epoch;
        if (status) status.textContent = `Статус: обучение ${d.epoch}/${d.totalEpochs} (${pct}%)`;
      } else {
        if (status) status.textContent = `Статус: ошибка обучения — ${d.message || 'см. консоль'}`;
        console.error('Worker error:', d.message);
        if (trainBtn) trainBtn.disabled = false;
        try{ worker.terminate(); }catch(e){}
      }
    };
    worker.onerror = function(err){ if (status) status.textContent = 'Статус: ошибка воркера — см. консоль'; console.error('Worker error', err); if (trainBtn) trainBtn.disabled = false; try{ worker.terminate(); }catch(e){} };
  }catch(e){
    console.error('Failed to start worker', e);
    if (status) status.textContent = 'Статус: не удалось запустить воркер';
  }
}

// initialize budgets & ai UI on load
window.addEventListener('load', ()=>{
  try{ renderBudgetsForm(); updateBudgetsList(); }catch(e){}
  const saveBtn = document.getElementById('saveBudgetsBtn'); if (saveBtn) saveBtn.addEventListener('click', ()=>{ saveBudgetsFromForm(); showToast(t('saveBudgets') + ' — OK', 'success'); });
  const trainBtn = document.getElementById('trainAiBtn'); if (trainBtn) trainBtn.addEventListener('click', ()=>{ trainAiModel(); });
  const genBtn = document.getElementById('genDemoBtn');
  const clearBtn = document.getElementById('clearDemoBtn');
  
  // no confirmation: actions run immediately
  if (genBtn){ genBtn.addEventListener('click', ()=>{ generateDemoData(); }); }
  if (clearBtn){ clearBtn.addEventListener('click', ()=>{ clearAllTransactions(); }); }
});


// Generate demo transactions spanning the last 6 months to allow testing/training
function generateDemoData(){
  // backup existing transactions
  try{ localStorage.setItem('transactions_backup', localStorage.getItem('transactions') || '[]'); }catch(e){}
  const now = new Date();
  const demo = [];
  const categories = ['Еда','Транспорт','Развлечения','Дом','Другое'];
  for (let m = 6; m >= 0; m--){
    const date = new Date(now.getFullYear(), now.getMonth() - m, 15);
    // income once per month
    demo.push({ amount: 52000, type: 'income', category: 'Зарплата', timestamp: new Date(date.getFullYear(), date.getMonth(), 5).toISOString() });
    // several expenses
    for (let i=0;i<5;i++){
      const cat = categories[Math.floor(Math.random()*categories.length)];
      const value = Math.round((Math.random()*0.8 + 0.05) * 10000);
      const day = 7 + Math.floor(Math.random()*18);
      demo.push({ amount: value, type: 'expense', category: cat, timestamp: new Date(date.getFullYear(), date.getMonth(), day).toISOString() });
    }
  }
  transactions = demo;
  transactions.forEach(t=>{ if (t.amount !== undefined) t.amount = Number(t.amount); if (!t.timestamp) t.timestamp = new Date().toISOString(); });
  saveToStorage(); updateUI();
  try{ updateBudgetsList(); }catch(e){}
  showToast(t('demoCreated') + ' ('+transactions.length+' записей). ' + 'Теперь можно обучать модель.', 'success', 6000);
}

function clearAllTransactions(){
  transactions = [];
  saveToStorage(); updateUI();
  try{ updateBudgetsList(); }catch(e){}
  return true;
}
