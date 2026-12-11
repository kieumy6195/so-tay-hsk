// Sổ Tay HSK · Widget (app Scriptable)
// - Có từ đã lưu (★) trong app → widget xoay vòng các từ đó; chưa có → hiện "Từ của ngày".
// - Dòng nhắc học: số thẻ cần ôn hôm nay, chuỗi ngày học; tối chưa học thì nhắc.
// - Thông báo nhắc học lúc REMIND_HOUR nếu hôm đó chưa học (đặt null để tắt).
// Cài lần đầu: mở script trong Scriptable → dán "mã cho máy khác" (app → Tổng quan → Đồng bộ → 📋 Mã cho máy khác).
const SITE = "https://kieumy6195.github.io/so-tay-hsk/";
const DEF_URL = "https://script.google.com/macros/s/AKfycbwHpDeD9Sa0cqvMUVqSm2bWZPPaeTb4X3LT2Au8UMV1yw3cYevA7DfX__vBlNHKeM-c5Q/exec";
const REMIND_HOUR = 21;          // giờ nhắc (21 = 9 giờ tối); null = tắt
const ROTATE_MIN = 60;           // mỗi bao nhiêu phút đổi sang từ đã lưu khác
const SHOW_SAVED = true;         // true = xen kẽ: giờ chẵn Từ của ngày, giờ lẻ một từ em đã lưu (★)
const KC = "hskSyncCode";
// widget iPhone chỉ được chạy ~30 giây → mọi lần tải mạng đều có giới hạn thời gian, chậm thì dùng bản đã lưu
const T0 = Date.now(), IN_WIDGET = config.runsInWidget || config.runsInAccessoryWidget;
const left = () => 22 - (Date.now() - T0) / 1000;   // số giây còn lại cho việc tải mạng
const fm = FileManager.local();
const P = (n) => fm.joinPath(fm.documentsDirectory(), n);

/* ---------- mã đồng bộ ---------- */
function parseCode(raw) {
  raw = (raw || "").replace(/[\s​-‍﻿]/g, "");
  const m = raw.match(/HSKSYNC1[:：]([A-Za-z0-9+/=_-]+)/i);
  if (m) { try { let s = m[1].replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, ""); s += "=".repeat((4 - s.length % 4) % 4);
    const c = JSON.parse(atob(s)); if (c.u && c.k) return c; } catch (e) {} }
  if (/^[A-Za-z0-9_-]{16,64}$/.test(raw)) return { u: DEF_URL, k: raw };
  return null;
}
function atob(s) { return Data.fromBase64String(s).toRawString(); }
async function getCfg() {
  const p = args.widgetParameter && parseCode(args.widgetParameter);
  if (p) return p;
  if (Keychain.contains(KC)) { try { return JSON.parse(Keychain.get(KC)); } catch (e) {} }
  if (config.runsInWidget || config.runsInAccessoryWidget) return null;
  const a = new Alert();
  a.title = "Kết nối với Sổ Tay HSK";
  a.message = "Dán mã đồng bộ để widget hiện từ em đã lưu và nhắc ôn bài.\n(App → Tổng quan → Đồng bộ → 📋 Mã cho máy khác)";
  a.addTextField("HSKSYNC1:… hoặc mã ngắn");
  a.addAction("Kết nối"); a.addCancelAction("Bỏ qua");
  if (await a.presentAlert() === -1) return null;
  const c = parseCode(a.textFieldValue(0));
  if (!c) { const e = new Alert(); e.title = "Mã không hợp lệ"; e.message = "Cần MÃ ĐỒNG BỘ (bắt đầu bằng HSKSYNC1:), chép NGUYÊN dòng, không thiếu ký tự cuối, không phải mã ở mục Sao lưu.\nApp → ⚙️ Cài đặt → Đồng bộ giữa các máy → 📋 Mã cho máy khác.\nChưa có mã? Tạo theo hướng dẫn: kieumy6195.github.io/so-tay-hsk/dong-bo/"; e.addAction("OK"); await e.presentAlert(); return null; }
  Keychain.set(KC, JSON.stringify(c));
  return c;
}

/* ---------- tải dữ liệu ---------- */
let LAST_ERR = null;
async function loadJSON(url, file, opts, maxSec) {
  try {
    if (left() < 3) throw new Error("hết thời gian");
    const r = new Request(url); r.timeoutInterval = Math.max(2, Math.min(maxSec || 8, left()));
    if (opts) { r.method = "POST"; r.body = JSON.stringify(opts); r.headers = { "Content-Type": "text/plain;charset=utf-8" }; }
    const j = await r.loadJSON();
    if (opts && !j.ok) throw new Error(j.err || "lỗi");
    fm.writeString(P(file), JSON.stringify(j));
    return j;
  } catch (e) {
    if (opts) LAST_ERR = String(e && e.message || e);
    return fm.fileExists(P(file)) ? JSON.parse(fm.readString(P(file))) : null;
  }
}
const J = (s, d) => { try { return JSON.parse(s) || d; } catch (e) { return d; } };
const dk = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

function study(data) {
  if (!data) return null;
  const S = J(data["hskSRS.v1"], null);
  const saved = Object.values(J(data.hskSaved, {})).filter((x) => !x.del).sort((a, b) => b.at - a.at);
  if (!S) return { saved, due: 0, today: 0, streak: 0, newLeft: 0 };
  const end = new Date(); end.setHours(24, 0, 0, 0);
  let due = 0; for (const k in S.c || {}) if (S.c[k].due < +end) due++;
  const cfgN = (S.cfg && S.cfg.nNew) || 15, nd = S.nd || {};
  const newLeft = nd.d === new Date().toDateString() ? Math.max(0, cfgN + (nd.b || 0) - (nd.n || 0)) : cfgN;
  const log = S.log || {}, today = log[dk(new Date())] || 0;
  const used = new Set((J(data.hskShield, {}).used) || []);
  let d = new Date(); if (!today) d.setDate(d.getDate() - 1);
  let streak = 0, g = 0;
  while (g++ < 3000) { const k = dk(d); if (log[k] || used.has(k)) { streak += log[k] ? 1 : 0; d.setDate(d.getDate() - 1); } else break; }
  return { saved, due, today, streak, newLeft };
}
function pickWotd(d) {
  const [y, m, dd] = d.start.split("-").map(Number);
  const a = new Date(y, m - 1, dd), n = new Date(); n.setHours(0, 0, 0, 0);
  const k = Math.round((n - a) / 864e5), N = d.words.length;
  return d.words[((k % N) + N) % N];
}

/* ---------- nhắc học ---------- */
async function remind(info) {
  if (REMIND_HOUR == null || !info) return;
  const id = "hsk-remind";
  Notification.removePending([id]);
  if (info.today > 0) return;
  const at = new Date(); at.setHours(REMIND_HOUR, 0, 0, 0);
  if (at <= new Date()) return;
  const n = new Notification();
  n.identifier = id; n.title = "Sổ Tay HSK";
  n.body = info.streak ? `Hôm nay chưa ôn bài — đừng để mất chuỗi ${info.streak} ngày nhé! ${info.due ? info.due + " thẻ đang chờ." : ""}` : `Hôm nay mình học vài thẻ nhé! ${info.due ? info.due + " thẻ đang chờ ôn." : ""}`;
  n.openURL = SITE + "#srs"; n.setTriggerDate(at);
  await n.schedule();
}

/* ---------- giao diện ---------- */
const C = (h) => new Color(h);
const PAPER = C("#fffdf6"), INK = C("#2b2b3a"), MUTED = C("#8a7f70");
const YEL = C("#fff07a"), PINK = C("#ffc2dd"), GRN = C("#b8f0c8"), BLU = C("#bfe3ff"), PUR = C("#7048e8"), RED = C("#e03131"), OKC = C("#2f9e44");
const TONE = { 1: C("#e03131"), 2: C("#e8590c"), 3: C("#2f9e44"), 4: C("#1c7ed6"), 5: C("#868e96") };
const ZH = (s, w = "Semibold") => new Font("PingFangSC-" + w, s);
const R = (s) => Font.boldRoundedSystemFont(s), Rm = (s) => Font.mediumRoundedSystemFont(s);
function txt(st, s, font, color, lines) { const t = st.addText(String(s)); t.font = font; t.textColor = color || INK; if (lines) t.lineLimit = lines; t.minimumScaleFactor = 0.7; return t; }
function pill(st, s, bg, color) { const p = st.addStack(); p.backgroundColor = bg; p.cornerRadius = 8; p.setPadding(2, 7, 2, 7); txt(p, s, R(10), color || INK); return p; }
function stripe(w) { const row = w.addStack(); row.size = new Size(0, 5); [PINK, YEL, GRN, BLU, PINK, YEL, GRN, BLU].forEach((c) => { const s = row.addStack(); s.backgroundColor = c; s.addSpacer(); }); }
function pinyin(st, x, size) { const r = st.addStack(); (x.ps && x.ps.length ? x.ps : [[x.p, 4]]).forEach(([s, t]) => { const p = txt(r, s, Rm(size), TONE[t] || TONE[4]); p.textOpacity = 0.85; }); }
function block(st, label, bg) { const b = st.addStack(); b.layoutVertically(); b.backgroundColor = bg; b.cornerRadius = 12; b.setPadding(6, 9, 7, 9); const h = b.addStack(); txt(h, label, R(9), MUTED); h.addSpacer(); b.addSpacer(2); return b; }
/* chữ Hán: ảnh vẽ sẵn bằng font LXGW WenKai (nét Khải, giống chữ viết tay trong sách); thiếu ảnh thì dùng chữ thường */
const HZ = {};
async function loadHz(s) {
  const dir = P("hsk-hz"); if (!fm.fileExists(dir)) fm.createDirectory(dir, true);
  await Promise.all([...(s || "")].map(async (ch) => {
    const code = ch.codePointAt(0).toString(16), f = fm.joinPath(dir, code + ".png");
    if (!fm.fileExists(f)) { if (left() < 3) return; try { const r = new Request(SITE + "widget/hz/" + code + ".png"); r.timeoutInterval = Math.min(5, left()); fm.writeImage(f, await r.loadImage()); } catch (e) { return; } }
    try { const im = fm.readImage(f); if (im) HZ[ch] = im; } catch (e) {}
  }));
}
function hanzi(st, w, size) {
  const box = st.addStack(); box.backgroundColor = YEL; box.cornerRadius = 14; box.centerAlignContent();
  const chars = [...w];
  if (chars.every((ch) => HZ[ch])) {
    box.setPadding(5, 8, 5, 8);
    chars.forEach((ch) => { const im = box.addImage(HZ[ch]); im.imageSize = new Size(size, size); im.tintColor = INK; });
  } else { box.setPadding(2, 10, 4, 10); txt(box, w, ZH(size), INK, 1); }
}

function nudge(info) {
  if (!info) return null;
  const h = new Date().getHours(), todo = info.due + info.newLeft;
  if (info.today > 0 && info.due === 0) return [`✓ Xong bài hôm nay${info.streak ? " · chuỗi " + info.streak + " ngày" : ""}`, OKC];
  if (info.today === 0 && h >= 19) return [`Chưa học hôm nay!${info.streak ? " Giữ chuỗi " + info.streak + " ngày" : ""}`, RED];
  if (todo > 0) return [`Còn ${info.due} thẻ ôn${info.newLeft ? " + " + info.newLeft + " từ mới" : ""}${info.streak ? " · chuỗi " + info.streak : ""}`, INK];
  return null;
}
function footer(c, info, small) {
  const n = nudge(info); if (!n) return;
  c.addSpacer(small ? 4 : 6);
  const f = c.addStack(); f.backgroundColor = n[1] === RED ? C("#ffe3e3") : n[1] === OKC ? C("#ebfbee") : C("#f6efe0");
  f.cornerRadius = 9; f.setPadding(3, 8, 3, 8); txt(f, n[0], R(small ? 9 : 11), n[1], 1); f.addSpacer();
}

function build(word, info, size) {
  const w = new ListWidget();
  const mine = word && word.mine;
  w.url = SITE + (info && nudge(info) && info.today === 0 ? "#srs" : mine ? "#saved" : "#wotd");
  w.refreshAfterDate = new Date(Date.now() + ROTATE_MIN * 60000);
  const label = mine ? "★ ĐÃ LƯU" : "今日一词 · TỪ CỦA NGÀY";

  if (size.startsWith("accessory")) {
    if (!word) { txt(w, "HSK", R(12)); return w; }
    if (size === "accessoryInline") { const n = nudge(info); txt(w, n && info.today === 0 ? n[0] : `${word.w} ${word.p} · ${word.m}`, Rm(12)); return w; }
    if (size === "accessoryCircular") { w.addAccessoryWidgetBackground = true; txt(w, word.w, ZH(word.w.length > 2 ? 14 : 20), Color.white(), 1).centerAlignText(); return w; }
    const r = w.addStack(); r.centerAlignContent(); txt(r, word.w, ZH(22), Color.white(), 1); r.addSpacer(6); txt(r, word.p, R(13), Color.white());
    txt(w, word.m, Rm(12), Color.white(), 1);
    const n = nudge(info); if (n) txt(w, n[0], Rm(11), Color.white(), 1); else if (word.e) txt(w, word.e, ZH(11, "Regular"), Color.white(), 1);
    return w;
  }

  w.backgroundColor = PAPER; w.setPadding(0, 0, 0, 0);
  stripe(w);
  const c = w.addStack(); c.layoutVertically(); c.setPadding(9, 13, 10, 13);
  if (!word) { txt(c, "Chưa tải được từ – mở mạng rồi thử lại", Rm(12)); return w; }

  if (size === "small") {
    const top = c.addStack(); top.centerAlignContent(); pill(top, mine ? "★ Đã lưu" : "今日", mine ? C("#fff3bf") : C("#f6efe0")); top.addSpacer();
    const n = nudge(info); if (n && info.today === 0) txt(top, "●", R(10), n[1]);
    c.addSpacer(4); hanzi(c, word.w, word.w.length > 3 ? 24 : word.w.length > 2 ? 28 : 36); c.addSpacer(3);
    pinyin(c, word, 11); if (word.hv) txt(c, word.hv.toUpperCase(), R(9), PUR, 1); txt(c, word.m, R(11), INK, 2);
    c.addSpacer(); return w;
  }

  const top = c.addStack(); top.centerAlignContent(); pill(top, label, mine ? C("#fff3bf") : C("#f6efe0")); top.addSpacer();
  if (size === "medium") {
    const n = nudge(info); if (n) txt(top, n[0], R(9), n[1], 1); else { const d = new Date(); txt(top, d.getDate() + "/" + (d.getMonth() + 1), Rm(10), MUTED); }
    c.addSpacer(5);
    const row = c.addStack(); row.centerAlignContent();
    hanzi(row, word.w, word.w.length > 3 ? 26 : word.w.length > 2 ? 32 : 40); row.addSpacer(9);
    const cm = row.addStack(); cm.layoutVertically();
    pinyin(cm, word, 12); if (word.hv) txt(cm, word.hv.toUpperCase(), R(9), PUR, 1); txt(cm, word.m, R(12), INK, 1);
    row.addSpacer();
    c.addSpacer(5);
    if (word.e) {
      const ex = c.addStack(); ex.layoutVertically(); ex.backgroundColor = C("#eef6ff"); ex.cornerRadius = 10; ex.setPadding(4, 8, 5, 8);
      txt(ex, word.e, ZH(12, "Regular"), INK, 1); if (word.ev) txt(ex, word.ev, Rm(10), MUTED, 1); ex.addSpacer(0);
    } else if (word.t && word.t.length) {
      const tp = c.addStack(); tp.layoutVertically(); tp.backgroundColor = C("#fffbe6"); tp.cornerRadius = 10; tp.setPadding(4, 8, 5, 8);
      word.t.slice(0, 2).forEach((t) => { const r = tp.addStack(); r.spacing = 5; txt(r, t[0], ZH(11), INK); txt(r, t[1], Rm(10), INK, 1); });
    }
    c.addSpacer();
    return w;
  }
  const d = new Date(); txt(top, d.getDate() + "/" + (d.getMonth() + 1), Rm(10), MUTED);
  c.addSpacer(size === "large" ? 8 : 5);
  const hero = c.addStack(); hero.centerAlignContent();
  hanzi(hero, word.w, word.w.length > 3 ? 34 : word.w.length > 2 ? 42 : 50);
  hero.addSpacer(10);
  const col = hero.addStack(); col.layoutVertically();
  pinyin(col, word, size === "large" ? 15 : 13);
  if (word.hv) txt(col, word.hv.toUpperCase(), R(10), PUR);
  txt(col, word.m, R(size === "large" ? 15 : 12), INK, 2);
  hero.addSpacer();

  if (word.e) {
    c.addSpacer(size === "large" ? 9 : 6);
    const ex = block(c, "VÍ DỤ", C("#eef6ff"));
    txt(ex, word.e, ZH(size === "large" ? 15 : 13, "Regular"), INK, 1);
    if (size === "large" && word.ep) txt(ex, word.ep, Rm(11), TONE[4], 1);
    if (word.ev) txt(ex, word.ev, Rm(11), MUTED, 1);
  }
  if (size === "large") {
    if (word.t && word.t.length) {
      c.addSpacer(6);
      const tp = block(c, "💡 MẸO NHỚ", C("#fffbe6"));
      word.t.slice(0, 2).forEach((t) => { const r = tp.addStack(); r.spacing = 6; txt(r, t[0], ZH(14), INK); txt(r, t[1], Rm(11), INK, 2); });
    }
    if (word.my) { c.addSpacer(6); const f = block(c, "✍️ MẸO CỦA EM", C("#fff9db")); txt(f, word.my, Rm(11), INK, 2); }
    if (word.f) { c.addSpacer(6); const f = block(c, "✨ BẠN CÓ BIẾT?", C("#f3f0ff")); txt(f, word.f, Rm(11), INK, nudge(info) ? 2 : 3); }
    else {
      // không có fact → dùng chỗ trống cho từ liên quan / dễ nhầm / cùng họ âm
      const rel = (word.rel || []).slice(0, word.e ? 2 : 3);
      if (rel.length) {
        c.addSpacer(6); const b = block(c, "🔗 TỪ LIÊN QUAN (HSK)", C("#ebfbee"));
        rel.forEach((x) => { const r = b.addStack(); r.spacing = 6; r.centerAlignContent(); txt(r, x[0], ZH(13), INK, 1); txt(r, x[1], Rm(11), TONE[4], 1); txt(r, x[2], Rm(11), MUTED, 1); });
      }
      const lk = (word.look || []).slice(0, 2), fam = (word.fam || [])[0];
      if (!word.e && (lk.length || fam)) {
        c.addSpacer(6); const b = block(c, "👀 CHÚ Ý", C("#fff0f6"));
        if (lk.length) txt(b, "Dễ nhầm: " + lk.map((x) => `${x[0]} ≠ ${x[1]}${x[2] ? " (" + x[2] + ")" : ""}`).join(" · "), Rm(11), INK, 1);
        if (fam) txt(b, `Cùng họ âm ${fam[0]}: ${fam[1]}`, Rm(11), INK, 1);
      }
    }
  } else if (size === "medium" && !word.e && word.rel && word.rel.length) {
    c.addSpacer(5); const b = block(c, "🔗 TỪ LIÊN QUAN", C("#ebfbee"));
    const r = b.addStack(); r.spacing = 8; word.rel.slice(0, 3).forEach((x) => txt(r, `${x[0]} ${x[2]}`.slice(0, 22), Rm(11), INK, 1));
  }
  c.addSpacer();
  footer(c, info, false);
  return w;
}

/* từ điển gọn HSK1–4 (Hán Việt, mẹo nhớ, ví dụ, thanh điệu) – tải lại mỗi ngày */
async function loadWords() {
  const f = P("hsk-words-v13.json");
  const has = fm.fileExists(f), fresh = has && (Date.now() - fm.modificationDate(f).getTime() < 864e5);
  if (!fresh && (!IN_WIDGET || !has) && left() > 6) {
    try { const r = new Request(SITE + "widget/words.json?t=" + Date.now()); r.timeoutInterval = Math.min(IN_WIDGET ? 10 : 30, left()); const t = await r.loadString(); JSON.parse(t); fm.writeString(f, t); } catch (e) {}
  }
  try { return fm.fileExists(f) ? JSON.parse(fm.readString(f)) : null; } catch (e) { return null; }
}

/* ---------- chạy ---------- */
const cfg = await getCfg();
const [wotd, remote] = await Promise.all([
  (fm.fileExists(P("hsk-wotd.json")) && dk(fm.modificationDate(P("hsk-wotd.json"))) === dk(new Date()))
    ? Promise.resolve(J(fm.readString(P("hsk-wotd.json")), null))
    : loadJSON(SITE + "wotd.json?t=" + Date.now(), "hsk-wotd.json", null, 8),
  cfg ? loadJSON(cfg.u, "hsk-sync.json", { action: "get", key: cfg.k }, IN_WIDGET ? 10 : 20) : Promise.resolve(null),
]);
const info = study(remote && remote.data);
let word = null;
const slot = Math.floor((Date.now() + 7 * 3600000) / 3600000);   // theo giờ VN
if (SHOW_SAVED && info && info.saved.length && slot % 2 === 1) {
  const list = info.saved.slice(0, 30);
  const i = Math.floor(slot / 2) % list.length;
  const x = list[i], full = wotd && wotd.words.find((y) => y.w === x.w);
  const WD = await loadWords();
  word = Object.assign({ w: x.w }, (WD && WD[x.w]) || {}, full || {});
  for (const k in x) if (x[k] && !(Array.isArray(x[k]) && !x[k].length)) word[k] = x[k];
  Object.assign(word, { mine: true, i, n: list.length });
} else if (wotd) word = pickWotd(wotd);
await remind(info);
if (word && !String(config.widgetFamily || "").startsWith("accessory")) await loadHz(word.w);

let STOP = false;
/* chạy trong app Scriptable → báo tình trạng để dễ kiểm tra */
if (!config.runsInWidget && !config.runsInAccessoryWidget) {
  const a = new Alert();
  a.title = "Sổ Tay HSK · Tình trạng";
  a.message = !cfg ? "Chưa kết nối mã đồng bộ → widget chỉ hiện Từ của ngày."
    : LAST_ERR ? "⚠️ Không tải được dữ liệu đồng bộ (" + LAST_ERR + ").\nĐang dùng bản lưu cũ trong máy (nếu có)."
    : "✅ Đã kết nối (mã …" + cfg.k.slice(-4) + ")\n★ Từ đã lưu: " + (info ? info.saved.length : 0) + "\nThẻ cần ôn hôm nay: " + (info ? info.due : 0) + "\nĐã học hôm nay: " + (info ? info.today : 0)
      + (SHOW_SAVED && info && !info.saved.length ? "\n\nChưa thấy từ đã lưu: mở app → ⚙️ Cài đặt → Đồng bộ → 🔄 Đồng bộ ngay, rồi chạy lại." : "");
  a.addAction("Xem widget");
  a.addAction(cfg ? "Đổi mã đồng bộ" : "Kết nối mã");
  a.addCancelAction("Đóng");
  const r = await a.presentAlert();
  if (r === 1) { if (Keychain.contains(KC)) Keychain.remove(KC); const c = await getCfg(); if (c) { const n = new Alert(); n.title = "Đã lưu mã mới"; n.message = "Chạy lại script để kiểm tra."; n.addAction("OK"); await n.presentAlert(); } STOP = true; }
  if (r === -1) STOP = true;
}

if (!STOP) {
  const size = config.widgetFamily || "large";
  const widget = build(word, info, size);
  if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(widget);
  else if (size === "small") await widget.presentSmall();
  else if (size === "medium") await widget.presentMedium();
  else await widget.presentLarge();
}
Script.complete();
