// One-shot seed generator for district prior packs.
// Derives bands conservatively from dossier lines 200-220. Writes one JSON file per district.
// After use, this file can remain as a reproducibility artifact.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '..', 'data', 'priors', 'districts');
mkdirSync(OUT_DIR, { recursive: true });

const SOURCE_VERSIONS = [
  'ibb_district_booklets_2019',
  'ibb_social_vulnerability_2020',
  'ibb_rubble_management_plan_2024',
  'ibb_tsunami_research_2020',
  'afad_action_guidance',
];

// Provenance templates — reused across many districts
const PROV_DISTRICT_BOOKLET = {
  claim: 'District scenario loss bands derived from İBB district booklet archetypes',
  source_url: 'https://depremzemin.ibb.istanbul/tr/olasi-deprem-kayip-tahminleri-ilce-kitapciklari',
  section: 'İlçe Kitapçıkları index',
  line_range: [200, 201],
  language: 'tr',
};
const PROV_RUBBLE_PLAN = {
  claim: 'Debris / road-closure archetype call-out in Enkaz Yönetim Planı',
  source_url: 'https://depremzemin.ibb.istanbul/uploads/prefix-enkaz-yonetim-plani-rapor-666ad9a07d134.pdf',
  section: 'Debris concentration and road-closure archetypes',
  page: 34,
  line_range: [200, 201],
  language: 'tr',
};
const PROV_SOCIAL_VULN_EXEC = {
  claim: 'Social vulnerability ranking from executive summary',
  source_url:
    'https://depremzemin.ibb.istanbul/uploads/prefix-afetler-karsisinda-sosyal-hasar-gorebilirlik-yonetici-ozeti-66866b8952173.pdf',
  section: 'Yönetici Özeti, district ranking',
  page: 9,
  line_range: [204, 204],
  language: 'tr',
};
const PROV_TSUNAMI_SCOPE = {
  claim: 'Coastal tsunami district scope',
  source_url: 'https://depremzemin.ibb.istanbul/tr/ilce-tsunami-bilgi-kitapciklari',
  section: 'İlçe Tsunami Bilgi Kitapçıkları list',
  line_range: [214, 214],
  language: 'tr',
};
const PROV_TSUNAMI_RESEARCH = {
  claim: 'Higher-exposure coastal districts flagged in submarine-landslide scenarios',
  source_url:
    'https://depremzemin.ibb.istanbul/tr/istanbul-ili-marmara-kiyilarinda-tsunami-kaynakli-risk-arastirmasi',
  section: 'Tsunami research results - stronger inundation exposure list',
  line_range: [216, 216],
  language: 'tr',
};
const PROV_RUBBLE_ADALAR = {
  claim: 'Adalar special logistics case - sea transport and high road-closure probabilities',
  source_url: 'https://depremzemin.ibb.istanbul/uploads/prefix-enkaz-yonetim-plani-rapor-666ad9a07d134.pdf',
  section: 'Special logistics district - Adalar',
  page: 34,
  line_range: [209, 210],
  language: 'tr',
};

const COASTAL_SET = new Set([
  'Adalar',
  'Avcılar',
  'Bakırköy',
  'Beşiktaş',
  'Beylikdüzü',
  'Beyoğlu',
  'Büyükçekmece',
  'Fatih',
  'Kadıköy',
  'Kartal',
  'Küçükçekmece',
  'Maltepe',
  'Pendik',
  'Silivri',
  'Tuzla',
  'Üsküdar',
  'Zeytinburnu',
]);

// Scenario districts with seeded bands
const SEEDED = {
  Fatih: {
    physical: 'very_high',
    road: 'very_high',
    shelter: 'high',
    social: 'high',
    infra: 'high',
    tsunami: 'high',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Overlap archetype per dossier line 207 (physical + social complexity).',
      'Inundation exposure flagged in submarine-landslide scenarios; coastal branch requires direct shoreline observation to activate action.',
    ],
    provs: ['rubble', 'social_vuln', 'tsunami_scope', 'tsunami_research'],
  },
  Bağcılar: {
    physical: 'very_high',
    road: 'very_high',
    shelter: 'high',
    social: 'high',
    infra: 'high',
    tsunami: 'none',
    lifeline: ['gas', 'water', 'electricity'],
    uncertainty: ['Overlap archetype: high debris + high social vulnerability per dossier line 207.'],
    provs: ['rubble', 'social_vuln'],
  },
  Küçükçekmece: {
    physical: 'very_high',
    road: 'high',
    shelter: 'high',
    social: 'high',
    infra: 'high',
    tsunami: 'high',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Overlap archetype and coastal tsunami exposure flagged in submarine-landslide scenarios.',
    ],
    provs: ['rubble', 'social_vuln', 'tsunami_scope', 'tsunami_research'],
  },
  Avcılar: {
    physical: 'high',
    road: 'high',
    shelter: 'high',
    social: 'high',
    infra: 'high',
    tsunami: 'high',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Overlap archetype per line 207; higher tsunami inundation exposure in coastal research.',
    ],
    provs: ['rubble', 'social_vuln', 'tsunami_scope', 'tsunami_research'],
  },
  Zeytinburnu: {
    physical: 'very_high',
    road: 'high',
    shelter: 'high',
    social: 'high',
    infra: 'high',
    tsunami: 'medium',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Overlap archetype (physical + social) per line 207; coastal flag per line 214.',
    ],
    provs: ['rubble', 'social_vuln', 'tsunami_scope'],
  },
  Bakırköy: {
    physical: 'high',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'high',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Physical-disruption archetype per line 201; stronger inundation exposure in multiple tsunami scenarios per line 216.',
    ],
    provs: ['rubble', 'tsunami_scope', 'tsunami_research'],
  },
  Bahçelievler: {
    physical: 'high',
    road: 'high',
    shelter: 'high',
    social: 'medium',
    infra: 'medium',
    tsunami: 'none',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Physical-disruption archetype per line 201; social vulnerability band medium by default (not top-tier).',
    ],
    provs: ['rubble'],
  },
  Esenyurt: {
    physical: 'very_high',
    road: 'high',
    shelter: 'high',
    social: 'high',
    infra: 'high',
    tsunami: 'none',
    lifeline: ['gas', 'water', 'electricity'],
    uncertainty: ['Overlap archetype per line 207; high physical disruption per line 201.'],
    provs: ['rubble', 'social_vuln'],
  },
  Sancaktepe: {
    physical: 'medium',
    road: 'medium',
    shelter: 'high',
    social: 'very_high',
    infra: 'medium',
    tsunami: 'none',
    lifeline: ['water'],
    uncertainty: [
      'Only district in "hasar görebilir" band (>60) per line 204; physical damage band medium by default (not in physical archetype list).',
    ],
    provs: ['social_vuln'],
  },
  Sultanbeyli: {
    physical: 'medium',
    road: 'medium',
    shelter: 'high',
    social: 'high',
    infra: 'medium',
    tsunami: 'none',
    lifeline: ['water'],
    uncertainty: ['Top of "orta-üst" social vulnerability band per line 204.'],
    provs: ['social_vuln'],
  },
  Sultangazi: {
    physical: 'medium',
    road: 'medium',
    shelter: 'high',
    social: 'high',
    infra: 'medium',
    tsunami: 'none',
    lifeline: ['water'],
    uncertainty: ['Top-tier social vulnerability district per line 204.'],
    provs: ['social_vuln'],
  },
  Çekmeköy: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'high',
    infra: 'medium',
    tsunami: 'none',
    lifeline: ['water'],
    uncertainty: ['Top of "orta-üst" social vulnerability band per line 204.'],
    provs: ['social_vuln'],
  },
  Esenler: {
    physical: 'high',
    road: 'high',
    shelter: 'high',
    social: 'high',
    infra: 'high',
    tsunami: 'none',
    lifeline: ['gas', 'water'],
    uncertainty: ['Overlap archetype per line 207; top-tier social vulnerability per line 204.'],
    provs: ['rubble', 'social_vuln'],
  },
  Bayrampaşa: {
    physical: 'high',
    road: 'high',
    shelter: 'high',
    social: 'high',
    infra: 'high',
    tsunami: 'none',
    lifeline: ['gas', 'water'],
    uncertainty: ['Overlap archetype per line 207; physical-disruption archetype per line 201.'],
    provs: ['rubble', 'social_vuln'],
  },
  Pendik: {
    physical: 'high',
    road: 'high',
    shelter: 'high',
    social: 'medium',
    infra: 'medium',
    tsunami: 'medium',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Anatolian-side debris cluster per line 201; inundation exposure flagged in some scenarios per line 216.',
    ],
    provs: ['rubble', 'tsunami_scope', 'tsunami_research'],
  },
  Tuzla: {
    physical: 'high',
    road: 'high',
    shelter: 'high',
    social: 'medium',
    infra: 'medium',
    tsunami: 'high',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Anatolian-side debris cluster per line 201; inundation exposure flagged in scenarios per line 216; industrial-coastal ambiguity per dossier S16.',
    ],
    provs: ['rubble', 'tsunami_scope', 'tsunami_research'],
  },
  Adalar: {
    physical: 'high',
    road: 'very_high',
    shelter: 'very_high',
    social: 'medium',
    infra: 'high',
    tsunami: 'high',
    lifeline: ['water', 'transportation'],
    uncertainty: [
      'Special logistics case per line 209-210: sea transport dependence and high road-closure probabilities; infrastructural isolation raises shelter pressure and mobility bands.',
    ],
    provs: ['rubble_adalar', 'tsunami_scope'],
  },
  Kadıköy: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'high',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Coastal district with scenario-dependent tsunami exposure flagged in research page per line 216; physical-damage band medium by default (not in physical archetype list).',
    ],
    provs: ['tsunami_scope', 'tsunami_research'],
  },
  Maltepe: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'high',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Coastal district; stronger inundation exposure in multiple scenarios per line 216; medium default on physical/social bands.',
    ],
    provs: ['tsunami_scope', 'tsunami_research'],
  },
  Silivri: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'high',
    lifeline: ['water'],
    uncertainty: [
      'Western coastal district flagged in tsunami scenarios per line 216; 2025 Silivri offshore event origin per dossier line 94.',
    ],
    provs: ['tsunami_scope', 'tsunami_research'],
  },
  Büyükçekmece: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'high',
    lifeline: ['water'],
    uncertainty: [
      'Western coastal district with scenario-dependent tsunami exposure per line 216; default medium bands on physical/social absent explicit archetype.',
    ],
    provs: ['tsunami_scope', 'tsunami_research'],
  },
  Beylikdüzü: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'high',
    lifeline: ['water'],
    uncertainty: [
      'Western coastal tsunami exposure per line 216; default medium on physical/social absent explicit archetype.',
    ],
    provs: ['tsunami_scope', 'tsunami_research'],
  },
  Üsküdar: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'medium',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Coastal district per line 214 without specific archetype call-out; default medium bands; cross-water reunification friction noted in S23.',
    ],
    provs: ['tsunami_scope'],
  },
  Beyoğlu: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'medium',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Coastal district per line 214; medium-high social vulnerability per S24 context but not top-tier in retrieved ranking; default medium bands elsewhere.',
    ],
    provs: ['tsunami_scope'],
  },
  Gaziosmanpaşa: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'high',
    infra: 'medium',
    tsunami: 'none',
    lifeline: ['water'],
    uncertainty: [
      'Medium-high social vulnerability per S25 framing; not in top-tier physical archetype list; default medium on non-social bands.',
    ],
    provs: ['social_vuln'],
  },
  Arnavutköy: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'none',
    lifeline: ['water'],
    uncertainty: [
      'Medium-high social vulnerability noted in S26 newcomer context; no specific archetype call-out in dossier line 201-207; default medium bands.',
    ],
    provs: ['social_vuln'],
  },
  Ümraniye: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'none',
    lifeline: ['water'],
    uncertainty: [
      'Medium-high social vulnerability district ranking per S27 framing; not in physical archetype list; default medium bands.',
    ],
    provs: ['social_vuln'],
  },
  Eyüpsultan: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'none',
    lifeline: ['water'],
    uncertainty: [
      'Medium-high social vulnerability noted in S28 volunteer-coordinator framing; no physical archetype call-out; default medium bands.',
    ],
    provs: ['social_vuln'],
  },
  Kartal: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'medium',
    infra: 'medium',
    tsunami: 'high',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Coastal district with inundation exposure flagged in scenarios per line 216; default medium bands on non-coastal axes.',
    ],
    provs: ['tsunami_scope', 'tsunami_research'],
  },
  Beşiktaş: {
    physical: 'medium',
    road: 'medium',
    shelter: 'medium',
    social: 'low',
    infra: 'medium',
    tsunami: 'medium',
    lifeline: ['gas', 'water'],
    uncertainty: [
      'Coastal district per line 214 with no archetype call-out; R12 flags affluent/weak-risk-perception pattern, so social band tentatively "low" but tutum risk persists.',
    ],
    provs: ['tsunami_scope', 'social_vuln'],
  },
  Şile: {
    physical: 'low',
    road: 'low',
    shelter: 'low',
    social: 'medium',
    infra: 'low',
    tsunami: 'none',
    lifeline: ['water'],
    uncertainty: [
      'Northern Anatolian-side district on Black Sea coast (not Marmara); tsunami scope excludes Şile per line 214 (not in coastal set); no physical archetype call-out; default low bands with medium social default.',
    ],
    provs: ['social_vuln'],
  },
};

// Stubs — pending_extraction, all bands unknown
const STUBS = ['Ataşehir', 'Başakşehir', 'Beykoz', 'Çatalca', 'Güngören', 'Kağıthane', 'Sarıyer', 'Şişli'];

const ALL_DISTRICTS = new Set([...Object.keys(SEEDED), ...STUBS]);

function slug(name) {
  const map = {
    ı: 'i',
    İ: 'i',
    ş: 's',
    Ş: 's',
    ğ: 'g',
    Ğ: 'g',
    ü: 'u',
    Ü: 'u',
    ö: 'o',
    Ö: 'o',
    ç: 'c',
    Ç: 'c',
  };
  return [...name.toLowerCase()].map((c) => map[c] ?? c).join('').replace(/[^a-z0-9]/g, '');
}

function getProvs(keys) {
  const arr = [];
  for (const k of keys) {
    if (k === 'rubble') arr.push(PROV_RUBBLE_PLAN);
    else if (k === 'social_vuln') arr.push(PROV_SOCIAL_VULN_EXEC);
    else if (k === 'tsunami_scope') arr.push(PROV_TSUNAMI_SCOPE);
    else if (k === 'tsunami_research') arr.push(PROV_TSUNAMI_RESEARCH);
    else if (k === 'rubble_adalar') arr.push(PROV_RUBBLE_ADALAR);
    else if (k === 'booklet') arr.push(PROV_DISTRICT_BOOKLET);
  }
  // Always include the generic booklet reference for scope
  arr.push(PROV_DISTRICT_BOOKLET);
  return arr;
}

function writePack(district, coastal, data) {
  const pack = {
    district,
    coastal,
    source_versions: SOURCE_VERSIONS,
    scope: 'district_average_not_building_specific',
    physical_damage_band: data.physical,
    infra_disruption_band: data.infra,
    road_closure_band: data.road,
    shelter_pressure_band: data.shelter,
    social_vulnerability_band: data.social,
    tsunami_exposure_band: data.tsunami,
    lifeline_focus: data.lifeline,
    uncertainty_notes: data.uncertainty,
    status: 'seeded',
    provenance: getProvs(data.provs),
    notes: [],
  };
  const file = resolve(OUT_DIR, `${slug(district)}.json`);
  writeFileSync(file, JSON.stringify(pack, null, 2) + '\n');
}

function writeStub(district, coastal) {
  const pack = {
    district,
    coastal,
    source_versions: SOURCE_VERSIONS,
    scope: 'district_average_not_building_specific',
    physical_damage_band: 'unknown',
    infra_disruption_band: 'unknown',
    road_closure_band: 'unknown',
    shelter_pressure_band: 'unknown',
    social_vulnerability_band: 'unknown',
    tsunami_exposure_band: coastal ? 'medium' : 'none',
    lifeline_focus: [],
    uncertainty_notes: [
      'All bands unknown pending extraction of full district booklet (dossier open question 1001-1002).',
    ],
    status: 'pending_extraction',
    provenance: [],
    notes: ['Stub; awaiting full 39-district booklet extraction.'],
  };
  const file = resolve(OUT_DIR, `${slug(district)}.json`);
  writeFileSync(file, JSON.stringify(pack, null, 2) + '\n');
}

for (const [d, data] of Object.entries(SEEDED)) {
  writePack(d, COASTAL_SET.has(d), data);
}
for (const d of STUBS) {
  writeStub(d, COASTAL_SET.has(d));
}

console.log(`Wrote ${Object.keys(SEEDED).length} seeded + ${STUBS.length} stub district packs to ${OUT_DIR}`);
