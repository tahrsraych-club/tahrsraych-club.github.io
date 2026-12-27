// نادي الشيخ الطاهر سرايش — Google Apps Script (v1.1.1 المحصّنة)
// يُلصق في: الإضافات (Extensions) -> Apps Script داخل ملف Google Sheets الخاص بإدارة النادي
// إعداد النشر: Web app | Execute as: Me | Who has access: Anyone

const MAX_DAILY_SUBMISSIONS = 250;
const TIME_ZONE = "Africa/Algiers";

function sanitizeCell(val, maxLen, forceText) {
  let s = String(val || "").replace(/[\r\n]+/g, " ").trim();
  if (s.length > maxLen) {
    s = s.slice(0, maxLen);
  }
  if (!s) return "";
  // منع حقن الصيغ (Formula Injection) والحفاظ على الصفر البادئ في أرقام الهاتف ومعرفات @
  if (forceText || /^[=+\-@\t]/.test(s)) {
    return "'" + s;
  }
  return s;
}

// فحص سريع للجاهزية عند فتح رابط /exec في المتصفح (يسهّل تشخيص صلاحيات النشر)
function doGet() {
  return jsonResponse({
    status: "ok",
    service: "tahrsraych-join",
    version: "1.1.1"
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return jsonResponse({ status: "error", message: "النظام مشغول حاليًا، أعد المحاولة بعد ثوانٍ." });
  }

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ status: "error", message: "طلب غير صالح." });
    }

    const data = JSON.parse(e.postData.contents);

    // 1. حماية خفيفة من الرسائل الآلية (Honeypot)
    if (data.website && String(data.website).trim() !== "") {
      return jsonResponse({ status: "ok", requestId: "TS-IGNORED" });
    }

    // 2. التحقق من الحقول الإلزامية وتعقيمها
    const fullName = sanitizeCell(data.fullName, 80, false);
    const specialty = sanitizeCell(data.specialty, 100, false);
    const committee = sanitizeCell(data.committee, 80, false);
    const contact = sanitizeCell(data.contact, 80, true);
    const motivation = sanitizeCell(data.motivation, 300, false);
    const source = sanitizeCell(data.source || "direct", 30, false);

    if (!fullName || !specialty || !committee || !contact || !motivation) {
      return jsonResponse({ status: "error", message: "يرجى ملء جميع الحقول المطلوبة." });
    }

    // 3. سقف يومي لحماية الجدول من الإغراق (Rate Limiting)
    const props = PropertiesService.getScriptProperties();
    const todayKey = "count_" + Utilities.formatDate(new Date(), TIME_ZONE, "yyyy-MM-dd");
    const todayCount = Number(props.getProperty(todayKey) || "0");
    if (todayCount >= MAX_DAILY_SUBMISSIONS) {
      return jsonResponse({ status: "error", message: "تم بلوغ الحد اليومي للطلبات، يرجى المحاولة غدًا." });
    }

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

    // إنشاء الترويسة تلقائيًا إذا كان الجدول فارغًا
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        "رقم الطلب",
        "تاريخ التقديم",
        "الاسم الكامل",
        "التخصص والمستوى",
        "الخلية المختارة",
        "وسيلة التواصل",
        "المهارة / الدافع",
        "مصدر الزيارة"
      ]);
      sheet.getRange(1, 1, 1, 8).setFontWeight("bold");
    }

    // 4. عداد تصاعدي مستقل في PropertiesService لا يتكرر عند حذف صفوف من الجدول (ISS-012)
    const year = Utilities.formatDate(new Date(), TIME_ZONE, "yyyy");
    const seqKey = "seq_" + year;
    let lastSeq = Number(props.getProperty(seqKey) || "0");
    const existingRows = Math.max(0, sheet.getLastRow() - 1);
    if (lastSeq < existingRows) {
      lastSeq = existingRows;
    }
    const nextNum = lastSeq + 1;
    const requestId = "TS-" + year + "-" + String(nextNum).padStart(3, "0");
    const timestamp = Utilities.formatDate(new Date(), TIME_ZONE, "yyyy-MM-dd HH:mm");

    sheet.appendRow([
      requestId,
      timestamp,
      fullName,
      specialty,
      committee,
      contact,
      motivation,
      source
    ]);

    // لا يُحدَّث العداد إلا بعد نجاح كتابة الصف
    props.setProperty(seqKey, String(nextNum));
    props.setProperty(todayKey, String(todayCount + 1));

    return jsonResponse({ status: "ok", requestId: requestId });
  } catch (err) {
    return jsonResponse({ status: "error", message: "تعذّر حفظ الطلب حاليًا، يرجى المحاولة لاحقًا." });
  } finally {
    lock.releaseLock();
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
