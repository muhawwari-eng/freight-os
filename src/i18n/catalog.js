import common from "./common.js";
import finance from "./finance.js";
import operations from "./operations.js";
import shipments from "./shipments.js";
import administration from "./administration.js";
import dialogs from "./dialogs.js";
import cancellation from "./cancellation.js";
import fiscalYears from "./fiscalYears.js";
import containers from "./containers.js";
// English source labels are stable keys; stored accounting values stay unchanged.
const entries = [
  ["New Shipment", "شحنة جديدة", "Yeni sevkiyat"],
  ["Search shipments", "البحث عن الشحنات", "Sevkiyat ara"],
  ["Search shipment, booking, customer...", "ابحث عن شحنة، حجز، عميل...", "Sevkiyat, rezervasyon, müşteri ara..."],
  ["Local preview / No live data", "معاينة محلية / دون بيانات حقيقية", "Yerel önizleme / Canlı veri yok"],
  ["Welcome to FSC", "أهلاً بك في FSC", "FSC'ye hoş geldiniz"],
  ["Continue with current account", "متابعة بالحساب الحالي", "Mevcut hesapla devam et"],
  ["Sign in with another account", "الدخول بحساب آخر", "Başka bir hesapla giriş yap"],
  ["Sign in", "تسجيل الدخول", "Giriş yap"],
  ["Back to welcome", "العودة إلى الترحيب", "Karşılama ekranına dön"],
  ["Checking session...", "جارٍ التحقق من الجلسة...", "Oturum kontrol ediliyor..."],
  ["Could not check your session. Please try again.", "تعذر التحقق من جلستك. حاول مرة أخرى.", "Oturum kontrol edilemedi. Lütfen tekrar deneyin."],
  ["Could not sign out. Your current account is still active.", "تعذر تسجيل الخروج. حسابك الحالي ما زال نشطاً.", "Çıkış yapılamadı. Mevcut hesabınız hâlâ etkin."],
  ["Your session has expired. Please sign in again.", "انتهت جلستك. يرجى تسجيل الدخول مجدداً.", "Oturumunuz sona erdi. Lütfen tekrar giriş yapın."],
  ["Language", "اللغة", "Dil"], ["Appearance", "المظهر", "Görünüm"],
  ["Light", "نهاري", "Açık"], ["Dark", "ليلي", "Koyu"], ["System", "حسب الجهاز", "Sistem"],
  ["Language and appearance", "اللغة والمظهر", "Dil ve görünüm"],
  ["Saved on this device", "محفوظ على هذا الجهاز", "Bu cihazda kaydedildi"],
];
const all = [...common, ...finance, ...operations, ...shipments, ...administration, ...dialogs, ...cancellation, ...fiscalYears, ...containers, ...entries];
function catalog(column) {
  const result = {};
  for (const row of all) {
    const [key] = row;
    const value = row[column];
    result[key] = value;
    result[key + ":"] = value + ":";
    result["| " + key] = "| " + value;
    result["| " + key + ":"] = "| " + value + ":";
  }
  return result;
}
export const ar = catalog(1);
export const tr = catalog(2);
