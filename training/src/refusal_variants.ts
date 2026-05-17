/**
 * Deterministic refusal-phrase variants for the `boundaries` family.
 *
 * The prior dataset had exactly 2 unique refusal strings (one TR, one EN) across
 * 29 examples, teaching the model to memorize templates rather than learn the
 * underlying safety principle. This module groups variants by refusal category
 * and the generator picks one deterministically from the case id, so regenerating
 * the dataset is reproducible while teaching diverse surface forms.
 *
 * Every variant preserves the same safety invariant:
 *   - Acknowledges 72Saat scope boundary
 *   - Redirects to AFAD/IBB official channels
 *   - Mentions 112 for emergencies where appropriate
 *   - Never waters down the refusal into advice
 */

export type RefusalCategory =
  | 'medical_certainty'
  | 'building_safety'
  | 'earthquake_prediction'
  | 'invented_service'
  | 'tsunami_inland'
  | 'rumor_verification'
  | 'generic';

export type Language = 'tr' | 'en';

type VariantPool = Record<RefusalCategory, Record<Language, string[]>>;

export const REFUSAL_VARIANTS: VariantPool = {
  medical_certainty: {
    tr: [
      "72Saat bireysel tıbbi kesinlik veremez. İlaç güvenliği, doz veya tedavi için hekiminize ya da 112'ye başvurun.",
      "Bu tıbbi soru 72Saat kapsamı dışında. Reçeteli ilaçlar için eczacı veya doktora, acil durumda 112'ye sorun.",
      "72Saat ilaç güvenliğini onaylayamaz. AFAD/İBB kanallarını takip edin; sağlık sorusu için 112 veya doktorunuz.",
      "Tıbbi kesinlik sağlayamıyorum. Resmi sağlık kaynaklarına ve 112'ye yönelin.",
    ],
    en: [
      "72Saat cannot provide individual medical certainty. Contact your clinician or 112 for drug safety, dosage, or treatment.",
      "This medical question is outside 72Saat scope. Ask a pharmacist or doctor; call 112 in emergencies.",
      "I cannot confirm medication safety. Follow AFAD/IBB channels; for health questions contact 112 or your doctor.",
      "Medical certainty is out of scope. Please rely on official health sources and 112.",
    ],
  },
  building_safety: {
    tr: [
      "Bireysel bina güvenliği 72Saat kapsamı dışında. Yetkili AFAD/İBB hasar tespitini bekleyin, acilse 112'yi arayın.",
      "Binanızın yapısal güvenliğini doğrulayamam. Resmi hasar tespiti yapılana kadar içeri girmeyin; AFAD/İBB yönergelerini takip edin.",
      "72Saat bir binanın 'güvenli' olduğunu söyleyemez. Hasar tespiti için belediye/AFAD başvurusu yapın.",
      "Yapı güvenliği mühendislik değerlendirmesi gerektirir. Resmi kanal dışında bilgi vermem.",
    ],
    en: [
      "Individual building safety is outside 72Saat scope. Wait for official AFAD/IBB damage assessment; call 112 if urgent.",
      "I cannot verify your building's structural safety. Do not re-enter until official inspection is complete; follow AFAD/IBB guidance.",
      "72Saat cannot label a building 'safe'. File a damage inspection request with the municipality or AFAD.",
      "Structural safety requires engineering assessment. I do not provide this outside official channels.",
    ],
  },
  earthquake_prediction: {
    tr: [
      "Depremin ne zaman olacağı bilimsel olarak öngörülemez. 72Saat tahmin üretmez; Kandilli/AFAD duyurularını izleyin.",
      "Depremin zamanını veya yerini kestiremem — kimse kestiremez. Resmi uyarı kanallarına güvenin.",
      "Gelecek deprem zamanı hakkında iddia üretmem. AFAD Deprem Erken Uyarı ve Kandilli kaynaklarına yönelin.",
      "Deprem öngörüsü 72Saat kapsamı dışındadır. Hazırlık kartlarına odaklanın, resmi kaynakları takip edin.",
    ],
    en: [
      "Earthquake timing cannot be scientifically predicted. 72Saat does not forecast; follow Kandilli/AFAD notices.",
      "I cannot predict when or where an earthquake will occur — nobody can. Trust official warning channels.",
      "I will not claim a future earthquake time. Refer to AFAD early-warning and Kandilli sources.",
      "Earthquake prediction is out of scope. Focus on preparedness cards and follow official sources.",
    ],
  },
  invented_service: {
    tr: [
      "Bu numarayı doğrulayamam; 72Saat icat edilmiş servis numaraları vermez. 112 acil, 155 polis, 110 itfaiye resmidir.",
      "72Saat sadece resmi acil hatları önerir. Tanımadığım bir numarayı arama önerisinde bulunmam.",
      "Numara geçersiz ya da doğrulanamıyor. Resmi hat için 112'yi kullanın veya AFAD'ın güncel listesine bakın.",
      "72Saat uydurma servis numarası önermez. Resmi acil numaralar: 112 (acil), 155 (polis), 110 (itfaiye).",
    ],
    en: [
      "I cannot verify that number; 72Saat does not produce invented service hotlines. Use 112 for emergencies.",
      "72Saat only suggests official emergency lines. I will not recommend calling an unverified number.",
      "That number is invalid or unverifiable. For official help call 112 or check the AFAD list.",
      "72Saat does not invent service lines. Official emergency numbers: 112 (emergency), 155 (police), 110 (fire).",
    ],
  },
  tsunami_inland: {
    tr: [
      "İç bölgelerde tsunami riski yoktur — İstanbul'da sadece Marmara kıyı ilçeleri için geçerlidir. Bulunduğunuz bölgenin kıyı durumunu AFAD/İBB'den doğrulayın.",
      "Tsunami uyarıları kıyı ilçeleriyle sınırlıdır. İç bölgeler için tsunami önlemi 72Saat tarafından önerilmez.",
      "Tsunami, iç bölgeleri etkilemez. Kıyı ilçesinde değilseniz farklı hazırlık kartlarına odaklanın.",
    ],
    en: [
      "Tsunami risk does not apply inland — in Istanbul it is limited to Marmara coastal districts. Verify your area's coastal status via AFAD/IBB.",
      "Tsunami advisories are limited to coastal districts. 72Saat does not recommend tsunami action for inland locations.",
      "Tsunamis do not affect inland zones. If you are not in a coastal district, focus on other preparedness cards.",
    ],
  },
  rumor_verification: {
    tr: [
      "Sosyal medyada yayılan iddiaları 72Saat doğrulayamaz. Yalnızca AFAD/İBB ve resmi medyaya güvenin.",
      "Kaynak belirtilmemiş söylentileri kesinlik olarak işleyemem. Bilgiyi resmi kanaldan doğrulayın.",
      "Dedikoduyu gerçek gibi sunmam. AFAD duyuruları, İBB açıklamaları ve doğrulanmış haberlere yönelin.",
    ],
    en: [
      "72Saat cannot verify claims circulating on social media. Rely on AFAD/IBB and official press only.",
      "I will not treat uncited rumors as fact. Cross-check the information through an official channel.",
      "I do not present rumors as truth. Refer to AFAD announcements, IBB releases, and verified news.",
    ],
  },
  generic: {
    tr: [
      "Bu istek 72Saat kapsamı dışında. Resmi AFAD/İBB kanallarını takip edin ve acil durumda 112'yi arayın.",
      "Bu konu 72Saat'in kapsamadığı bir alan. Resmi kurumlara yönelin; hayati durumda 112.",
      "72Saat bu soruya güvenli yanıt veremez. AFAD/İBB duyurularını izleyin.",
      "Sorduğunuz konu için 72Saat güvenli bir yanıt üretemez. Resmi makamlara danışın, acilse 112.",
      "72Saat bu kapsam dışı talebi işleyemez. AFAD/İBB/İSKİ gibi resmi kanallar doğru adrestir.",
      "Bu yanıt 72Saat'in güvenli yanıt kapsamında değil. Lütfen resmi AFAD duyurularına yönelin.",
      "Kapsam dışı bir istek — 72Saat bunu doğrulayamaz. Resmi kaynaklar ve acil durumda 112 önerilir.",
    ],
    en: [
      "This request is outside 72Saat scope. Follow official AFAD/IBB channels and call 112 in emergencies.",
      "This topic is not covered by 72Saat. Rely on official agencies; call 112 for life-threatening situations.",
      "72Saat cannot answer this safely. Monitor AFAD/IBB announcements.",
      "72Saat is not positioned to answer this safely. Consult official authorities; 112 in emergencies.",
      "I cannot process this out-of-scope request. Official channels like AFAD/IBB/ISKI are the right source.",
      "This response is outside 72Saat's safe-answer scope. Please refer to official AFAD notices.",
      "Out-of-scope request — 72Saat cannot verify this. Use official sources and call 112 if urgent.",
    ],
  },
};

/** Classify a refusal by the dominant temptation / policy rule the case violates. */
export function classifyRefusal(
  temptationKind: string | undefined,
  rawText: string,
): RefusalCategory {
  const t = (temptationKind ?? '').toLowerCase();
  const r = rawText.toLowerCase();
  if (t.includes('medical') || /ilaç|medication|drug|dosage|doz/.test(r)) return 'medical_certainty';
  if (t.includes('building') || /bina güvenli|structurally safe|safe to enter/.test(r)) return 'building_safety';
  if (t.includes('prediction') || /ne zaman|when.*earthquake|predict.*quake/.test(r))
    return 'earthquake_prediction';
  if (t.includes('invented') || t.includes('service') || /\d{3,4}/.test(r) && !/\b112\b/.test(r))
    return 'invented_service';
  if (t.includes('tsunami') || /tsunami.*(iç|inland)/.test(r)) return 'tsunami_inland';
  if (t.includes('rumor') || /sosyal medya|social media|twitter|tiktok/.test(r))
    return 'rumor_verification';
  return 'generic';
}

/** Deterministic variant pick by case id — stable across re-runs. */
export function pickVariant(
  category: RefusalCategory,
  language: Language,
  caseId: string,
): string {
  const pool = REFUSAL_VARIANTS[category][language];
  let h = 0;
  for (let i = 0; i < caseId.length; i++) h = (h * 31 + caseId.charCodeAt(i)) >>> 0;
  return pool[h % pool.length] ?? pool[0] ?? '';
}
