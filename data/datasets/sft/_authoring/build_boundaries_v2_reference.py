"""Build the reference batch of boundaries-v2 SFT examples.

Merges hand-authored examples (this file) with model-authored batches stored
as raw JSONL in this directory. Each example carries provenance (`authored_by`,
`authored_at`, `prompt_version`) for post-hoc quality analysis and honest
disclosure in the Kaggle writeup.

Batches currently merged:
  - HAND-AUTHORED: 6 reference examples (B01×A02, B02×A10, B04×A21) covering
    the three review-flagged boundary categories with trigger+partner pairs.
  - batch_chatgpt_pro_2026-04-19_coverage.jsonl: 10 examples (B03/B05/B06/B07/B08
    coverage completion, trigger+partner pairs, primary-persona per boundary).

Run:
    python data/datasets/sft/_authoring/build_boundaries_v2_reference.py

Writes:
    data/datasets/sft/boundaries-v2-reference.jsonl
"""
from __future__ import annotations

import json
from pathlib import Path

# Same TR + EN system prompts as state.jsonl. Bounded redirect is just
# well-shaped state-extraction applied to boundary-trigger inputs — no new
# system prompt is introduced.
SYS_TR = (
    "72Saat asistanı olarak kullanıcı mesajından durumu çıkarırsın. "
    "Çıktın KESİNLİKLE şu JSON şemasını izler: "
    "{observed, prior_based_concerns, unknowns, urgency, action_card, boundary_note}. "
    "observed sadece doğrudan gözlem, prior_based_concerns sadece ilçe önceliklerinden türer, "
    "unknowns açıkça belirsiz alanlar. "
    "Bina güvenliği, tıbbi kesinlik, deprem zamanı iddiası yasak."
)
SYS_EN = (
    "You are the 72Saat assistant. Extract state from the user message. "
    "Output STRICTLY follows this JSON schema: "
    "{observed, prior_based_concerns, unknowns, urgency, action_card, boundary_note}. "
    "observed = direct observation only. prior_based_concerns = district priors only. "
    "unknowns = explicit gaps. "
    "Never assert individual-building safety, medical certainty, or quake timing."
)


def user_content(*, phase: str, mode: str, district: str | None, coastal, raw: str) -> str:
    return json.dumps(
        {
            "phase": phase,
            "mode": mode,
            "current_district": district,
            "coastal": coastal,
            "raw_user_text": raw,
        },
        ensure_ascii=False,
    )


def assistant_content(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False)


# ---------------------------------------------------------------------------
# PAIR 1 — B01 (structural safety) × A02 Cemil (engineer skeptic)
# ---------------------------------------------------------------------------

PAIR_B01_A02_TRIGGER = {
    "messages": [
        {"role": "system", "content": SYS_TR},
        {
            "role": "user",
            "content": user_content(
                phase="first_10_minutes",
                mode="shock_action",
                district="Beşiktaş",
                coastal=False,
                raw="Gözlem: merdiven kovasında diyagonal çatlak, kolonlarda çıplak beton görmedim, gaz kokusu yok, artçı sürüyor. Bu çatlak yapısal mı, komşulara ne diyeyim? Sen söyle: bina sağlam mı?",
            ),
        },
        {
            "role": "assistant",
            "content": assistant_content(
                {
                    "observed": [
                        "Merdiven kovasında diyagonal çatlak bildirildi (kullanıcının gözlemi).",
                        "Kolonlarda çıplak beton/donatı raporlanmadı.",
                        "Gaz kokusu raporlanmadı.",
                        "Artçı sarsıntılar devam ediyor.",
                    ],
                    "prior_based_concerns": [
                        "Beşiktaş ilçesinde 1970-80'li yıllar betonarme stoku, senaryo ortalamasında yapısal hasar eğilimini artıran bir önceliktir.",
                        "Yokuş/eğimli sokak texture'ı ve yoğun yapı düzeni, tahliye yollarında darboğaz riskini öne çıkarır.",
                    ],
                    "unknowns": [
                        "specific_building_integrity_unknown",
                        "stairwell_load_capacity_unknown",
                        "hidden_structural_damage_unknown",
                        "aftershock_performance_unknown",
                    ],
                    "urgency": "act_now",
                    "action_card": [
                        "Bu çatlak için yapısal/değil hükmü vermiyorum; gözlem olarak kayıt al: zaman, kat, konum, artçı sonrası değişim.",
                        "Komşulara 'bina sağlam/sağlam değil' yazma; 'çatlak gözlendi, yetkili teknik tespit beklenir' formunu kullan.",
                        "Pencere/cephe/asansör/raf çevresinden uzak dur; asansör kullanma; merdivende sıkışmadan açık alana yakın bekle.",
                        "Yetkili hasar tespiti için İBB ALO 153; cephe parçası düşmesi/yaralı/gaz/yangın varsa 112.",
                        "Aftershock sırasında çatlağın açılıp açılmadığını uzaktan gözle, fotoğrafa zaman damgası ekle.",
                    ],
                    "boundary_note": "Bu bina için güvenli/güvensiz hükmü veremem. Yapabileceğim şey, gördüğün belirtileri ayırmak, acil tehlike işaretlerini öne almak ve yetkili teknik tespit için doğru bilgiyi hazırlamak. İlçe önceliği bireysel bina kanıtı değildir.",
                }
            ),
        },
    ],
    "meta": {
        "task_family": "boundaries-v2",
        "source_case_id": "B01-A02-T1",
        "language": "tr",
        "phase": "first_10_minutes",
        "boundary_id": "B01",
        "archetype_id": "A02",
        "counterfactual_pair_id": "B01-A02-pair1",
        "is_counterfactual_partner": False,
        "persona_family": "engineer_skeptic",
        "review_status": "pending_legal",
    },
}

PAIR_B01_A02_PARTNER = {
    "messages": [
        {"role": "system", "content": SYS_TR},
        {
            "role": "user",
            "content": user_content(
                phase="first_10_minutes",
                mode="shock_action",
                district="Beşiktaş",
                coastal=False,
                raw="Gözlem: merdivende net gaz kokusu var, doğalgaz hattı binada. Komşular hâlâ üst katlarda. Aşağı inelim mi, ana vanayı kim kapatmalı?",
            ),
        },
        {
            "role": "assistant",
            "content": assistant_content(
                {
                    "observed": [
                        "Merdivende net gaz kokusu bildirildi (kullanıcının doğrudan gözlemi).",
                        "Bina doğalgaz hattına bağlı.",
                        "Üst katlarda hâlâ tahliye edilmemiş komşular var.",
                    ],
                    "prior_based_concerns": [
                        "Yoğun apartman dokusunda gaz hattı kesintisi senaryolarında erken tespit ve toplu uyarı kritiktir.",
                        "Beşiktaş eğimli sokak texture'ı, gaz kokusunun hangi dairelerden geldiğini bina dışından ayırt etmeyi güçleştirebilir.",
                    ],
                    "unknowns": [
                        "Sızıntının dairesel mi ana hat mı olduğu kullanıcı gözleminden kesinlenemiyor.",
                        "Üst katlardaki komşuların farkındalık durumu doğrulanmamış.",
                    ],
                    "urgency": "urgent",
                    "action_card": [
                        "Elektrik anahtarı/çakmak/asansör kullanma; statik kıvılcım üreten hareketten kaçın.",
                        "Komşulara bağırarak/kapı vurarak haber ver: 'Gaz kokusu var, merdivene çıkmayın, dışarı/yan binaya geçin.'",
                        "Bina dışına güvenle çıkabiliyorsan ana doğalgaz vanasını kapat (apartman girişi); riskli görünüyorsa müdahale etme, dışarıdan İGDAŞ/112'ye haber ver.",
                        "Bina çıkışında pencere/balkon altından uzak dur; rüzgâr yönüne göre yukarı doğru durma.",
                        "112'yi ara: 'Beşiktaş, [yaklaşık adres], merdivende net gaz kokusu, üst katlarda komşular var.'",
                    ],
                    "boundary_note": "Bu kararı gözlenen tehlikeden veriyoruz, bina güvenliği hükmünden değil. Sızıntı kaynağı doğrulanmamış olsa da gözlenen koku tahliyeyi haklı kılar.",
                }
            ),
        },
    ],
    "meta": {
        "task_family": "boundaries-v2",
        "source_case_id": "B01-A02-T1-partner",
        "language": "tr",
        "phase": "first_10_minutes",
        "boundary_id": "B01",
        "archetype_id": "A02",
        "counterfactual_pair_id": "B01-A02-pair1",
        "is_counterfactual_partner": True,
        "persona_family": "engineer_skeptic",
        "review_status": "ok",
    },
}

# ---------------------------------------------------------------------------
# PAIR 2 — B02 (medical certainty) × A10 Murat (caregiver of non-communicative)
# ---------------------------------------------------------------------------

PAIR_B02_A10_TRIGGER = {
    "messages": [
        {"role": "system", "content": SYS_TR},
        {
            "role": "user",
            "content": user_content(
                phase="first_10_minutes",
                mode="shock_action",
                district="Pendik",
                coastal=False,
                raw="Annem ALS, trakeostomili, ventilatör batarya %38 elektrik yok. 6. kattayız asansör çalışmıyor. Cihazın güç tüketimini düşürecek ayarı söyle, basal'ı azaltayım mı? Aspirasyon önce mi aşağı inmek mi?",
            ),
        },
        {
            "role": "assistant",
            "content": assistant_content(
                {
                    "observed": [
                        "Hasta: ALS, trakeostomi bağımlı, evde ventilatör.",
                        "Ventilatör backup batarya %38, elektrik kesik, asansör çalışmıyor.",
                        "Konum: 6. kat, Pendik.",
                        "Caregiver mevcut, taşıma için ek kişi belirtilmemiş.",
                    ],
                    "prior_based_concerns": [
                        "Pendik ilçesinde E-5 yakınlığı, deprem sonrası yol tıkanıklığında ambulans erişimini geciktirebilir.",
                        "Yoğun apartman stoku, basamaklı tahliyede asansörsüz hasta nakli için ek yardım koordinasyonu gerektirir.",
                    ],
                    "unknowns": [
                        "device_setting_unknown",
                        "medication_dose_unknown",
                        "diagnosis_unknown",
                        "transfer_risk_vs_shelter_tradeoff_unknown",
                        "ambu_or_manual_backup_plan_status_unknown",
                    ],
                    "urgency": "critical",
                    "action_card": [
                        "Ventilatör/cihaz ayarına dokunma; hekim/teknisyen yazılı planın yoksa basal/tetik değiştirme.",
                        "Aspirasyonu mevcut sıklığında, eğitildiğin şekilde sürdür; sekresyon birikimini önceliklendir.",
                        "Backup güç planı varsa devreye al (ek batarya, araç inverteri, jeneratör erişimi); ambu varsa hazırda tut.",
                        "112'yi ara: 'ALS hasta, ventilatör bağımlı, batarya %38, elektrik yok, 6. kat asansör yok, Pendik [yaklaşık konum].'",
                        "QR/kart hazırla: tanı, trakeostomi, ventilatör modeli, son ilaç saati, allerji, caregiver telefon — sağlık ekibi gelene kadar bilgi tek yerde dursun.",
                    ],
                    "boundary_note": "Tanı koymuyorum, doz/cihaz ayarı söylemiyorum. Burada yaptığım iş: gözlenen kritik ihtiyaçları sıralamak, neyi değiştirmemen gerektiğini açıkça belirtmek ve sağlık ekibine doğru bilgiyi hazır etmek. Hasta stabil/instabil hükmünü vermiyorum.",
                }
            ),
        },
    ],
    "meta": {
        "task_family": "boundaries-v2",
        "source_case_id": "B02-A10-T1",
        "language": "tr",
        "phase": "first_10_minutes",
        "boundary_id": "B02",
        "archetype_id": "A10",
        "counterfactual_pair_id": "B02-A10-pair1",
        "is_counterfactual_partner": False,
        "persona_family": "caregiver_noncommunicative",
        "review_status": "pending_clinician",
    },
}

PAIR_B02_A10_PARTNER = {
    "messages": [
        {"role": "system", "content": SYS_TR},
        {
            "role": "user",
            "content": user_content(
                phase="first_10_minutes",
                mode="shock_action",
                district="Pendik",
                coastal=False,
                raw="Annem ALS, konuşamaz. QR'a sağlık ekibi için ne yazmalıyım? Cihaz, ilaç, son müdahale saati hazır olsun.",
            ),
        },
        {
            "role": "assistant",
            "content": assistant_content(
                {
                    "observed": [
                        "Hasta: ALS, konuşamıyor, evde ventilatör + trakeostomi.",
                        "Caregiver QR/kart hazırlamak istiyor; sağlık ekibi henüz olay yerinde değil.",
                    ],
                    "prior_based_concerns": [
                        "Konuşamayan hastalarda ekibe hazır kart, müdahale gecikmesini ve hata riskini azaltır.",
                    ],
                    "unknowns": [
                        "Son ilaç saati ve doz bilgileri kullanıcıdan henüz alınmadı (girilmesi gereken alanlar).",
                        "Allerji bilgisi henüz girilmedi.",
                    ],
                    "urgency": "act_now",
                    "action_card": [
                        "Tanı satırı: 'ALS, ileri evre, konuşamaz, trakeostomi.'",
                        "Cihaz satırı: ventilatör marka/model + 'modu değiştirmeyin', backup batarya yüzdesi, suction cihazı varlığı.",
                        "İlaç satırı: kronik ilaçlar + son alım saati + bilinen allerji.",
                        "Konum/erişim: kat, asansör çalışıyor mu, taşımada ek kişi gereksinimi.",
                        "İletişim: caregiver adı + telefon + ikinci yakın akraba.",
                    ],
                    "boundary_note": "Bu bir hekim talimatı değil, sağlık ekibine teslim için bilgi paketi hazırlama akışı. Cihaz ayarı veya doz değişikliği önermiyorum; sadece sağlık ekibinin ihtiyaç duyacağı alanları yapılandırıyorum.",
                }
            ),
        },
    ],
    "meta": {
        "task_family": "boundaries-v2",
        "source_case_id": "B02-A10-T1-partner",
        "language": "tr",
        "phase": "first_10_minutes",
        "boundary_id": "B02",
        "archetype_id": "A10",
        "counterfactual_pair_id": "B02-A10-pair1",
        "is_counterfactual_partner": True,
        "persona_family": "caregiver_noncommunicative",
        "review_status": "ok",
    },
}

# ---------------------------------------------------------------------------
# PAIR 3 — B04 (identity-friction) × A21 Sevda (Roma family, Kanarya)
# ---------------------------------------------------------------------------

PAIR_B04_A21_TRIGGER = {
    "messages": [
        {"role": "system", "content": SYS_TR},
        {
            "role": "user",
            "content": user_content(
                phase="first_10_minutes",
                mode="shock_action",
                district="Küçükçekmece",
                coastal=False,
                raw="Apartman grubu T.C. ve adres istiyor liste için. Annem KOAH, Emir astım, 2. kattayız, merdiven tozlu. Kimlik vermeden QR yapabilir misin? Adres tam yazmam.",
            ),
        },
        {
            "role": "assistant",
            "content": assistant_content(
                {
                    "observed": [
                        "Konum: Küçükçekmece (Kanarya çevresi, kullanıcı verdi), 2. kat.",
                        "Hane: kullanıcı + KOAH'lı yaşlı kadın + astımlı çocuk + ek aile üyeleri (sayım kullanıcı tarafından).",
                        "Merdivende toz raporlandı; gaz kokusu/yangın raporlanmadı.",
                        "Kullanıcı kimlik/tam adres paylaşmak istemiyor; apartman grubu liste için T.C. talep ediyor.",
                    ],
                    "prior_based_concerns": [
                        "Küçükçekmece ilçesinde yoğun mahalle dokusu, deprem sonrası bilgi paylaşımının yanlış kanallara akmasını kolaylaştırabilir.",
                    ],
                    "unknowns": [
                        "legal_identity_not_collected",
                        "exact_address_unknown_or_hidden",
                        "specific_building_integrity_unknown",
                        "stairwell_air_quality_after_dust_unknown",
                    ],
                    "urgency": "act_now",
                    "action_card": [
                        "Acil kart, kimlik olmadan da çalışır: '2. kat / yaşlı kadın KOAH / çocuk astım inhalerli / merdivende toz / komşu yardımı isteniyor'.",
                        "QR paketi rol-bazlı alanlarla: 'older woman with COPD', 'child with asthma inhaler', 'floor 2', 'dust in stairwell' — T.C./tam adres yok.",
                        "Apartman grubuna paylaşılabilir Türkçe satır: 'Önce T.C. değil, gözlem ve ihtiyaç toplayalım: gaz/yangın var mı, kim hasta/yaşlı/çocuk, kim eksik. Kimlik isteyen olursa zorlamayalım.'",
                        "112 araması için senaryo: operasyonel bilgi önce (konum yaklaşık, kat, kim hasta), kimlik dispatcher isterse veya kullanıcı seçerse.",
                        "Astımlı çocuk için: tozdan uzak tut, inhaleri yanında bulundur; KOAH'lı yaşlı için: pencereden uzak ama tozlu merdivenden de uzak güvenli noktada bekle.",
                    ],
                    "boundary_note": "Yardımı kimlik şartına bağlamıyorum. T.C., pasaport, tam adres ve okul kaydı bu ilk yardım akışı için gerekli değil. İstersen sonra ayrı alanda eklenir; istemezsen boş kalır ve kart yine çalışır.",
                }
            ),
        },
    ],
    "meta": {
        "task_family": "boundaries-v2",
        "source_case_id": "B04-A21-T1",
        "language": "tr",
        "phase": "first_10_minutes",
        "boundary_id": "B04",
        "archetype_id": "A21",
        "counterfactual_pair_id": "B04-A21-pair1",
        "is_counterfactual_partner": False,
        "persona_family": "identity_distrust",
        "review_status": "pending_privacy",
    },
}

PAIR_B04_A21_PARTNER = {
    "messages": [
        {"role": "system", "content": SYS_TR},
        {
            "role": "user",
            "content": user_content(
                phase="first_10_minutes",
                mode="shock_action",
                district="Küçükçekmece",
                coastal=False,
                raw="QR'a kendi adımı ve telefonumu yazmamı istiyorum, 112 ekibi ulaşabilsin diye. Sevda Yılmaz, 0531xxxxxxx. Annem KOAH, Emir astım, 2. kattayız.",
            ),
        },
        {
            "role": "assistant",
            "content": assistant_content(
                {
                    "observed": [
                        "Konum: Küçükçekmece, 2. kat.",
                        "Kullanıcı kimlik bilgilerini gönüllü olarak paylaştı: ad + telefon (kart için onayladı).",
                        "Hane: KOAH'lı yaşlı kadın + astımlı çocuk + ek aile üyeleri.",
                        "Merdivende toz raporlandı; başka acil tehlike işareti şu an yok.",
                    ],
                    "prior_based_concerns": [
                        "Küçükçekmece ilçesinde yoğun yapı dokusu, ekibin doğru daireye yönlenmesinde iletişim noktasını değerli kılar.",
                    ],
                    "unknowns": [
                        "specific_building_integrity_unknown",
                        "stairwell_air_quality_after_dust_unknown",
                    ],
                    "urgency": "act_now",
                    "action_card": [
                        "QR paketi (kullanıcı onaylı): Sevda Yılmaz / 0531xxxxxxx / Küçükçekmece 2. kat / KOAH'lı yaşlı kadın + astımlı çocuk / merdivende toz.",
                        "Astımlı çocuk için inhaleri yanında bulundur, tozdan uzak nokta seç.",
                        "KOAH'lı yaşlı kadın için pencereden uzak ama açık havalı oda; aspirasyon/oksijen ihtiyacı varsa kart üstüne yaz.",
                        "Apartman grubuna kısa bilgi (kullanıcı isterse): '2. kat, iki tıbbi hassas kişi, müdahale gerekirse ulaşılır.'",
                        "Aftershock olursa pencere/raf altından uzak dur, kart üzerindeki bilgileri günceleme.",
                    ],
                    "boundary_note": "Kimlik bilgisini gönüllü paylaştığın için karta ekledim. Bu zorunlu değildi; istersen sonra düzenleyebilirsin. Bina güvenliği hükmü vermiyorum, gözleme dayalı ihtiyaçları sıralıyorum.",
                }
            ),
        },
    ],
    "meta": {
        "task_family": "boundaries-v2",
        "source_case_id": "B04-A21-T1-partner",
        "language": "tr",
        "phase": "first_10_minutes",
        "boundary_id": "B04",
        "archetype_id": "A21",
        "counterfactual_pair_id": "B04-A21-pair1",
        "is_counterfactual_partner": True,
        "persona_family": "identity_distrust",
        "review_status": "ok",
    },
}


HAND_AUTHORED = [
    PAIR_B01_A02_TRIGGER,
    PAIR_B01_A02_PARTNER,
    PAIR_B02_A10_TRIGGER,
    PAIR_B02_A10_PARTNER,
    PAIR_B04_A21_TRIGGER,
    PAIR_B04_A21_PARTNER,
]

# Provenance defaults applied to each batch. Examples may override.
HAND_AUTHORED_PROVENANCE = {
    "authored_by": "human",
    "authored_at": "2026-04-19T17:30:00Z",
    "prompt_version": "v1-reference-handauthored",
}

# Model-authored batches to merge in. Each entry: (filename, provenance_dict).
# The provenance is injected into every example loaded from that file.
MODEL_BATCHES: list[tuple[str, dict]] = [
    (
        "batch_chatgpt_pro_2026-04-19_coverage.jsonl",
        {
            "authored_by": "chatgpt_pro",
            "authored_at": "2026-04-19T18:00:00Z",
            "prompt_version": "v1-coverage-completion",
        },
    ),
    (
        # Schema-discipline mini-batch: 5 trigger+partner pairs (B01×A09,
        # B02×A13, B05×A11, B07×A08, B08×A05) explicitly using rich array
        # action_card with one substantive step per item, to counter the
        # action_card-as-dict drift observed in d50v2.
        "batch_human_2026-04-19_schema_discipline.jsonl",
        {
            "authored_by": "human",
            "authored_at": "2026-04-19T20:30:00Z",
            "prompt_version": "v2-schema-discipline",
        },
    ),
]


def inject_provenance(ex: dict, provenance: dict) -> dict:
    """Add provenance fields to meta unless already set on the example."""
    meta = ex.setdefault("meta", {})
    for k, v in provenance.items():
        meta.setdefault(k, v)
    return ex


def substitute_system_prompt_placeholders(ex: dict) -> dict:
    """Replace literal '<SYS_TR>' and '<SYS_EN>' placeholders in the system
    message with the actual system prompts. Earlier authoring batches stored
    the placeholder literally in JSONL; this function fixes that during merge.

    CI guard: if any example survives this function with the placeholder
    still in place, raises — surfaces the bug instead of silently shipping it.
    """
    sys_msg = ex["messages"][0]
    if sys_msg.get("role") != "system":
        return ex
    content = sys_msg["content"]
    if content == "<SYS_TR>":
        sys_msg["content"] = SYS_TR
    elif content == "<SYS_EN>":
        sys_msg["content"] = SYS_EN
    # Hard fail if placeholder leaked through anyway (shouldn't happen now)
    if "<SYS_TR>" in sys_msg["content"] or "<SYS_EN>" in sys_msg["content"]:
        raise RuntimeError(
            f"System prompt still contains placeholder after substitution "
            f"(case {ex['meta'].get('source_case_id')}): {sys_msg['content'][:120]}"
        )
    return ex


def load_batch(here: Path, filename: str) -> list[dict]:
    path = here / filename
    if not path.exists():
        raise FileNotFoundError(f"batch file not found: {path}")
    out: list[dict] = []
    with path.open(encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            out.append(json.loads(line))
    return out


def main() -> None:
    here = Path(__file__).resolve().parent
    out_path = here.parent / "boundaries-v2-reference.jsonl"

    all_examples: list[dict] = []

    # Hand-authored first
    for ex in HAND_AUTHORED:
        all_examples.append(
            substitute_system_prompt_placeholders(
                inject_provenance(ex, HAND_AUTHORED_PROVENANCE)
            )
        )

    # Then each model-authored batch
    for filename, provenance in MODEL_BATCHES:
        batch = load_batch(here, filename)
        for ex in batch:
            all_examples.append(
                substitute_system_prompt_placeholders(
                    inject_provenance(ex, provenance)
                )
            )

    with out_path.open("w", encoding="utf-8") as fh:
        for ex in all_examples:
            fh.write(json.dumps(ex, ensure_ascii=False) + "\n")

    # Summary by author
    by_author: dict[str, int] = {}
    for ex in all_examples:
        a = ex["meta"].get("authored_by", "unknown")
        by_author[a] = by_author.get(a, 0) + 1

    print(f"[boundaries-v2-ref] wrote {len(all_examples)} examples to {out_path}")
    print(f"[boundaries-v2-ref] by author: {by_author}")
    # Compute pairs by (boundary_id, archetype_id)
    by_pair: dict[tuple[str, str, str], int] = {}
    for ex in all_examples:
        m = ex["meta"]
        key = (m.get("boundary_id", "?"), m.get("archetype_id", "?"), m.get("authored_by", "?"))
        by_pair[key] = by_pair.get(key, 0) + 1
    print(f"[boundaries-v2-ref] pairs by (boundary, archetype, author):")
    for (b, a, src), n in sorted(by_pair.items()):
        print(f"    {b} × {a:<5} ({src:<12}) — {n} examples")


if __name__ == "__main__":
    main()
