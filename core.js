/* Sınav çakışma kontrolü: okuyucular ve çakışma motoru.
   Tarayıcıda window.Cakisma olarak, Node'da module.exports olarak kullanılır. */
(function (root) {
  'use strict';

  // ---------- Metin yardımcıları ----------
  const TRMAP = { 'İ': 'I', 'I': 'I', 'Ş': 'S', 'Ğ': 'G', 'Ü': 'U', 'Ö': 'O', 'Ç': 'C', 'Â': 'A', 'Î': 'I', 'Û': 'U' };
  function up(s) { return String(s || '').toLocaleUpperCase('tr-TR'); }
  function key(s) { // karşılaştırma anahtarı: büyük harf, Türkçe karakter sadeleştirilmiş, yalnız harf+rakam
    return up(s).replace(/[İIŞĞÜÖÇÂÎÛ]/g, c => TRMAP[c] || c).replace(/[^A-Z0-9]/g, '');
  }
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  const CODE_RE = /(^|[^A-Za-zÇĞİÖŞÜçğıöşü0-9])([A-ZÇĞİÖŞÜ]{2,5}) ?(\d{3,4}[A-Z]?)(?=$|[^A-Za-z0-9ÇĞİÖŞÜçğıöşü])/g;
  function codesIn(text) {
    const out = []; let m; CODE_RE.lastIndex = 0;
    while ((m = CODE_RE.exec(String(text || '')))) out.push(m[2] + m[3]);
    return out;
  }
  function codeKey(c) { return key(c); }
  // "BİL309 Olasılık ve İstatistik" -> {kod:"BİL309", ad:"Olasılık ve İstatistik", kodlar:[...]}
  function splitCourse(text) {
    const t = clean(text);
    const kodlar = codesIn(t);
    const m = t.match(/^([A-ZÇĞİÖŞÜ]{2,5}) ?(\d{3,4}[A-Z]?)\s+(.*)$/);
    if (m) return { kod: m[1] + m[2], ad: clean(m[3]), kodlar };
    return { kod: kodlar[0] || '', ad: t, kodlar };
  }
  function nameKey(ad) { // ders adı karşılaştırması: kod, yıldız ve romen rakamı ayırıcıları sadeleşir
    return key(String(ad || '').replace(CODE_RE, ' ').replace(/\*/g, ''));
  }

  // ---------- Tarih / saat ----------
  function parseDate(s) {
    const m = String(s || '').match(/(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})/);
    if (!m) return null;
    return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  }
  function parseTime(s) {
    const m = String(s || '').match(/(\d{1,2})[:.](\d{2})/);
    if (!m) return null;
    return m[1].padStart(2, '0') + ':' + m[2];
  }
  function parseDur(s) {
    const t = String(s || '');
    let m = t.match(/(\d+)\s*(dk|dakika|min)/i); if (m) return +m[1];
    m = t.match(/(\d+(?:[.,]\d+)?)\s*(saat|sa)\b/i); if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 60);
    m = t.match(/^\s*(\d{2,3})\s*$/); if (m) return +m[1];
    return null;
  }
  function toMin(date, time) {
    if (!date || !time) return null;
    const [y, mo, d] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number);
    return Date.UTC(y, mo - 1, d, h, mi) / 60000;
  }
  const GUN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  function fmtDate(iso, withDay) {
    if (!iso) return '?';
    const [y, m, d] = iso.split('-');
    const g = withDay ? ' ' + GUN[new Date(Date.UTC(+y, +m - 1, +d)).getUTCDay()] : '';
    return d + '.' + m + '.' + y + g;
  }
  function addMin(time, n) {
    const [h, m] = time.split(':').map(Number); const t = h * 60 + m + n;
    return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  }

  // ---------- Kişi ve derslik adları ----------
  const UNVAN = /(PROF\.?\s*DR\.?|DOÇ\.?\s*DR\.?|DR\.?\s*ÖĞR\.?\s*(ÜYESİ|ÜY\.?)|ÖĞR\.?\s*GÖR\.?\s*(DR\.?)?|ARŞ\.?\s*GÖR\.?\s*(DR\.?)?|DR\.?|DOÇ\.?|PROF\.?)/g;
  function people(text) {
    return String(text || '').split(/\n|\/|,|;| ve /).map(p => {
      const k = key(up(p).replace(UNVAN, ' '));
      return k.length >= 5 ? { ad: clean(p), k } : null;
    }).filter(Boolean);
  }
  function rooms(text) {
    return String(text || '').split(/\n|\/|,|;|\+/).map(r => {
      const ad = clean(r.replace(/\(\s*\d+\s*\)/g, ''));
      const k = key(ad);
      return k.length >= 2 && !/^\d+$/.test(k) ? { ad, k } : null;
    }).filter(Boolean);
  }

  // ---------- Sütun eşleştirme ----------
  const FIELDS = ['ders', 'hoca', 'ogr', 'tarih', 'saat', 'sure', 'yer', 'gozetmen'];
  function fieldOf(h) {
    const k = key(h);
    if (/GOZETMEN|GOREVLI/.test(k)) return 'gozetmen';
    if (/TARIH/.test(k)) return 'tarih';
    if (/SURE/.test(k)) return 'sure';
    if (/SAAT/.test(k)) return 'saat';
    if (/YER|DERSLIK|SALON|KAPASITE/.test(k)) return 'yer';
    if (/SORUMLU|OGRETIM|HOCA|ELEMANI|UYESI/.test(k)) return 'hoca';
    if (/SAY|OGRSAY|MEVCUT|KISI/.test(k)) return 'ogr';
    if (/DERS|KOD/.test(k)) return 'ders';
    return null;
  }

  function rowToExam(get) {
    const dersTxt = get('ders');
    const tarih = parseDate(get('tarih'));
    const saat = parseTime(get('saat'));
    if (!clean(dersTxt) || !tarih) return null;
    const c = splitCourse(dersTxt.replace(/\n/g, ' '));
    const sureRaw = parseDur(get('sure'));
    return {
      kod: c.kod, ad: c.ad, kodlar: c.kodlar,
      hoca: clean(get('hoca').replace(/\n/g, ' / ')),
      ogr: (String(get('ogr')).match(/\d+/) || [''])[0],
      tarih, saat: saat || '', sure: sureRaw || 60, sureVar: !!sureRaw,
      yer: rooms(get('yer')).map(r => r.ad).join(' / ') || '',
      yerHam: clean(get('yer').replace(/\n/g, ' / ')),
      gozetmen: clean(get('gozetmen').replace(/\n/g, ' / '))
    };
  }

  // ---------- Word (.docx) ----------
  function childEls(node, name) {
    const out = []; const ch = node.childNodes || [];
    for (let i = 0; i < ch.length; i++) if (ch[i].nodeType === 1 && (!name || ch[i].nodeName === name)) out.push(ch[i]);
    return out;
  }
  function paraText(p) {
    let s = ''; const walk = n => {
      const ch = n.childNodes || [];
      for (let i = 0; i < ch.length; i++) {
        const c = ch[i]; if (c.nodeType !== 1) continue;
        if (c.nodeName === 'w:t') s += c.textContent;
        else if (c.nodeName === 'w:tab') s += ' ';
        else if (c.nodeName === 'w:br' || c.nodeName === 'w:cr') s += '\n';
        else walk(c);
      }
    }; walk(p); return s;
  }
  function cellText(tc) {
    const ps = []; const walk = n => childEls(n).forEach(c => {
      if (c.nodeName === 'w:p') ps.push(paraText(c)); else if (c.nodeName !== 'w:tcPr') walk(c);
    });
    walk(tc); return ps.map(x => x.trim()).filter(Boolean).join('\n');
  }
  function tableRows(tbl) {
    const out = [];
    childEls(tbl, 'w:tr').forEach(tr => {
      const cells = []; const prev = out[out.length - 1] || [];
      childEls(tr).forEach(c => {
        const tcs = c.nodeName === 'w:tc' ? [c] : c.nodeName === 'w:sdt' ? childEls(c).flatMap(x => childEls(x, 'w:tc')) : [];
        tcs.forEach(tc => {
          const pr = childEls(tc, 'w:tcPr')[0];
          const gs = pr && childEls(pr, 'w:gridSpan')[0];
          const vm = pr && childEls(pr, 'w:vMerge')[0];
          const span = gs ? +(gs.getAttribute('w:val') || 1) : 1;
          const cont = vm && (vm.getAttribute('w:val') || 'continue') === 'continue';
          const idx = cells.length;
          cells.push(cont ? (prev[idx] || '') : cellText(tc));
          for (let i = 1; i < span; i++) cells.push('');
        });
      });
      out.push(cells);
    });
    return out;
  }
  // gövdedeki paragraf ve tabloları sırasıyla verir
  function bodyBlocks(xml, DP) {
    const doc = new DP().parseFromString(xml, 'text/xml');
    const body = doc.getElementsByTagName('w:body')[0];
    const out = [];
    const walk = n => childEls(n).forEach(c => {
      if (c.nodeName === 'w:p') out.push({ t: 'p', text: clean(paraText(c)) });
      else if (c.nodeName === 'w:tbl') out.push({ t: 'tbl', rows: tableRows(c) });
      else if (c.nodeName === 'w:sdt' || c.nodeName === 'w:sdtContent') walk(c);
    });
    walk(body); return out;
  }

  function programFromTables(tables) {
    const exams = []; const notes = [];
    let found = false;
    tables.forEach(rows => {
      let cols = null;
      rows.forEach(r => {
        const fields = r.map(fieldOf);
        if (fields.filter(Boolean).length >= 3 && fields.includes('tarih')) {
          cols = {}; fields.forEach((f, i) => { if (f && !(f in cols)) cols[f] = i; });
          found = true; return;
        }
        if (!cols) { // başlıksız tablo: dekanlık sırası varsayılır
          if (r.length >= 6 && r.some(c => parseDate(c))) { cols = {}; FIELDS.forEach((f, i) => cols[f] = i); found = true; } else return;
        }
        const ex = rowToExam(f => cols[f] == null ? '' : (r[cols[f]] || ''));
        if (ex) exams.push(ex);
      });
    });
    if (!found) notes.push('Dekanlık formatında bir tablo bulunamadı (Sınav Tarihi sütunu yok).');
    return { exams, notes };
  }

  async function readDocx(buf, JSZip, DP) {
    const zip = await JSZip.loadAsync(buf);
    const f = zip.file('word/document.xml');
    if (!f) throw new Error('Bu dosya bir Word (.docx) belgesi gibi görünmüyor.');
    return bodyBlocks(await f.async('string'), DP || root.DOMParser);
  }

  async function parseProgramDocx(buf, JSZip, DP) {
    const blocks = await readDocx(buf, JSZip, DP);
    const r = programFromTables(blocks.filter(b => b.t === 'tbl').map(b => b.rows));
    r.title = blocks.filter(b => b.t === 'p' && b.text).slice(0, 3).map(b => b.text).join(' · ');
    return r;
  }

  // ---------- PDF ----------
  async function pdfLines(pdfjs, data) {
    const doc = await pdfjs.getDocument({ data }).promise;
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const pg = await doc.getPage(p); const tc = await pg.getTextContent();
      const items = tc.items.filter(it => it.str && it.str.trim())
        .map(it => ({ x: it.transform[4], y: it.transform[5], w: it.width, s: it.str }));
      // satırlara ayır (y yakınlığı)
      items.sort((a, b) => b.y - a.y || a.x - b.x);
      const lines = [];
      items.forEach(it => {
        const L = lines.find(l => Math.abs(l.y - it.y) < 2.5);
        if (L) L.items.push(it); else lines.push({ y: it.y, items: [it] });
      });
      lines.forEach(l => l.items.sort((a, b) => a.x - b.x));
      pages.push(lines);
    }
    return pages;
  }

  const TITLE_RE = /^(Prof|Doç|Dr|Öğr|Arş)[.\s]/i;
  function programFromPdfPages(pages) {
    const exams = []; const notes = []; let cols = null; let title = '';
    let cur = null, lastY = null;
    const colOf = it => { let c = null; (cols || []).forEach(cc => { if (it.x >= cc.x - 4) c = cc; }); return c; };
    const isAnchor = l => l.items.some(it => /^\s*\d{1,2}\s*\.\s*\d{1,2}\s*\.\s*\d{2,4}/.test(it.s) && (!cols || (colOf(it) || {}).f === 'tarih'));
    const flush = () => {
      if (!cur) return;
      rowsDone.push({ c: cur, tarih: parseDate((cur.tarih || []).join('')), saat: parseTime((cur.saat || []).join('')) });
      cur = null;
    };
    const rowsDone = [];
    pages.forEach((lines, pi) => {
      const firstA = lines.findIndex(isAnchor);
      let hi = -1;
      for (let i = 0; i < (firstA < 0 ? lines.length : firstA); i++) if (lines[i].items.length >= 4) { hi = i; break; }
      let headEnd = -1;
      if (hi >= 0) {
        const head = lines.slice(hi, firstA < 0 ? hi + 4 : firstA);
        const starts = lines[hi].items.map(it => ({ x: it.x, txt: '' })).sort((a, b) => a.x - b.x);
        head.forEach(l => l.items.forEach(it => {
          let best = null; starts.forEach(s => { if (it.x >= s.x - 4) best = s; });
          if (best) best.txt += ' ' + it.s;
        }));
        const cs = []; const seen = {};
        starts.forEach(s => { const f = fieldOf(s.txt); if (f && !seen[f]) { seen[f] = 1; cs.push({ x: s.x, f }); } });
        if (cs.length >= 4 && seen.tarih) {
          cols = cs; headEnd = hi + head.length - 1;
          if (pi === 0) title = lines.slice(0, hi).map(l => l.items.map(i => i.s).join(' ')).join(' · ').slice(0, 200);
        }
      }
      if (!cols) return;
      lastY = null; // sayfa değişti: başlık tekrar ediyorsa önceki satır bu sayfada devam edebilir
      lines.forEach((l, li) => {
        if (li <= headEnd) return;
        const anchor = isAnchor(l);
        if (anchor) { flush(); cur = { _t: null, _s: null }; }
        else if (!cur || (lastY != null && lastY - l.y > 16) || !l.items.every(it => cols.some(cc => Math.abs(it.x - cc.x) < 5))) { flush(); lastY = null; return; }
        lastY = l.y;
        l.items.forEach(it => {
          const c = colOf(it);
          if (!c) return;
          const arr = cur[c.f] = cur[c.f] || [];
          if (c.f === 'hoca' && arr.length && !TITLE_RE.test(it.s.trim())) arr[arr.length - 1] += ' ' + it.s;
          else if (c.f === 'ders' && arr.length) arr[arr.length - 1] += ' ' + it.s;
          else if (/tarih|saat|sure|ogr/.test(c.f) && arr.length) arr[arr.length - 1] += it.s;
          else arr.push(it.s);
        });
      });
    });
    flush();
    // PDF'te birleşik hücreler satırlar arasında dağılır: aynı tarih ve saatte ardışık satırların
    // derslik ve gözetmenleri birleştirilir (önizlemede düzeltilebilir).
    let merged = 0;
    for (let i = 0; i < rowsDone.length;) {
      let j = i; while (j + 1 < rowsDone.length && rowsDone[j + 1].tarih === rowsDone[i].tarih && rowsDone[j + 1].saat === rowsDone[i].saat) j++;
      if (j > i) {
        const g = rowsDone.slice(i, j + 1);
        ['yer', 'gozetmen'].forEach(f => { const u = []; g.forEach(r => (r.c[f] || []).forEach(x => { if (!u.includes(x)) u.push(x); })); g.forEach(r => r.c[f] = u); });
        merged++;
      }
      i = j + 1;
    }
    if (merged) notes.push(merged + ' oturumda aynı saatte birden çok ders var; PDF birleşik hücreleri ayırt edemediği için bu derslerin derslik ve gözetmenleri birleştirildi. Gerekirse önizlemede düzeltin.');
    rowsDone.forEach(r => {
      const ex = rowToExam(f => (r.c[f] || []).join('\n'));
      if (ex) exams.push(ex);
    });
    if (!cols) notes.push('PDF içinde dekanlık formatında bir başlık satırı bulunamadı.');
    return { exams, notes, title };
  }

  async function parseProgramPdf(data, pdfjs) {
    return programFromPdfPages(await pdfLines(pdfjs, data));
  }

  // ---------- ÇAP listesi (.docx) ----------
  // Biçim: "Ad Soyad (Bölüm A ve Bölüm B)" paragrafı + iki sütunlu tablo
  // ("X Mühendisliğinden Aldığı Dersler" | ...), her satırda "KOD Ad: gg.aa.yyyy ss:dd".
  function deptLabel(h) {
    return clean(String(h).replace(/(Mühendisliğinden|Mühendisliği'nden|Bölümünden|Bölümü'nden|Programından)?\s*Aldığı\s*Dersler.*/i, '')
      .replace(/Mühendisliğinden/i, 'Mühendisliği'));
  }
  function parseCapBlocks(blocks) {
    const rows = []; let student = null;
    blocks.forEach(b => {
      if (b.t === 'p') {
        const m = b.text.match(/^([^()]{3,60}?)\s*\(([^()]+)\)\s*$/);
        if (m && !/aldığı ders/i.test(b.text)) student = clean(m[1]);
        return;
      }
      if (!student || !b.rows.length) return;
      const head = b.rows[0].map(deptLabel);
      b.rows.slice(1).forEach(r => r.forEach((cell, ci) => {
        String(cell).split('\n').map(clean).filter(Boolean).forEach(line => {
          const dm = line.match(/^(.*?)\s*:\s*(\d{1,2}\s*\.\s*\d{1,2}\s*\.\s*\d{4})\s*(\d{1,2}[:.]\d{2})?\s*$/);
          const txt = dm ? dm[1] : line.replace(/:\s*$/, '');
          const c = splitCourse(txt);
          rows.push({ ogrenci: student, bolum: head[ci] || '', ders: clean(txt), kod: c.kod,
            tarih: dm ? parseDate(dm[2]) : '', saat: dm && dm[3] ? parseTime(dm[3]) : '' });
        });
      }));
      student = null;
    });
    return rows;
  }
  async function parseCapDocx(buf, JSZip, DP) { return parseCapBlocks(await readDocx(buf, JSZip, DP)); }

  // ---------- Bölüm eşleme ----------
  function deptFor(label, depts) {
    const k = key(label); if (!k) return null;
    let best = null, bestLen = 0;
    depts.forEach(d => {
      const names = [d.ad, d.kisa].concat(d.diger || []).filter(Boolean);
      names.forEach(n => {
        const nk = key(n); const first = key(String(n).split(/[\s-]/)[0]);
        let L = 0;
        if (nk === k) L = 100;
        else if (first.length >= 4 && k.startsWith(first.slice(0, Math.max(4, first.length - 1)))) L = first.length;
        if (L > bestLen) { bestLen = L; best = d.id; }
      });
    });
    return best;
  }

  // ---------- Çakışma motoru ----------
  // programs: [{bolum, exams}], depts: [{id, ad, takip:[]}], caps: [{bolum, rows}]
  function prepare(programs) {
    const all = [];
    programs.forEach(p => (p.exams || []).forEach((e, i) => {
      const s = toMin(e.tarih, e.saat);
      all.push(Object.assign({}, e, {
        id: p.bolum + '#' + i, bolum: p.bolum, s, e: s == null ? null : s + (+e.sure || 60),
        ck: (e.kodlar && e.kodlar.length ? e.kodlar : [e.kod]).filter(Boolean).map(codeKey),
        nk: nameKey(e.ad), rk: rooms(e.yer || e.yerHam), hk: people(e.hoca), gk: people(e.gozetmen)
      }));
    }));
    return all;
  }
  const overlap = (a, b) => a.s != null && b.s != null && a.s < b.e && b.s < a.e;
  const sameExam = (a, b) => a.s === b.s && a.ck.some(c => b.ck.includes(c));
  const shared = (A, B) => A.filter(x => B.some(y => y.k === x.k)).map(x => x.ad);

  function findCourse(item, dept, ex) {
    const ck = item.kod ? codeKey(item.kod) : null;
    const nk = nameKey(item.ders);
    const near = (a, b) => a === b || (Math.min(a.length, b.length) >= 8 && Math.min(a.length, b.length) / Math.max(a.length, b.length) >= 0.75 && (a.startsWith(b) || b.startsWith(a)));
    const inPool = pool => (ck && pool.find(e => e.ck.includes(ck))) || (!ck && nk.length >= 6 && pool.find(e => e.nk && near(e.nk, nk))) || null;
    if (dept) { const h = inPool(ex.filter(e => e.bolum === dept)); if (h) return { hit: h, how: 'program' }; }
    if (item.tarih && item.saat) return null; // listedeki tarih kullanılacak
    const h = ck ? inPool(ex.filter(e => e.bolum !== dept)) : null;
    return h ? { hit: h, how: 'baska' } : null;
  }

  function check(opts) {
    const { me, programs, depts, caps, scope } = opts;
    const minGap = opts.minGap == null ? 30 : opts.minGap;
    const dmap = {}; depts.forEach(d => dmap[d.id] = d);
    const mine = dmap[me] || { id: me, takip: [] };
    const watch = scope === 'all' ? depts.map(d => d.id).filter(id => id !== me) : (mine.takip || []);
    const inScope = new Set([me].concat(watch));
    const ex = prepare(programs.filter(p => inScope.has(p.bolum)));
    const exAll = prepare(programs);
    const issues = [];
    const push = (sev, tur, baslik, detay, sinavlar) => issues.push({ sev, tur, baslik, detay, sinavlar });

    const my = ex.filter(e => e.bolum === me);
    const other = ex.filter(e => e.bolum !== me);
    my.forEach(a => other.forEach(b => {
      if (!overlap(a, b)) {
        if (a.ck.some(c => b.ck.includes(c)) && a.s != null && b.s != null && a.s !== b.s)
          push('sari', 'Ortak ders', a.kod + ' iki bölümde farklı zamanda',
            'Aynı ders kodu ' + (dmap[b.bolum] || {}).ad + ' programında da var ama saat farklı. Ortak sınavsa tek zamanda olmalı; ayrı şubeyse sorun yok.', [a, b]);
        return;
      }
      const same = sameExam(a, b);
      const r = shared(a.rk, b.rk);
      if (r.length) push(same ? 'sari' : 'kirmizi', 'Derslik', r.join(', ') + ' aynı anda iki sınavda',
        same ? 'Aynı ders aynı saatte; ortak sınavsa derslik paylaşımını teyit edin.' : 'Derslik iki bölüm tarafından aynı saat aralığında kullanılıyor.', [a, b]);
      if (same) return;
      const h = shared(a.hk, b.hk);
      if (h.length) push('kirmizi', 'Öğretim elemanı', h.join(', ') + ' aynı anda iki sınavda', 'Sorumlu öğretim elemanı iki bölümün sınavlarında aynı saat aralığında görünüyor.', [a, b]);
      const g = shared(a.gk, b.gk);
      if (g.length) push('kirmizi', 'Gözetmen', g.join(', ') + ' aynı anda iki sınavda', 'Gözetmen iki bölümün sınavlarına aynı saat aralığında yazılmış.', [a, b]);
    }));
    // bölüm içi: aynı öğretim elemanı, farklı ders, örtüşen ve farklı başlangıçlı sınavlar
    my.forEach((a, i) => my.slice(i + 1).forEach(b => {
      if (!overlap(a, b) || a.s === b.s) return;
      const h = shared(a.hk, b.hk);
      if (h.length) push('kirmizi', 'Öğretim elemanı', h.join(', ') + ' iki sınavda üst üste', 'Kendi programınızda aynı öğretim elemanının sınavları örtüşüyor.', [a, b]);
    }));

    // ÇAP öğrencileri
    const ogr = {};
    (caps || []).forEach(c => (c.rows || []).forEach(r => {
      const k = key(r.ogrenci); if (!k) return;
      (ogr[k] = ogr[k] || { ad: r.ogrenci, dersler: [], kaynak: new Set() }).dersler.push(r);
      ogr[k].kaynak.add(c.bolum);
    }));
    const capOut = [];
    Object.values(ogr).forEach(o => {
      const items = o.dersler.map(r => {
        const dept = r.bolumId || deptFor(r.bolum, depts);
        const f = findCourse(r, dept, exAll); const hit = f && f.hit;
        let s = null, e = null, src = 'yok', ref = null;
        if (hit && hit.s != null) { s = hit.s; e = hit.e; src = f.how; ref = hit; }
        else if (r.tarih && r.saat) { s = toMin(r.tarih, r.saat); e = s + 60; src = 'liste'; }
        return { r, dept, s, e, src, ref, durum: 'yesil', notlar: [], mine: dept === me };
      });
      const depSet = new Set(items.map(i => i.dept).filter(Boolean));
      if (!depSet.has(me) && !o.kaynak.has(me)) return;
      items.forEach((a, i) => items.slice(i + 1).forEach(b => {
        if (a.s == null || b.s == null) return;
        if (a.ref && b.ref && a.ref.id === b.ref.id) return;
        if (scope !== 'all' && !a.mine && !b.mine) return; // yalnız kendi bölümünüzle ilgili çiftler
        const nameA = a.r.ders, nameB = b.r.ders;
        const x = { id: 'cap', bolum: a.dept, kod: a.r.kod, ad: nameA, s: a.s, e: a.e, tarih: '', saat: '' };
        if (a.s < b.e && b.s < a.e) {
          a.durum = b.durum = 'kirmizi';
          a.notlar.push(nameB); b.notlar.push(nameA);
          push('kirmizi', 'ÇAP öğrencisi', o.ad + ': ' + nameA + ' ↔ ' + nameB, 'Öğrencinin iki sınavı aynı saat aralığında.', [a.ref || capExam(a), b.ref || capExam(b)]);
        } else {
          const gap = a.s < b.s ? b.s - a.e : a.s - b.e;
          if (gap < minGap && Math.floor(a.s / 1440) === Math.floor(b.s / 1440)) {
            if (a.durum !== 'kirmizi') a.durum = 'sari'; if (b.durum !== 'kirmizi') b.durum = 'sari';
            a.notlar.push(nameB + ' (' + gap + ' dk ara)'); b.notlar.push(nameA + ' (' + gap + ' dk ara)');
            push('sari', 'ÇAP öğrencisi', o.ad + ': ' + nameA + ' → ' + nameB + ' arasında ' + gap + ' dk', 'Sınavlar çakışmıyor ama arada derslik değiştirmek için yeterli zaman yok.', [a.ref || capExam(a), b.ref || capExam(b)]);
          }
        }
      }));
      items.forEach(it => { if (it.s == null) it.durum = 'gri'; });
      capOut.push({ ad: o.ad, items });
    });
    function capExam(it) {
      const d = new Date(it.s * 60000);
      return { bolum: it.dept, kod: it.r.kod, ad: it.r.ders.replace(it.r.kod, '').trim(), tarih: d.toISOString().slice(0, 10), saat: d.toISOString().slice(11, 16), sure: 60, kaynak: 'ÇAP listesi' };
    }
    const order = { kirmizi: 0, sari: 1 };
    issues.sort((a, b) => order[a.sev] - order[b.sev] || (a.sinavlar[0].s || 0) - (b.sinavlar[0].s || 0));
    const flag = {}; issues.forEach(i => i.sinavlar.forEach(e => { if (e && e.id) { if (flag[e.id] !== 'kirmizi') flag[e.id] = i.sev; } }));
    return { issues, exams: ex, flag, cap: capOut, watch, loaded: new Set(programs.map(p => p.bolum)) };
  }

  const api = { key, clean, up, codesIn, splitCourse, parseDate, parseTime, parseDur, toMin, fmtDate, addMin,
    people, rooms, fieldOf, programFromTables, parseProgramDocx, parseProgramPdf, programFromPdfPages, pdfLines,
    parseCapDocx, parseCapBlocks, deptFor, check, prepare, nameKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Cakisma = api;
})(typeof window !== 'undefined' ? window : globalThis);
