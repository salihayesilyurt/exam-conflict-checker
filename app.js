/* Sınav çakışma kontrolü: arayüz ve ortak kayıt. */
{
const C = window.Cakisma;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';

const DEFAULT_DEPTS = [
  ['BIL', 'Bilgisayar Mühendisliği', 'Bilgisayar Müh.', ['KMU', 'NANO', 'EEM', 'MAK', 'END']],
  ['MAK', 'Makine Mühendisliği', 'Makine Müh.', ['BIL', 'INS']],
  ['EEM', 'Elektrik-Elektronik Mühendisliği', 'Elektrik-Elektronik Müh.', []],
  ['END', 'Endüstri Mühendisliği', 'Endüstri Müh.', []],
  ['INS', 'İnşaat Mühendisliği', 'İnşaat Müh.', []],
  ['KMU', 'Kimya Mühendisliği', 'Kimya Müh.', []],
  ['NANO', 'Nanoteknoloji Mühendisliği', 'Nanoteknoloji Müh.', []],
  ['YAZ', 'Yazılım Mühendisliği', 'Yazılım Müh.', []],
  ['CEV', 'Çevre Mühendisliği', 'Çevre Müh.', []],
  ['GIDA', 'Gıda Mühendisliği', 'Gıda Müh.', []],
  ['JFZ', 'Jeofizik Mühendisliği', 'Jeofizik Müh.', []],
  ['JEO', 'Jeoloji Mühendisliği', 'Jeoloji Müh.', []],
  ['MAD', 'Maden Mühendisliği', 'Maden Müh.', []],
  ['MET', 'Metalurji ve Malzeme Mühendisliği', 'Metalurji ve Malzeme Müh.', []],
  ['MAT', 'Matematik', 'Matematik', []]
].map(([id, ad, kisa, takip], i) => ({ id, ad, kisa, takip, sira: i }));

// ---------- durum ----------
const S = {
  mode: 'bekle', db: null, user: null, uid: null,
  depts: [], programs: {}, caps: {}, koord: {}, ayar: { donem: '2026-2027 Güz Final' },
  me: null, view: null, scope: 'takip', filter: null, names: {},
  prev: null, capDraft: null, capDirty: false, loaded: {}
};
const slug = s => C.key(s).toLowerCase().slice(0, 40) || 'donem';
const docId = (bolum) => slug(S.ayar.donem) + '__' + bolum;
const dept = id => S.depts.find(d => d.id === id);
const dname = id => (dept(id) || {}).kisa || (dept(id) || {}).ad || id;

function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 3500); }

// ---------- kayıt katmanı: ortak (db) ya da bu tarayıcı (localStorage) ----------
const LKEY = 'sinav-cakisma-v1';
const Local = {
  read() { try { return JSON.parse(localStorage.getItem(LKEY) || '{}'); } catch (e) { return {}; } },
  write(o) { try { localStorage.setItem(LKEY, JSON.stringify(o)); } catch (e) { } },
  subs: [],
  watch(coll, cb) { const f = () => { const o = this.read(); cb(Object.keys(o).filter(k => k.startsWith(coll + '/')).map(k => ({ id: k.slice(coll.length + 1), data: o[k] })), false); }; this.subs.push(f); f(); },
  async set(path, data) { const o = this.read(); o[path] = data; this.write(o); this.subs.forEach(f => f()); },
  async del(path) { const o = this.read(); delete o[path]; this.write(o); this.subs.forEach(f => f()); }
};
const Store = {
  watch(coll, cb) {
    if (S.mode !== 'ortak') return Local.watch(coll, cb);
    const timer = setTimeout(() => showBanner('Ortak kayda ulaşılamıyor; gösterilen veriler güncel olmayabilir.'), 10000);
    S.db.collection(coll).onSnapshot(snap => {
      if (!snap.metadata.fromCache) { clearTimeout(timer); hideBanner(); }
      cb(snap.docs.map(d => ({ id: d.id, data: d.data() })), snap.metadata.fromCache);
    }, err => { clearTimeout(timer); showBanner('Ortak kayıt okunamadı (' + esc(err && err.code) + ').', true); });
  },
  async set(path, data) {
    if (S.mode !== 'ortak') return Local.set(path, data);
    try { await S.db.doc(path).set(data); }
    catch (e) {
      if (e && e.code === 'unavailable') { await new Promise(r => setTimeout(r, 800 + Math.random() * 800)); return S.db.doc(path).set(data); }
      throw e;
    }
  },
  async del(path) { if (S.mode !== 'ortak') return Local.del(path); return S.db.doc(path).delete(); }
};
function showBanner(html, err) { const b = $('modeBanner'); b.innerHTML = html; b.classList.remove('hidden'); b.classList.toggle('err', !!err); }
function hideBanner() { if (S.mode === 'ortak') $('modeBanner').classList.add('hidden'); }
function writeErr(e) {
  const code = e && e.code;
  if (code === 'invalid_argument') toast('Kaydetme izniniz yok. Sayfa sahibinden sizi "Düzenleyebilir" olarak eklemesini isteyin.');
  else if (code === 'quota_exceeded') toast('Kayıt alanı doldu; eski dönemlerin programlarını silin.');
  else toast('Kaydedilemedi: ' + (e && (e.message || code) || 'bilinmeyen hata'));
}

// ---------- başlangıç ----------
async function start() {
  let resolved = false;
  const fallback = setTimeout(() => { if (!resolved) goLocal('Ortak kayıt yanıt vermedi; şimdilik veriler yalnızca bu tarayıcıda tutuluyor.'); }, 12000);
  try {
    const [db, user] = await Promise.all([window.claude && window.claude.use ? window.claude.use('db') : null, window.claude && window.claude.use ? window.claude.use('user') : null]);
    resolved = true; clearTimeout(fallback);
    S.user = user;
    if (db) {
      const wasLocal = S.mode === 'yerel';
      S.db = db; S.mode = 'ortak'; hideBanner();
      if (user) { try { S.uid = await user.id(); } catch (e) { } }
      if (wasLocal) toast('Ortak kayda bağlanıldı.');
      subscribeAll();
    } else if (S.mode !== 'yerel') goLocal(window.claude ? 'Ortak kayıt bu görünümde açık değil; veriler yalnızca bu tarayıcıda tutuluyor. Diğer koordinatörlerin programlarını görmek için sayfayı claude.ai üzerinden, giriş yapmış olarak açın.' : 'Veriler yalnızca bu tarayıcıda tutulur, dosyalar hiçbir yere gönderilmez. Bölümleri karşılaştırmak için takip ettiğiniz bölümlerin programlarını da "Bölümümü değiştir" ile o bölümü seçip yükleyin.');
  } catch (e) { resolved = true; clearTimeout(fallback); if (S.mode !== 'ortak') goLocal('Ortak kayıt açılamadı; veriler yalnızca bu tarayıcıda.'); }
}
function goLocal(msg) {
  if (S.mode === 'yerel' || S.mode === 'ortak') return;
  S.mode = 'yerel'; showBanner(esc(msg));
  const o = Local.read();
  if (!Object.keys(o).some(k => k.startsWith('bolumler/'))) { DEFAULT_DEPTS.forEach(d => o['bolumler/' + d.id] = strip(d)); Local.write(o); }
  subscribeAll();
}
const strip = d => ({ ad: d.ad, kisa: d.kisa, takip: d.takip || [], sira: d.sira || 0 });

function subscribeAll() {
  Store.watch('bolumler', (docs, cache) => {
    S.depts = docs.map(d => Object.assign({ id: d.id }, d.data)).sort((a, b) => (a.sira || 0) - (b.sira || 0) || a.ad.localeCompare(b.ad, 'tr'));
    S.loaded.bolumler = !cache; afterData();
  });
  Store.watch('ayarlar', docs => { const g = docs.find(d => d.id === 'genel'); if (g) S.ayar = Object.assign({}, S.ayar, g.data); afterData(); });
  Store.watch('programlar', docs => { S.programs = {}; docs.forEach(d => S.programs[d.id] = d.data); afterData(); });
  Store.watch('cap', docs => { S.caps = {}; docs.forEach(d => S.caps[d.id] = d.data); afterData(); });
  Store.watch('koordinatorler', (docs, cache) => { S.koord = {}; docs.forEach(d => S.koord[d.id] = d.data); S.loaded.koord = !cache; afterData(); });
}

let raf = 0;
function afterData() { cancelAnimationFrame(raf); raf = requestAnimationFrame(renderAll); }

function whoAmI() {
  if (S.mode === 'ortak' && S.uid) return (S.koord[S.uid] || {}).bolum || null;
  try { return localStorage.getItem(LKEY + ':bolum'); } catch (e) { return null; }
}
async function setMine(id) {
  S.me = id; S.view = id;
  if (S.mode === 'ortak' && S.uid) { try { await Store.set('koordinatorler/' + S.uid, { bolum: id, tarih: new Date().toISOString() }); } catch (e) { writeErr(e); } }
  try { localStorage.setItem(LKEY + ':bolum', id); } catch (e) { }
  renderAll();
}

// ---------- çizim ----------
function renderAll() {
  if (!S.depts.length) {
    $('deptEmpty').classList.toggle('hidden', !(S.mode === 'ortak' ? S.loaded.bolumler : true));
  } else $('deptEmpty').classList.add('hidden');
  const m = whoAmI();
  if (m && dept(m)) { S.me = m; if (!S.view || !dept(S.view)) S.view = m; }
  if (!S.me && S.depts.length && (S.mode !== 'ortak' || S.loaded.koord)) askDept();
  $('donemTxt').textContent = 'Mühendislik Fakültesi · ' + S.ayar.donem;
  if (document.activeElement !== $('donemIn')) $('donemIn').value = S.ayar.donem;
  renderWho(); renderViewSel(); renderReport(); renderUpload(); renderDepts();
}
function askDept() {
  const d = $('dlgDept'); if (d.open) return;
  $('dlgSel').innerHTML = S.depts.map(x => `<option value="${esc(x.id)}">${esc(x.ad)}</option>`).join('');
  try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
}
async function renderWho() {
  const el = $('who');
  let name = '';
  if (S.user && S.uid && S.mode === 'ortak') { try { const ps = await S.user.profiles([S.uid]); name = (ps[S.uid] || {}).name || ''; } catch (e) { } }
  el.innerHTML = `<span>${name ? '<b>' + esc(name) + '</b> · ' : ''}${S.me ? esc(dname(S.me)) + ' koordinatörü' : 'Bölüm seçilmedi'}</span>
    <button class="lite" id="chgDept">Bölümümü değiştir</button>
    <span class="muted" style="color:#cfe7e8">${S.mode === 'ortak' ? 'Ortak kayıt' : S.mode === 'yerel' ? 'Yalnız bu tarayıcı' : ''}</span>`;
  $('chgDept').onclick = () => { S.me = null; askDept(); };
}
function renderViewSel() {
  const sel = $('viewDept'); const cur = S.view;
  sel.innerHTML = S.depts.map(d => `<option value="${esc(d.id)}">${esc(d.kisa || d.ad)}${d.id === S.me ? ' (benim)' : ''}</option>`).join('');
  if (cur) sel.value = cur;
  $('scope').value = S.scope;
}

const progList = () => Object.values(S.programs).filter(p => p.donem === S.ayar.donem && p.bolum).map(p => ({ bolum: p.bolum, exams: p.exams || [], tarih: p.tarih, dosya: p.dosya }));
const capList = () => Object.values(S.caps).filter(c => c.donem === S.ayar.donem).map(c => ({ bolum: c.bolum, rows: c.rows || [] }));

let lastResult = null;
function renderReport() {
  if (!S.view) { $('sumBox').innerHTML = ''; return; }
  const progs = progList();
  const res = C.check({ me: S.view, programs: progs, depts: S.depts, caps: capList(), scope: S.scope });
  lastResult = res;
  const red = res.issues.filter(i => i.sev === 'kirmizi').length, yel = res.issues.filter(i => i.sev === 'sari').length;
  const myCount = res.exams.filter(e => e.bolum === S.view).length;
  const loadedW = res.watch.filter(w => res.loaded.has(w)).length;
  const capN = res.cap.length;
  $('sumBox').innerHTML = `<div class="sum">
    <div class="r"><b>${red}</b>çakışma</div>
    <div class="y"><b>${yel}</b>dikkat</div>
    <div class="g"><b>${myCount}</b>${esc(dname(S.view))} sınavı</div>
    <div><b>${loadedW}/${res.watch.length}</b>takip edilen bölüm yükledi</div>
    <div><b>${capN}</b>ÇAP öğrencisi</div></div>`;
  $('watchChips').innerHTML = res.watch.length ? res.watch.map(w => {
    const p = progs.find(x => x.bolum === w);
    return `<span class="chip ${p ? 'ok' : 'no'}"><i></i>${esc(dname(w))}${p ? ' · ' + esc(new Date(p.tarih).toLocaleDateString('tr-TR')) : ' · yüklenmedi'}</span>`;
  }).join('') : '<span class="muted">Bu bölüm henüz hiçbir bölümü takip etmiyor. "Bölümler ve eşleşmeler" sekmesinden seçin.</span>';
  const em = $('emptyMine');
  if (!myCount) { em.classList.remove('hidden'); em.innerHTML = esc(dname(S.view)) + ' programı bu dönem için henüz yüklenmedi. ' + (S.view === S.me ? '<a href="#yukle">Programınızı yükleyin</a>.' : ''); }
  else em.classList.add('hidden');
  renderDays(res); renderIssues(res); renderCap(res);
}

function renderDays(res) {
  const byDay = {};
  res.exams.forEach(e => { if (e.s == null) return; (byDay[e.tarih] = byDay[e.tarih] || []).push(e); });
  const days = Object.keys(byDay).sort().filter(d => byDay[d].some(e => e.bolum === S.view) || res.issues.some(i => i.sinavlar.some(x => x && x.tarih === d)));
  if (!days.length) { $('days').innerHTML = '<p class="muted">Gösterilecek sınav yok.</p>'; return; }
  let h0 = 24, h1 = 0;
  days.forEach(d => byDay[d].forEach(e => { const st = +e.saat.slice(0, 2); h0 = Math.min(h0, st); h1 = Math.max(h1, Math.ceil(((e.s % 1440) + (e.e - e.s)) / 60)); }));
  h0 = Math.min(h0, 8); h1 = Math.max(h1, 18); const span = (h1 - h0) * 60;
  const order = [S.view].concat(res.watch);
  const ticks = []; for (let h = h0; h <= h1; h += 2) ticks.push(`<span style="left:${(h - h0) * 60 / span * 100}%">${String(h).padStart(2, '0')}:00</span>`);
  const hw = 100 / (h1 - h0);
  $('days').innerHTML = days.map(d => {
    const list = byDay[d];
    const rows = order.filter(b => list.some(e => e.bolum === b)).map(b => {
      const es = list.filter(e => e.bolum === b).sort((x, y) => x.s - y.s);
      const lanes = []; es.forEach(e => { let L = lanes.findIndex(end => end <= e.s); if (L < 0) { L = lanes.length; lanes.push(0); } lanes[L] = e.e; e._lane = L; });
      const n = Math.max(1, lanes.length), H = 26;
      const blks = es.map(e => {
        const left = ((e.s % 1440) - h0 * 60) / span * 100, w = (e.e - e.s) / span * 100;
        const fl = res.flag[e.id]; const cls = fl || (e.bolum === S.view ? 'mine' : 'other');
        const tip = `${dname(e.bolum)} · ${e.kod} ${e.ad} · ${e.saat}–${C.addMin(e.saat, e.sure)} · ${e.yer || 'derslik yok'}`;
        return `<button class="blk ${cls} ${S.filter === e.id ? 'sel' : ''}" data-id="${esc(e.id)}" title="${esc(tip)}" style="left:${left}%;width:${w}%;top:${e._lane * H + 3}px;height:${H - 6}px">${esc(e.kod || e.ad)}</button>`;
      }).join('');
      return `<div class="lbl ${b === S.view ? 'me' : ''}" title="${esc(dname(b))}">${esc(dname(b))}</div><div class="lane" style="height:${n * H}px;--hw:${hw}%">${blks}</div>`;
    }).join('');
    return `<div class="day"><h3>${esc(C.fmtDate(d, true))} <span>${list.filter(e => e.bolum === S.view).length} sınav</span></h3>
      <div class="trk">${rows}<div></div><div class="axis">${ticks.join('')}</div></div></div>`;
  }).join('');
}

function exLine(e) {
  if (!e) return '';
  const t = e.tarih ? C.fmtDate(e.tarih, true) + ' ' + e.saat + '–' + C.addMin(e.saat, +e.sure || 60) : '';
  return `<div><b>${esc(dname(e.bolum))}</b> · ${esc(e.kod)} ${esc(e.ad)} — ${esc(t)}${e.yer ? ' · ' + esc(e.yer) : ''}${e.hoca ? ' · ' + esc(e.hoca) : ''}${e.kaynak ? ' · <i>' + esc(e.kaynak) + '</i>' : ''}</div>`;
}
function renderIssues(res) {
  let list = res.issues;
  if (S.filter) list = list.filter(i => i.sinavlar.some(e => e && e.id === S.filter));
  $('filterNote').classList.toggle('hidden', !S.filter);
  if (S.filter) { const e = res.exams.find(x => x.id === S.filter); $('filterTxt').textContent = e ? (e.kod + ' ' + e.ad + ' ile ilgili uyarılar') : ''; }
  if (!list.length) {
    $('issues').innerHTML = `<div class="ok"><b>${S.filter ? 'Bu sınav için uyarı yok.' : 'Çakışma bulunmadı.'}</b><br><span class="muted">${S.filter ? '' : 'Takip edilen bölümlerden yüklenenlerle karşılaştırıldı. Henüz yüklemeyen bölümler yüklendikçe rapor kendiliğinden güncellenir.'}</span></div>`;
    return;
  }
  $('issues').innerHTML = list.map(i => `<div class="iss"><div class="t"><span class="pill ${i.sev}">${i.sev === 'kirmizi' ? 'Çakışma' : 'Dikkat'}</span><b>${esc(i.tur)}</b><span>${esc(i.baslik)}</span></div>
    <p>${esc(i.detay)}</p><div class="ex">${i.sinavlar.map(exLine).join('')}</div></div>`).join('');
}
function renderCap(res) {
  if (!res.cap.length) { $('capList').innerHTML = '<p class="muted">Bu bölümle ilgili ÇAP öğrencisi kaydı yok. Listeyi "Programımı yükle" sekmesinden ekleyebilirsiniz.</p>'; return; }
  const rank = o => o.items.some(i => i.durum === 'kirmizi') ? 0 : o.items.some(i => i.durum === 'sari') ? 1 : 2;
  const one = o => {
    const r = rank(o);
    return `<div class="cap"><span class="pill ${['kirmizi', 'sari', 'yesil'][r]}">${['Çakışma', 'Dikkat', 'Sorun yok'][r]}</span> <b>${esc(o.ad)}</b><div>${o.items.slice().sort((a, b) => (a.s || 9e15) - (b.s || 9e15)).map(it => {
      const d = it.s != null ? new Date(it.s * 60000).toISOString() : null;
      const when = d ? d.slice(8, 10) + '.' + d.slice(5, 7) + ' ' + d.slice(11, 16) : 'tarih bulunamadı';
      const src = it.src === 'liste' ? ' · listeden' : it.src === 'baska' ? ' · başka bölümden' : '';
      const tip = (it.notlar.length ? 'Çakıştığı/yakın: ' + it.notlar.join('; ') : '') + (it.dept ? ' · ' + dname(it.dept) : '');
      return `<span class="cc ${it.durum}" title="${esc(tip)}">${esc(it.r.ders)} · ${esc(when)}${esc(src)}</span>`;
    }).join('')}</div></div>`;
  };
  const sorted = res.cap.slice().sort((a, b) => rank(a) - rank(b) || a.ad.localeCompare(b.ad, 'tr'));
  const bad = sorted.filter(o => rank(o) < 2), good = sorted.filter(o => rank(o) === 2);
  $('capList').innerHTML = bad.map(one).join('') + (good.length ? `<details class="cap" ${bad.length ? '' : 'open'}><summary><span class="pill yesil">Sorun yok</span> ${good.length} öğrenci</summary>${good.map(one).join('')}</details>` : '');
}

function reportText() {
  const res = lastResult; if (!res) return '';
  const L = [];
  L.push(`${dname(S.view)} sınav çakışma raporu (${S.ayar.donem})`);
  L.push(`Karşılaştırılan bölümler: ${res.watch.map(w => dname(w) + (res.loaded.has(w) ? '' : ' (yüklenmedi)')).join(', ') || 'yok'}`);
  L.push('');
  if (!res.issues.length) L.push('Çakışma bulunmadı.');
  res.issues.forEach((i, n) => {
    L.push(`${n + 1}. [${i.sev === 'kirmizi' ? 'ÇAKIŞMA' : 'DİKKAT'}] ${i.tur}: ${i.baslik}`);
    i.sinavlar.forEach(e => e && L.push(`   - ${dname(e.bolum)}: ${e.kod} ${e.ad}, ${C.fmtDate(e.tarih)} ${e.saat}${e.yer ? ', ' + e.yer : ''}`));
  });
  return L.join('\n');
}

// ---------- yükleme ----------
function curProg() { return S.me ? S.programs[docId(S.me)] : null; }
function renderUpload() {
  const p = curProg();
  $('curProg').innerHTML = !S.me ? 'Önce bölümünüzü seçin.' : p ? `Kayıtlı program: <b>${esc(p.dosya)}</b> · ${(p.exams || []).length} sınav · ${esc(new Date(p.tarih).toLocaleString('tr-TR'))}` : esc(dname(S.me)) + ' için bu dönem kayıtlı program yok.';
  $('delProg').classList.toggle('hidden', !p);
  if (!S.capDirty) {
    const c = S.me ? S.caps[docId(S.me)] : null;
    S.capDraft = c ? JSON.parse(JSON.stringify(c.rows || [])) : (S.capDraft || []);
    $('capState').textContent = c ? `Kayıtlı: ${new Set((c.rows || []).map(r => r.ogrenci)).size} öğrenci, ${(c.rows || []).length} ders` : '';
    renderCapTbl();
  }
}
const EXCOLS = [['kod', 'Kod', 90], ['ad', 'Ders adı', 220], ['hoca', 'Öğretim elemanı', 200], ['ogr', 'Öğr.', 56], ['tarih', 'Tarih', 140], ['saat', 'Saat', 84], ['sure', 'Süre (dk)', 70], ['yer', 'Derslikler', 190], ['gozetmen', 'Gözetmenler', 220]];
function renderProgTbl() {
  const P = S.prev;
  $('progPrev').classList.toggle('hidden', !P);
  if (!P) return;
  const warn = P.exams.filter(e => !e.saat || !e.sureVar).length;
  $('progNotes').innerHTML = `<p><b>${esc(P.dosya)}</b>: ${P.exams.length} sınav okundu.${warn ? ` ${warn} satırda saat ya da süre okunamadı (60 dk varsayıldı); kontrol edin.` : ''}</p>` + P.notes.map(n => `<div class="banner">${esc(n)}</div>`).join('');
  $('progTbl').innerHTML = `<thead><tr>${EXCOLS.map(c => `<th style="min-width:${c[2]}px">${c[1]}</th>`).join('')}<th></th></tr></thead><tbody>` +
    P.exams.map((e, i) => `<tr>${EXCOLS.map(([k]) => `<td><input data-i="${i}" data-k="${k}" type="${k === 'tarih' ? 'date' : k === 'saat' ? 'time' : 'text'}" value="${esc(e[k])}" aria-label="${k}"></td>`).join('')}<td><button data-del="${i}" aria-label="Satırı sil">Sil</button></td></tr>`).join('') + '</tbody>';
}
async function readProgram(file) {
  const buf = await file.arrayBuffer();
  const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
  if (isPdf) {
    if (!window.pdfjsLib) throw new Error('PDF okuyucu yüklenemedi.');
    return C.parseProgramPdf(new Uint8Array(buf), pdfjsLib);
  }
  return C.parseProgramDocx(buf, JSZip, DOMParser);
}
async function onProgFile(file) {
  if (!file) return;
  if (!S.me) { toast('Önce bölümünüzü seçin.'); askDept(); return; }
  toast('Okunuyor: ' + file.name);
  try {
    const r = await readProgram(file);
    if (!r.exams.length) { toast('Dosyada dekanlık formatında sınav satırı bulunamadı.'); return; }
    S.prev = { dosya: file.name, exams: r.exams, notes: r.notes || [] };
    renderProgTbl(); snap();
  } catch (e) { toast('Dosya okunamadı: ' + (e.message || e)); }
}
async function saveProg() {
  const P = S.prev; if (!P || !S.me) return;
  const exams = P.exams.map(e => {
    const c = C.splitCourse((e.kod ? e.kod + ' ' : '') + (e.ad || ''));
    return { kod: e.kod || c.kod, ad: e.ad, kodlar: C.codesIn((e.kod || '') + ' ' + (e.ad || '')), hoca: e.hoca || '', ogr: String(e.ogr || ''), tarih: e.tarih, saat: e.saat, sure: +e.sure || 60, sureVar: true, yer: e.yer || '', gozetmen: e.gozetmen || '' };
  }).filter(e => e.tarih);
  $('saveProg').disabled = true;
  try {
    await Store.set('programlar/' + docId(S.me), { donem: S.ayar.donem, bolum: S.me, dosya: P.dosya, tarih: new Date().toISOString(), yukleyen: S.uid || '', exams, notlar: P.notes });
    S.prev = null; renderProgTbl(); snap(); toast('Program kaydedildi. Rapor güncellendi.'); location.hash = 'kontrol';
  } catch (e) { writeErr(e); }
  $('saveProg').disabled = false;
}

const CAPCOLS = [['ogrenci', 'Öğrenci', 170], ['bolumId', 'Dersi veren bölüm', 170], ['ders', 'Ders (kod ve/veya ad)', 240], ['tarih', 'Tarih (listede varsa)', 140], ['saat', 'Saat', 90]];
function renderCapTbl() {
  const R = S.capDraft || [];
  const opts = id => '<option value="">—</option>' + S.depts.map(d => `<option value="${esc(d.id)}" ${d.id === id ? 'selected' : ''}>${esc(d.kisa || d.ad)}</option>`).join('');
  $('capTbl').innerHTML = `<thead><tr>${CAPCOLS.map(c => `<th style="min-width:${c[2]}px">${c[1]}</th>`).join('')}<th></th></tr></thead><tbody>` +
    (R.length ? R.map((r, i) => `<tr>${CAPCOLS.map(([k]) => `<td>${k === 'bolumId' ? `<select data-i="${i}" data-k="${k}" aria-label="Bölüm">${opts(r.bolumId)}</select>` : `<input data-i="${i}" data-k="${k}" type="${k === 'tarih' ? 'date' : k === 'saat' ? 'time' : 'text'}" value="${esc(r[k])}" aria-label="${k}">`}</td>`).join('')}<td><button data-cdel="${i}">Sil</button></td></tr>`).join('')
      : `<tr><td colspan="6" class="muted">Henüz satır yok.</td></tr>`) + '</tbody>';
}
async function onCapFile(file) {
  if (!file) return;
  try {
    const rows = await C.parseCapDocx(await file.arrayBuffer(), JSZip, DOMParser);
    if (!rows.length) { toast('Listede "Ad Soyad (Bölüm ve Bölüm)" başlıklı ders tablosu bulunamadı.'); return; }
    S.capDraft = rows.map(r => ({ ogrenci: r.ogrenci, bolumId: C.deptFor(r.bolum, S.depts) || '', bolum: r.bolum, ders: r.ders, kod: r.kod, tarih: r.tarih || '', saat: r.saat || '' }));
    S.capDirty = true; renderCapTbl(); snap();
    const miss = S.capDraft.filter(r => !r.bolumId).length;
    $('capState').textContent = `${new Set(rows.map(r => r.ogrenci)).size} öğrenci, ${rows.length} ders okundu${miss ? `; ${miss} satırda bölüm eşleşmedi, seçin` : ''}. Kaydetmeyi unutmayın.`;
  } catch (e) { toast('ÇAP listesi okunamadı: ' + (e.message || e)); }
}
async function saveCap() {
  if (!S.me) { askDept(); return; }
  const rows = (S.capDraft || []).filter(r => r.ogrenci && r.ders).map(r => ({ ogrenci: C.clean(r.ogrenci), bolumId: r.bolumId || '', bolum: r.bolumId ? (dept(r.bolumId) || {}).ad || r.bolum || '' : r.bolum || '', ders: C.clean(r.ders), kod: C.splitCourse(r.ders).kod, tarih: r.tarih || '', saat: r.saat || '' }));
  try {
    await Store.set('cap/' + docId(S.me), { donem: S.ayar.donem, bolum: S.me, rows, tarih: new Date().toISOString(), yukleyen: S.uid || '' });
    S.capDirty = false; toast('ÇAP listesi kaydedildi.'); renderUpload(); snap();
  } catch (e) { writeErr(e); }
}

// ---------- bölümler ----------
async function renderDepts() {
  const ids = Object.keys(S.koord);
  let names = {};
  if (S.user && ids.length && S.mode === 'ortak') { try { const ps = await S.user.profiles(ids); ids.forEach(i => names[i] = (ps[i] || {}).name || ''); } catch (e) { } }
  const progs = progList();
  $('deptTbl').innerHTML = `<thead><tr><th>Bölüm</th><th>Koordinatör</th><th>Program</th><th>Takip ettiği bölümler</th></tr></thead><tbody>` + S.depts.map(d => {
    const ks = ids.filter(i => S.koord[i].bolum === d.id).map(i => names[i] || 'Bir koordinatör');
    const p = progs.find(x => x.bolum === d.id);
    const chips = S.depts.filter(o => o.id !== d.id).map(o => `<button class="chip" aria-pressed="${(d.takip || []).includes(o.id)}" data-d="${esc(d.id)}" data-o="${esc(o.id)}">${esc(o.kisa || o.ad)}</button>`).join('');
    return `<tr><td><b>${esc(d.ad)}</b>${d.id === S.me ? '<br><span class="muted">sizin bölümünüz</span>' : ''}</td><td>${ks.map(esc).join(', ') || '<span class="muted">—</span>'}</td>
      <td>${p ? `<span class="chip ok"><i></i>${p.exams.length} sınav</span>` : '<span class="muted">yüklenmedi</span>'}</td>
      <td><details data-dep="${esc(d.id)}" ${openDetails.has(d.id) ? 'open' : ''}><summary>${(d.takip || []).map(dname).map(esc).join(', ') || '<span class="muted">seçilmedi</span>'}</summary><div class="chips" style="margin-top:8px">${chips}</div></details></td></tr>`;
  }).join('') + '</tbody>';
}
// açık <details> durumunu koru
const openDetails = new Set();
async function toggleFollow(did, oid) {
  const d = dept(did); if (!d) return;
  const t = new Set(d.takip || []); t.has(oid) ? t.delete(oid) : t.add(oid);
  try { await Store.set('bolumler/' + did, Object.assign(strip(d), { takip: [...t] })); } catch (e) { writeErr(e); }
}

// ---------- olaylar ----------
function route() {
  const v = (location.hash || '#kontrol').slice(1);
  const ok = ['kontrol', 'yukle', 'bolumler'].includes(v) ? v : 'kontrol';
  ['kontrol', 'yukle', 'bolumler'].forEach(x => $('v-' + x).classList.toggle('hidden', x !== ok));
  document.querySelectorAll('nav a').forEach(a => { if (a.dataset.v === ok) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
addEventListener('hashchange', route); route();

$('dlgOk').onclick = () => { const v = $('dlgSel').value; $('dlgDept').close(); setMine(v); };
$('viewDept').onchange = e => { S.view = e.target.value; S.filter = null; renderReport(); };
$('scope').onchange = e => { S.scope = e.target.value; renderReport(); };
$('days').onclick = e => { const b = e.target.closest('.blk'); if (!b) return; S.filter = S.filter === b.dataset.id ? null : b.dataset.id; renderReport(); $('issues').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
$('clearFilter').onclick = () => { S.filter = null; renderReport(); };
$('copyRep').onclick = async () => {
  const t = reportText();
  try { await navigator.clipboard.writeText(t); toast('Rapor panoya kopyalandı.'); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Rapor panoya kopyalandı.'); } catch (x) { toast('Kopyalanamadı.'); } ta.remove(); }
};
function dropzone(zone, input, fn) {
  input.onchange = () => { fn(input.files[0]); input.value = ''; };
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('on'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('on'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('on'); fn(e.dataTransfer.files[0]); });
}
dropzone($('dropProg'), $('fileProg'), onProgFile);
dropzone($('dropCap'), $('fileCap'), onCapFile);
$('progTbl').addEventListener('input', e => { const t = e.target; if (t.dataset.i == null) return; S.prev.exams[+t.dataset.i][t.dataset.k] = t.value; snap(); });
$('progTbl').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; S.prev.exams.splice(+b.dataset.del, 1); renderProgTbl(); snap(); });
$('addExam').onclick = () => { S.prev.exams.push({ kod: '', ad: '', hoca: '', ogr: '', tarih: '', saat: '', sure: 60, yer: '', gozetmen: '' }); renderProgTbl(); };
$('cancelProg').onclick = () => { S.prev = null; renderProgTbl(); snap(); };
$('saveProg').onclick = saveProg;
$('delProg').onclick = async () => {
  const b = $('delProg');
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Silmek için tekrar basın'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Kayıtlı programı sil'; }, 4000); return; }
  try { await Store.del('programlar/' + docId(S.me)); toast('Program silindi.'); } catch (e) { writeErr(e); }
  b.dataset.sure = ''; b.textContent = 'Kayıtlı programı sil';
};
$('capTbl').addEventListener('input', e => { const t = e.target; if (t.dataset.i == null) return; S.capDraft[+t.dataset.i][t.dataset.k] = t.value; S.capDirty = true; snap(); });
$('capTbl').addEventListener('change', e => { const t = e.target; if (t.tagName !== 'SELECT') return; S.capDraft[+t.dataset.i][t.dataset.k] = t.value; S.capDirty = true; snap(); });
$('capTbl').addEventListener('click', e => { const b = e.target.closest('[data-cdel]'); if (!b) return; S.capDraft.splice(+b.dataset.cdel, 1); S.capDirty = true; renderCapTbl(); snap(); });
$('addCap').onclick = () => { const last = (S.capDraft || []).slice(-1)[0] || {}; (S.capDraft = S.capDraft || []).push({ ogrenci: last.ogrenci || '', bolumId: '', ders: '', tarih: '', saat: '' }); S.capDirty = true; renderCapTbl(); };
$('saveCap').onclick = saveCap;
$('deptTbl').addEventListener('click', e => { const b = e.target.closest('button[data-d]'); if (b) toggleFollow(b.dataset.d, b.dataset.o); });
$('deptTbl').addEventListener('toggle', e => { const d = e.target.dataset && e.target.dataset.dep; if (!d) return; e.target.open ? openDetails.add(d) : openDetails.delete(d); }, true);
$('addDept').onclick = async () => {
  const ad = C.clean($('newAd').value), kisa = C.clean($('newKisa').value) || ad;
  if (!ad) { toast('Bölüm adını yazın.'); return; }
  let id = C.key(ad).slice(0, 6) || 'BOLUM'; let n = 2; while (dept(id)) id = C.key(ad).slice(0, 5) + n++;
  try { await Store.set('bolumler/' + id, { ad, kisa, takip: [], sira: S.depts.length }); $('newAd').value = ''; $('newKisa').value = ''; toast(ad + ' eklendi.'); } catch (e) { writeErr(e); }
};
$('seedDepts').onclick = async () => { for (const d of DEFAULT_DEPTS) { try { await Store.set('bolumler/' + d.id, strip(d)); } catch (e) { writeErr(e); return; } } };
$('saveDonem').onclick = async () => {
  const v = C.clean($('donemIn').value); if (!v) return;
  try { await Store.set('ayarlar/genel', Object.assign({}, S.ayar, { donem: v })); toast('Dönem: ' + v); } catch (e) { writeErr(e); }
};

// sürüm yenilemesinde yarım kalan önizlemeyi geri getir
function snap() { }
const hot = window.claude && window.claude.hot;
if (hot) {
  hot.snapshot(() => ({ prev: S.prev, capDraft: S.capDirty ? S.capDraft : null }));
  hot.ready(d => { if (d && d.prev) { S.prev = d.prev; renderProgTbl(); } if (d && d.capDraft) { S.capDraft = d.capDraft; S.capDirty = true; renderCapTbl(); } });
}

start();
}
