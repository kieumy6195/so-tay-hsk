// Sổ Tay HSK · Widget (bản tự cập nhật)
// Dán đoạn này vào Scriptable 1 lần. Mỗi lần chạy sẽ tự tải code mới nhất,
// mất mạng thì dùng bản đã lưu trong máy.
const SRC = "https://kieumy6195.github.io/so-tay-hsk/widget/tu-cua-ngay.js";
const fmL = FileManager.local(), fileL = fmL.joinPath(fmL.documentsDirectory(), "hsk-widget-code.js");
let codeL = null;
try {
  const r = new Request(SRC + "?t=" + Date.now()); r.timeoutInterval = 15;
  const t = await r.loadString();
  if (t.includes("Sổ Tay HSK")) { codeL = t; fmL.writeString(fileL, t); }
} catch (e) {}
if (!codeL && fmL.fileExists(fileL)) codeL = fmL.readString(fileL);
if (codeL) await (new Function("return (async () => {\n" + codeL + "\n})()"))();
else { const a = new Alert(); a.title = "Chưa tải được widget"; a.message = "Kiểm tra mạng rồi chạy lại."; a.addAction("OK"); await a.presentAlert(); }
