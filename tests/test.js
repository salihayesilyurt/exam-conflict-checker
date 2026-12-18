// Çalıştırma / Run:  npm install && npm test
const assert = require('assert');
const fs = require('fs'), path = require('path');
const C = require('../core.js');
const JSZip = require('jszip');
const { DOMParser } = require('@xmldom/xmldom');
const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');
const ex = f => path.join(__dirname, '..', 'examples', f);

(async () => {
  // 1) Word ve PDF aynı sınavları vermeli / Word and PDF must give the same exams
  const d = await C.parseProgramDocx(fs.readFileSync(ex('sample_mechanical_schedule.docx')), JSZip, DOMParser);
  const p = await C.parseProgramPdf(new Uint8Array(fs.readFileSync(ex('sample_mechanical_schedule.pdf'))), pdfjs);
  assert.strictEqual(d.exams.length, 5);
  assert.strictEqual(p.exams.length, 5);
  d.exams.forEach((e, i) => ['kod', 'tarih', 'saat', 'sure'].forEach(k => assert.strictEqual(p.exams[i][k], e[k], k + ' @' + i)));

  // 2) Çakışma motoru / Conflict engine
  const H = ['Dersin Kodu ve Adı', 'Sorumlu Öğretim Elemanı', 'Öğr. Say', 'Sınav Tarihi', 'Sınav Saati', 'Sınav Süresi', 'Sınav Yeri ve Kapasitesi', 'Görevli Gözetmen'];
  const bil = C.programFromTables([[H,
    ['BİL201 Veri Yapıları', 'Öğr.Gör. A KİŞİ', '120', '29.12.2026', '16:30', '45 dakika', 'Bil-3 (40)', 'G Bir'],
    ['BİL303 İşletim Sistemleri', 'Doç.Dr. HALİL ARSLAN', '180', '30.12.2026', '13:00', '40 dakika', 'YZ-2 (60)', 'G İki'],
    ['BİL101 Algoritma', 'Doç.Dr. B KİŞİ', '140', '07.01.2027', '15:30', '75 dakika', 'YZ-3 (78)', 'G Üç']]]).exams;
  const depts = [{ id: 'BIL', ad: 'Bilgisayar Mühendisliği', takip: ['MAK'] }, { id: 'MAK', ad: 'Makine Mühendisliği', takip: ['BIL'] }];
  const caps = [{ bolum: 'BIL', rows: [
    { ogrenci: 'Örnek Öğrenci', bolumId: 'MAK', ders: 'Teknik Resim – I' },
    { ogrenci: 'Örnek Öğrenci', bolumId: 'BIL', ders: 'BİL303 İşletim Sistemleri', kod: 'BİL303' }]}];
  const r = C.check({ me: 'BIL', programs: [{ bolum: 'BIL', exams: bil }, { bolum: 'MAK', exams: d.exams }], depts, caps });
  const kinds = r.issues.filter(i => i.sev === 'kirmizi').map(i => i.tur).sort();
  assert.deepStrictEqual(kinds, ['Derslik', 'Öğretim elemanı', 'ÇAP öğrencisi'].sort());
  console.log('Tüm testler geçti / All tests passed');
})().catch(e => { console.error(e); process.exit(1); });
