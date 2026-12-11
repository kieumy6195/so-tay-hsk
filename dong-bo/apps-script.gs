/* Sổ Tay HSK – máy chủ đồng bộ riêng (Google Apps Script)
   Dữ liệu lưu trong 1 file JSON trên Google Drive của chính bạn. */

// BƯỚC 4: dán link Ứng dụng web (đuôi /exec) vào giữa hai dấu nháy rồi bấm Lưu
const URL_WEB = '';

const FILE = 'so-tay-hsk-dong-bo.json';

function doPost(e) {
  let out;
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const key = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!key || b.key !== key) throw new Error('sai mã');
    if (b.action === 'get') out = { ok: true, data: read_() };
    else if (b.action === 'put') { write_(b.data || {}); out = { ok: true }; }
    else throw new Error('sai lệnh');
  } catch (err) {
    out = { ok: false, err: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Sổ Tay HSK – máy chủ đồng bộ đang chạy ✓');
}

// BƯỚC 5: chọn hàm này trên thanh công cụ rồi bấm Chạy → chép mã HSKSYNC1:… trong Nhật ký thực thi
function layMa() {
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(URL_WEB.trim())) {
    console.log('⚠️ Chưa dán link Ứng dụng web (đuôi /exec) vào dòng URL_WEB ở đầu file. Dán xong bấm Lưu rồi chạy lại.');
    return;
  }
  const p = PropertiesService.getScriptProperties();
  let key = p.getProperty('KEY');
  if (!key) { key = Utilities.getUuid().replace(/-/g, ''); p.setProperty('KEY', key); }
  file_(); // tạo sẵn file dữ liệu
  const code = 'HSKSYNC1:' + Utilities.base64Encode(JSON.stringify({ u: URL_WEB.trim(), k: key }), Utilities.Charset.UTF_8);
  // lưu thêm 1 file trong Drive để mở bằng app Google Drive trên điện thoại và chép cho dễ
  const it = DriveApp.getFilesByName('MA-DONG-BO-HSK.txt');
  if (it.hasNext()) it.next().setContent(code); else DriveApp.createFile('MA-DONG-BO-HSK.txt', code, 'text/plain');
  console.log('Mã đồng bộ của bạn (chép nguyên dòng dưới, giữ bí mật):');
  console.log(code);
  console.log('Đã lưu mã vào file MA-DONG-BO-HSK.txt trong Google Drive — mở trên điện thoại để chép cho dễ.');
}

function file_() {
  const it = DriveApp.getFilesByName(FILE);
  return it.hasNext() ? it.next() : DriveApp.createFile(FILE, '{}', 'application/json');
}
function read_() {
  try { return JSON.parse(file_().getBlob().getDataAsString()) || {}; } catch (e) { return {}; }
}
function write_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { file_().setContent(JSON.stringify(d)); } finally { lock.releaseLock(); }
}
