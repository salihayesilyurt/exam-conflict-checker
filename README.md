# exam-conflict-checker

## Sınav çakışma kontrolü

**Türkçe** · [English](#english)

Bölüm sınav koordinatörlerinin, dekanlık formatındaki **Word (.docx)** ya da **PDF** sınav programlarını yükleyip takip ettikleri bölümlerle **çakışma kontrolü** yaptığı tarayıcı uygulaması.

- **Kurulum gerekmez.** `index.html` dosyasını açmanız ya da GitHub Pages üzerinden yayınlamanız yeterli.
- **Dosyalar hiçbir yere gönderilmez.** Word ve PDF dosyaları tarayıcıda okunur; veriler yalnızca o tarayıcıda (localStorage) saklanır.
- Kütüphaneler (JSZip, pdf.js) depoya dahildir; internet bağlantısı olmadan da çalışır.

## Ne kontrol eder?

| Renk | Durum |
|---|---|
| 🔴 Çakışma | Aynı derslik aynı saat aralığında iki bölümün sınavında |
| 🔴 Çakışma | Aynı öğretim elemanı ya da gözetmen aynı anda iki sınavda |
| 🔴 Çakışma | Bir ÇAP öğrencisinin iki sınavı aynı saat aralığında |
| 🔴 Çakışma | Kendi programınızda aynı öğretim elemanının sınavları üst üste |
| 🟡 Dikkat | ÇAP öğrencisinin iki sınavı arasında 30 dakikadan az var |
| 🟡 Dikkat | Aynı ders kodu iki bölümde farklı saatte (ortak sınav mı, ayrı şube mi?) |
| 🟡 Dikkat | Aynı ders aynı saatte aynı derslikte (ortak sınavsa derslik paylaşımını teyit edin) |
| 🟢 | Sorun yok |

Her bölüm hangi bölümleri takip edeceğini kendisi seçer ve eşleşme tek yönlüdür. Örneğin Bilgisayar Müh. Kimya, Nanoteknoloji, Elektrik-Elektronik, Makine ve Endüstri Müh.'ye bakarken, Makine Müh. yalnızca Bilgisayar ve İnşaat Müh.'ye bakabilir. "Kapsam: Tüm bölümler" seçeneği fakültenin tamamını karşılaştırır.

## Kullanım

1. Sayfayı açın ve koordinatörü olduğunuz bölümü seçin.
2. **Programımı yükle** sekmesinde dekanlık formatındaki programı (.docx ya da .pdf) bırakın. Okunan tabloyu kontrol edip gerekirse düzeltin, sonra **Programı kaydet**'e basın.
   Beklenen sütunlar: *Dersin Kodu ve Adı · Sorumlu Öğretim Elemanı · Öğr. Say · Sınav Tarihi · Sınav Saati · Sınav Süresi · Sınav Yeri ve Kapasitesi · Görevli Gözetmen*. Sütun sırası farklı olabilir; başlıklardan tanınır.
3. Aynı sekmede **ÇAP öğrenci listesini** yükleyin ya da elle girin. Word listesinin biçimi şöyle olmalı: "Ad Soyad (Bölüm A ve Bölüm B)" başlığı, altında "X Mühendisliğinden Aldığı Dersler" sütunlu bir tablo, her satırda "KOD Ders Adı: gg.aa.yyyy ss:dd". Ders kodu yoksa ders adıyla eşleştirilir.
4. **Bölümler ve eşleşmeler** sekmesinde takip ettiğiniz bölümleri işaretleyin.
5. Takip ettiğiniz bölümlerin programlarını da yükleyin: **Bölümümü değiştir** ile o bölümü seçip dosyasını yükleyin, sonra kendi bölümünüze dönün.
6. **Çakışma raporu** sekmesinde uyarıları, ÇAP öğrencilerinin durumunu ve gün gün zaman çizelgesini görürsünüz. Çizelgede bir sınava tıklayınca o sınavla ilgili uyarılar süzülür. **Raporu kopyala** düğmesi raporu metin olarak kopyalar.

> **Not:** GitHub Pages sürümünde veriler **tarayıcıya özeldir**; başka bir koordinatörün bilgisayarında görünmez. Birden fazla koordinatörün aynı verileri ortak görmesi için uygulamanın claude.ai Artifact sürümü kullanılabilir. Orada giriş Claude hesabıyla yapılır ve veriler ortak kayıtta tutulur.

> **PDF hakkında:** PDF'te birleştirilmiş hücreler ayırt edilemez. Aynı saatteki derslerin derslik ve gözetmen bilgileri birleştirilir ve önizlemede bu konuda uyarı gösterilir. Mümkünse Word dosyasını yükleyin.

## GitHub Pages'te yayınlama

1. Bu dosyaları bir depoya yükleyin (aşağıdaki listeye bakın).
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch**, Branch: `main`, klasör: `/ (root)` seçip kaydedin.
3. Birkaç dakika sonra uygulama `https://<kullanıcı-adı>.github.io/exam-conflict-checker/` adresinde açılır.

## Dosyalar

| Dosya | Görevi |
|---|---|
| `index.html` | Sayfa ve stiller |
| `app.js` | Arayüz, kayıt (localStorage), rapor |
| `core.js` | Word/PDF okuyucu ve çakışma motoru (Node'da da çalışır) |
| `jszip.min.js` | JSZip 3.10.1: .docx açmak için |
| `pdf.min.js`, `pdf.worker.min.js` | pdf.js 3.11.174: PDF metnini okumak için |
| `.nojekyll` | GitHub Pages'in dosyaları işlemeden sunması için |
| `examples/sample_mechanical_schedule.docx/.pdf` | Test için uydurulmuş örnek Makine Müh. programı |
| `tests/test.js`, `package.json` | Okuyucu ve çakışma motoru testleri (`npm install && npm test`) |

## Lisans

MIT

---

<a id="english"></a>

## Exam conflict checker

[Türkçe](#exam-conflict-checker) · **English**

A browser app where each department's exam coordinator uploads their exam schedule (**Word .docx** or **PDF**, in the faculty dean's office format) and checks it for **conflicts** against the departments they follow.

- **No installation.** Open `index.html` or serve it with GitHub Pages.
- **Nothing is uploaded anywhere.** Word and PDF files are read in the browser, and data is stored only in that browser (localStorage).
- Libraries (JSZip, pdf.js) are bundled in the repository, so the app works offline.

## What it checks

| Colour | Case |
|---|---|
| 🔴 Conflict | The same room is used by two departments in overlapping time slots |
| 🔴 Conflict | The same instructor or invigilator is assigned to two exams at once |
| 🔴 Conflict | A double-major (ÇAP) student has two exams that overlap |
| 🔴 Conflict | Within your own schedule, one instructor has overlapping exams |
| 🟡 Warning | A double-major student has less than 30 minutes between two exams |
| 🟡 Warning | The same course code appears in two departments at different times (joint exam or separate section?) |
| 🟡 Warning | The same course is in the same room at the same time (confirm room sharing for a joint exam) |
| 🟢 | No issue |

Each department chooses which departments it follows, and the relation is one-way. For example, Computer Engineering may follow Chemical, Nanotechnology, Electrical-Electronics, Mechanical and Industrial Engineering, while Mechanical Engineering follows only Computer and Civil Engineering. "Scope: all departments" compares the whole faculty.

## Usage

1. Open the page and pick the department you coordinate.
2. On **Programımı yükle** (upload), drop the schedule (.docx or .pdf). Review and correct the parsed table if needed, then press **Programı kaydet** (save).
   Expected columns: *Course code and name · Instructor · No. of students · Date · Time · Duration · Rooms and capacity · Invigilators*. Column order may vary, because columns are recognised by their (Turkish) headers.
3. On the same tab, upload or type the **double-major (ÇAP) student list**. The Word list format is: a heading "Name Surname (Department A and Department B)", then a table with one column per department, and each line "CODE Course name: dd.mm.yyyy hh:mm". Courses without a code are matched by name.
4. On **Bölümler ve eşleşmeler** (departments), tick the departments you follow.
5. Upload the schedules of the departments you follow too: use **Bölümümü değiştir** (change my department) to switch to that department, upload its file, then switch back to your own department.
6. **Çakışma raporu** (report) lists the warnings, each double-major student's status, and a day-by-day timeline. Click an exam on the timeline to filter its warnings. **Raporu kopyala** copies the report as text.

> **Note:** On GitHub Pages, data is **private to each browser** and does not appear on another coordinator's computer. For several coordinators to share the same data, use the claude.ai Artifact version of the app. There, people sign in with their Claude account and data is kept in a shared store.

> **About PDF:** Merged cells cannot be detected in a PDF. Rooms and invigilators of courses held at the same time are combined, and the preview shows a notice about it. Upload the Word file when possible.

## Publishing on GitHub Pages

1. Push these files to a repository (see the list above).
2. Go to **Settings → Pages → Build and deployment → Source: Deploy from a branch**, choose Branch `main` and folder `/ (root)`, and save.
3. After a few minutes the app is live at `https://<username>.github.io/exam-conflict-checker/`.

## License

MIT
