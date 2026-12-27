// نادي الشيخ الطاهر سرايش — Google Apps Script لاستمارة الانخراط (2026/2027)
// يُلصق في: الإضافات (Extensions) -> Apps Script داخل ملف Google Sheets الخاص بإدارة النادي
// عند التحديث فوق نشر سابق: Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy
// إعداد النشر: Web app | Execute as: Me | Who has access: Anyone

const SHEET_NAME = "طلبات الانخراط 2026-2027";
const MAX_DAILY_SUBMISSIONS = 250;
const TIME_ZONE = "Africa/Algiers";

const HEADERS = [
  "مرجع داخلي",
  "تاريخ التقديم",
  "الاسم واللقب الكامل",
  "التخصص / الشعبة",
  "المستوى الدراسي",
  "رقم الهاتف (واتساب)",
  "البريد الإلكتروني",
  "خبرة سابقة؟",
  "تفاصيل الخبرة السابقة",
  "اللجنة الأساسية",
  "اللجنة الاحتياطية",
  "الوقت الأسبوعي المتاح",
  "المهارات",
  "رابط الأعمال (Portfolio)",
  "سؤال الرؤية والمبادرة",
  "المهمة التطبيقية السريعة",
  "الإقرار بالالتزام والشروط",
  "مصدر الزيارة"
];

function sanitizeCell(val, maxLen, forceText) {
  let s = String(val == null ? "" : val).replace(/[\r\n]+/g, " ").trim();
  if (s.length > maxLen) {
    s = s.slice(0, maxLen);
  }
  if (!s) return "";
  // منع حقن الصيغ (Formula Injection) والحفاظ على الصفر البادئ ورمز + في أرقام الهاتف
  if (forceText || /^[=+\-@\t]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function sanitizeMultiline(val, maxLen) {
  let s = String(val == null ? "" : val).replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (s.length > maxLen) {
    s = s.slice(0, maxLen);
  }
  if (!s) return "";
  if (/^[=+\-@\t]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function cleanPhone(raw) {
  return String(raw || "")
    .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
    .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); })
    .replace(/[\s\-().]/g, "");
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function isValidPhone(phone) {
  // يقبل الأرقام الجزائرية (05/06/07 أو +213) أو الأرقام الدولية المفعّلة على واتساب
  return /^(0[567]\d{8}|\+?213[567]\d{8}|\+\d{8,15})$/.test(phone);
}

function isValidHttpUrl(url) {
  if (!url) return true; // اختياري
  return /^https?:\/\/[^\s]+\.[^\s]+/i.test(url);
}

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange
      .setFontWeight("bold")
      .setBackground("#0B2C58")
      .setFontColor("#FFFFFF")
      .setHorizontalAlignment("right")
      .setVerticalAlignment("middle")
      .setWrap(true);
    sheet.setRowHeight(1, 40);
    sheet.setFrozenRows(1);

    // ضبط عرض مناسب للأعمدة الرئيسية لسهولة الفرز
    sheet.setColumnWidth(1, 115);
    sheet.setColumnWidth(2, 135);
    sheet.setColumnWidth(3, 190);
    sheet.setColumnWidth(4, 170);
    sheet.setColumnWidth(6, 135);
    sheet.setColumnWidth(7, 200);
    sheet.setColumnWidth(9, 220);
    sheet.setColumnWidth(13, 250);
    sheet.setColumnWidth(14, 210);
    sheet.setColumnWidth(15, 320);
    sheet.setColumnWidth(16, 320);
  }
  return sheet;
}

// فحص سريع للجاهزية عند فتح رابط /exec في المتصفح
function doGet() {
  return jsonResponse({
    status: "ok",
    service: "tahrsraych-join",
    sheet: SHEET_NAME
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
      return jsonResponse({ status: "ok" });
    }

    // 2. قراءة وتنظيف الحقول والتحقق منها
    const fullName = sanitizeCell(data.fullName, 100, false);
    const specialty = sanitizeCell(data.specialty, 120, false);
    const academicLevel = sanitizeCell(data.academicLevel, 40, false);

    const rawPhone = cleanPhone(data.phone);
    const emailRaw = String(data.email || "").trim().toLowerCase();

    const expRaw = String(data.hasExperience || "").trim();
    const hasExperience = expRaw === "نعم" ? "نعم" : (expRaw === "لا" ? "لا" : "");
    const experienceDetails = hasExperience === "نعم" ? sanitizeCell(data.experienceDetails, 350, false) : "";

    const primaryCommittee = sanitizeCell(data.primaryCommittee, 100, false);
    const backupCommittee = sanitizeCell(data.backupCommittee, 100, false);
    const weeklyTime = sanitizeCell(data.weeklyTime, 60, false);

    const skillsArr = Array.isArray(data.skills)
      ? data.skills.map(function (x) { return sanitizeCell(x, 120, false); }).filter(Boolean).slice(0, 10)
      : [];
    const skillsText = sanitizeCell(skillsArr.join(" | "), 700, false);

    const portfolioRaw = String(data.portfolioUrl || "").trim();
    const vision = sanitizeMultiline(data.vision, 1200);
    const practicalTask = sanitizeMultiline(data.practicalTask, 1500);
    const pledgeAccepted = data.pledgeAccepted === true;
    const source = sanitizeCell(data.source || "direct", 30, false);

    if (!fullName || !specialty || !academicLevel || !rawPhone || !emailRaw || !hasExperience) {
      return jsonResponse({ status: "error", message: "يرجى استكمال جميع البيانات الشخصية والأكاديمية." });
    }
    if (!isValidPhone(rawPhone)) {
      return jsonResponse({ status: "error", message: "يرجى إدخال رقم واتساب صحيح." });
    }
    if (!isValidEmail(emailRaw)) {
      return jsonResponse({ status: "error", message: "يرجى إدخال بريد إلكتروني صحيح." });
    }
    if (!primaryCommittee || !backupCommittee || !weeklyTime) {
      return jsonResponse({ status: "error", message: "يرجى اختيار اللجنة الأساسية والاحتياطية ومتوسط الوقت المتاح." });
    }
    if (primaryCommittee === backupCommittee) {
      return jsonResponse({ status: "error", message: "يرجى اختيار لجنة احتياطية مختلفة عن اللجنة الأساسية." });
    }
    if (skillsArr.length === 0) {
      return jsonResponse({ status: "error", message: "يرجى تحديد مهارة واحدة على الأقل." });
    }
    if (!isValidHttpUrl(portfolioRaw)) {
      return jsonResponse({ status: "error", message: "رابط ملف الأعمال يجب أن يبدأ بـ https:// أو http://." });
    }
    if (!vision || !practicalTask) {
      return jsonResponse({ status: "error", message: "يرجى الإجابة عن سؤال الرؤية والمهمة التطبيقية." });
    }
    if (!pledgeAccepted) {
      return jsonResponse({ status: "error", message: "يرجى تأكيد الإقرار بالشروط والالتزام قبل الإرسال." });
    }

    const phone = sanitizeCell(rawPhone, 25, true);
    const email = sanitizeCell(emailRaw, 120, false);
    const portfolioUrl = sanitizeCell(portfolioRaw, 350, true);

    // 3. سقف يومي لحماية الجدول من الإغراق
    const props = PropertiesService.getScriptProperties();
    const todayKey = "count_" + Utilities.formatDate(new Date(), TIME_ZONE, "yyyy-MM-dd");
    const todayCount = Number(props.getProperty(todayKey) || "0");
    if (todayCount >= MAX_DAILY_SUBMISSIONS) {
      return jsonResponse({ status: "error", message: "تم بلوغ الحد اليومي للطلبات، يرجى المحاولة غدًا." });
    }

    const sheet = getOrCreateSheet();

    // 4. مرجع إداري تصاعدي داخلي داخل الجدول فقط (لا يُعرض للمترشح)
    const year = Utilities.formatDate(new Date(), TIME_ZONE, "yyyy");
    const seqKey = "seq_" + year;
    let lastSeq = Number(props.getProperty(seqKey) || "0");
    const existingRows = Math.max(0, sheet.getLastRow() - 1);
    if (lastSeq < existingRows) {
      lastSeq = existingRows;
    }
    const nextNum = lastSeq + 1;
    const internalRef = "TS-" + year + "-" + String(nextNum).padStart(3, "0");
    const timestamp = Utilities.formatDate(new Date(), TIME_ZONE, "yyyy-MM-dd HH:mm");

    const rowIndex = sheet.getLastRow() + 1;
    sheet.appendRow([
      internalRef,
      timestamp,
      fullName,
      specialty,
      academicLevel,
      phone,
      email,
      hasExperience,
      experienceDetails,
      primaryCommittee,
      backupCommittee,
      weeklyTime,
      skillsText,
      portfolioUrl,
      vision,
      practicalTask,
      "نعم — أقرّ وألتزم",
      source
    ]);

    // تفعيل التفاف النص لإجابات الفقرات حتى تكون مريحة أثناء الفرز
    sheet.getRange(rowIndex, 13, 1, 4).setWrap(true).setVerticalAlignment("top");

    props.setProperty(seqKey, String(nextNum));
    props.setProperty(todayKey, String(todayCount + 1));

    // استجابة نظيفة دون إرجاع رقم طلب أو ترتيب المترشح
    return jsonResponse({ status: "ok" });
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
