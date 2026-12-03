/**
 * Tokyo housing-support schemes and advice services.
 *
 * Every entry was checked against the official page on LAST_CHECKED. Descriptions
 * paraphrase only what those pages state. Being listed never means a person is
 * eligible or will be housed. Re-check every entry before each release
 * (`npm run check:links` verifies that each URL still responds).
 */

export const LAST_CHECKED = "2026-12-03";

export type Situation =
  | "refused_screening"
  | "refused_guarantor"
  | "no_guarantor"
  | "self_employed"
  | "non_regular"
  | "between_jobs"
  | "foreign_resident"
  | "past_arrears"
  | "urgent"
  | "low_income";

export type Category =
  | "public"
  | "safetynet"
  | "support_housing"
  | "residential_support"
  | "emergency"
  | "consultation"
  | "credit"
  | "legal";

type L = { ja: string; en: string };

export type HousingSource = {
  id: string;
  category: Category;
  name: L;
  what: L;
  whoFor: L;
  url: string;
  publisher: L;
  situations: Situation[];
  lastChecked: string;
};

const ALL: Situation[] = [
  "refused_screening", "refused_guarantor", "no_guarantor", "self_employed", "non_regular",
  "between_jobs", "foreign_resident", "past_arrears", "urgent", "low_income",
];

const TMG = { ja: "東京都住宅政策本部", en: "Tokyo Metropolitan Government, Bureau of Housing Policy" };

export const SOURCES: HousingSource[] = [
  {
    id: "toei-portal",
    category: "public",
    name: { ja: "都営住宅 入居者募集", en: "Toei (Tokyo metropolitan) housing: applications" },
    what: {
      ja: "都営住宅の入居者募集の案内ページ。毎月募集・随時募集などの募集情報が掲載されています。",
      en: "The portal for applying to Toei metropolitan housing, with monthly and rolling application rounds.",
    },
    whoFor: { ja: "入居資格（収入基準など）を満たす人", en: "People who meet the eligibility rules, including income limits" },
    url: "https://www.juutakuseisaku.metro.tokyo.lg.jp/toei_online",
    publisher: TMG,
    situations: ["low_income", "refused_screening", "refused_guarantor", "no_guarantor", "past_arrears"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "toei-eligibility",
    category: "public",
    name: { ja: "都営住宅の入居資格", en: "Toei housing eligibility" },
    what: { ja: "都営住宅に申し込むための資格の説明。", en: "Explains who can apply for Toei housing." },
    whoFor: { ja: "都営住宅への申込みを考えている人", en: "Anyone considering Toei housing" },
    url: "https://www.juutakuseisaku.metro.tokyo.lg.jp/toei_jutaku/kanri/bosyu/261toei2",
    publisher: TMG,
    situations: ["low_income", "refused_screening", "no_guarantor"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "sasaeru",
    category: "safetynet",
    name: { ja: "東京ささエール住宅（住宅セーフティネット制度）", en: "Tokyo Sasaeru Housing (housing safety-net scheme)" },
    what: {
      ja: "住宅確保要配慮者の入居を拒まない賃貸住宅の登録制度。改正住宅セーフティネット法に基づき東京都が運用しています。",
      en: "A register of rental homes that do not refuse tenants who need housing support, run by Tokyo under the revised Housing Safety Net Act.",
    },
    whoFor: {
      ja: "低額所得者、被災者、高齢者、障害者、子育て世帯など、住宅の確保に配慮が必要な人",
      en: "People who need support to secure housing, such as those on low incomes, disaster victims, older people, disabled people and families with children",
    },
    url: "https://www.juutakuseisaku.metro.tokyo.lg.jp/safety_net/chintaitourokuseido",
    publisher: TMG,
    situations: ALL,
    lastChecked: LAST_CHECKED,
  },
  {
    id: "safetynet-search",
    category: "safetynet",
    name: { ja: "セーフティネット住宅情報提供システム", en: "Safety-net housing information system" },
    what: {
      ja: "登録されたセーフティネット住宅を探せる国土交通省のシステム。",
      en: "The Ministry of Land, Infrastructure, Transport and Tourism's system for searching registered safety-net homes.",
    },
    whoFor: { ja: "セーフティネット住宅を探している人", en: "People looking for a safety-net home" },
    url: "https://safetynet-jutaku.mlit.go.jp/",
    publisher: { ja: "国土交通省", en: "Ministry of Land, Infrastructure, Transport and Tourism" },
    situations: ALL,
    lastChecked: LAST_CHECKED,
  },
  {
    id: "support-juutaku",
    category: "support_housing",
    name: { ja: "居住サポート住宅", en: "Residential support housing" },
    what: {
      ja: "居住支援法人などが大家と連携し、安否確認・見守り・福祉サービスへのつなぎなどの入居中サポートを行う賃貸住宅の認定制度（令和7年10月1日開始）。東京都は町村部の住宅を認定し、区市部は各区市が担当します。",
      en: "A certification scheme, started on 1 October 2025, for rental homes where a residential support corporation works with the landlord to provide check-ins, monitoring and links to welfare services. Tokyo certifies homes in towns and villages; wards and cities handle their own areas.",
    },
    whoFor: { ja: "高齢者、低額所得者、障害者など住宅の確保に配慮が必要な人", en: "People who need support to secure housing, such as older people, people on low incomes and disabled people" },
    url: "https://www.juutakuseisaku.metro.tokyo.lg.jp/safety_net/support_juutaku",
    publisher: TMG,
    situations: ["refused_screening", "refused_guarantor", "no_guarantor", "low_income"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "kyojushien-hojin",
    category: "residential_support",
    name: { ja: "居住支援法人", en: "Residential support corporations" },
    what: {
      ja: "住宅確保要配慮者の民間賃貸住宅への入居を支援する法人。業務には家賃債務保証、住宅相談などの入居支援、見守りなどの生活支援が含まれます。東京都の一覧（PDF）があります。",
      en: "Organisations that help people who need housing support move into private rentals. Their work includes rent-debt guarantees, housing advice and other help moving in, and living support such as check-ins. Tokyo publishes a list (PDF).",
    },
    whoFor: { ja: "住宅の確保に配慮が必要な人", en: "People who need support to secure housing" },
    url: "https://www.juutakuseisaku.metro.tokyo.lg.jp/safety_net/shien/kyojushien",
    publisher: TMG,
    situations: ALL,
    lastChecked: LAST_CHECKED,
  },
  {
    id: "kyojushien-council",
    category: "residential_support",
    name: { ja: "東京都居住支援協議会", en: "Tokyo Residential Support Council" },
    what: {
      ja: "住宅確保要配慮者の入居を支援するために、東京都・区市町村・関係団体が連携する協議会。区市町村ごとの協議会もあります。",
      en: "A council where Tokyo, its municipalities and related organisations work together to help people who need housing support. Many municipalities have their own council.",
    },
    whoFor: { ja: "住宅の確保に配慮が必要な人", en: "People who need support to secure housing" },
    url: "https://www.juutakuseisaku.metro.tokyo.lg.jp/safety_net/ha_council",
    publisher: TMG,
    situations: ["refused_screening", "refused_guarantor", "no_guarantor", "foreign_resident", "low_income"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "tokyo-challenge-net",
    category: "emergency",
    name: { ja: "TOKYOチャレンジネット", en: "TOKYO Challenge Net" },
    what: {
      ja: "インターネットカフェなどで寝泊まりしながら不安定な就労に就いている人や離職した人に、生活支援・居住支援・就労支援・資金貸付の相談を行う東京都のサポートセンター。",
      en: "Tokyo's support centre for people staying overnight in internet cafés and similar places while in insecure work or out of work. It offers advice on living, housing, work and loans.",
    },
    whoFor: { ja: "住まいを失い、ネットカフェなどで寝泊まりしている人", en: "People without a home who sleep in internet cafés or similar places" },
    url: "https://www.tokyo-challenge.net/",
    publisher: { ja: "東京都（TOKYOチャレンジネット）", en: "Tokyo Metropolitan Government (TOKYO Challenge Net)" },
    situations: ["urgent", "between_jobs", "non_regular", "low_income"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "jiritsu-sodan",
    category: "emergency",
    name: { ja: "生活困窮者自立支援制度（自立相談支援機関）", en: "Support for people in financial hardship (self-reliance support offices)" },
    what: {
      ja: "生活に困っている人の相談を受ける国の制度。住居確保給付金などの住まいの支援も、各区市町村の自立相談支援機関が窓口です。東京都が窓口の一覧（PDF）を公開しています。",
      en: "A national scheme for people in financial hardship. Housing support, including the housing security benefit, is handled by each municipality's self-reliance support office. Tokyo publishes a list of these offices (PDF).",
    },
    whoFor: { ja: "生活に困っている人、離職などで住まいを失うおそれがある人", en: "People in financial hardship, including those at risk of losing their home after losing work" },
    url: "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/0000059425.html",
    publisher: { ja: "厚生労働省", en: "Ministry of Health, Labour and Welfare" },
    situations: ["urgent", "between_jobs", "low_income", "non_regular", "self_employed", "past_arrears"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "jiritsu-list",
    category: "consultation",
    name: { ja: "都内の自立相談支援機関 問い合わせ先一覧", en: "Self-reliance support offices in Tokyo: contact list" },
    what: { ja: "区市町村ごとの自立相談支援機関の連絡先一覧（PDF）。", en: "Contact list (PDF) of self-reliance support offices by municipality." },
    whoFor: { ja: "住んでいる地域の相談窓口を探している人", en: "People looking for the advice office in their area" },
    url: "https://www.fukushi.metro.tokyo.lg.jp/documents/d/fukushi/2025-09-24-134345-820",
    publisher: { ja: "東京都福祉局", en: "Tokyo Metropolitan Government, Bureau of Social Welfare" },
    situations: ["urgent", "between_jobs", "low_income", "non_regular", "self_employed", "past_arrears"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "tmg-rental-consult",
    category: "consultation",
    name: { ja: "不動産取引・賃貸住宅に関する相談（東京都）", en: "Advice on property deals and rentals (Tokyo)" },
    what: {
      ja: "東京都の不動産取引・賃貸住宅の相談窓口と相談事例、賃貸トラブル防止ガイドラインなどの案内。",
      en: "Tokyo's advice services and case examples for property deals and rentals, plus its guidelines on preventing rental disputes.",
    },
    whoFor: { ja: "賃貸契約や審査について相談したい人", en: "Anyone who wants advice about a rental contract or screening" },
    url: "https://www.juutakuseisaku.metro.tokyo.lg.jp/fudosan",
    publisher: TMG,
    situations: ["refused_screening", "refused_guarantor", "foreign_resident"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "foreign-rental",
    category: "consultation",
    name: { ja: "外国人の民間賃貸住宅への円滑な入居について", en: "Helping foreign residents rent private housing" },
    what: { ja: "外国人の民間賃貸住宅への入居に関する東京都の案内ページ。", en: "Tokyo's page on foreign residents renting private housing." },
    whoFor: { ja: "外国人居住者", en: "Foreign residents" },
    url: "https://www.juutakuseisaku.metro.tokyo.lg.jp/fudosan/torihiki/gaikoku_nyuukyo",
    publisher: TMG,
    situations: ["foreign_resident"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "cic",
    category: "credit",
    name: { ja: "CIC（指定信用情報機関）情報開示", en: "CIC (designated credit bureau): disclosure" },
    what: {
      ja: "クレジットなどの信用情報を本人が開示請求できます。誤りがある場合の訂正の手がかりになります。",
      en: "Lets you request your own credit information, for example on credit cards. This is the starting point for correcting errors.",
    },
    whoFor: { ja: "自分の信用情報を確認したい人", en: "Anyone who wants to check their credit record" },
    url: "https://www.cic.co.jp/mydata/index.html",
    publisher: { ja: "株式会社シー・アイ・シー", en: "CIC" },
    situations: ["refused_guarantor", "past_arrears", "refused_screening"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "jicc",
    category: "credit",
    name: { ja: "JICC（日本信用情報機構）本人開示", en: "JICC (Japan Credit Information Reference Center): disclosure" },
    what: { ja: "JICC に登録された信用情報の本人開示の申込み。", en: "Apply to see your own credit information held by JICC." },
    whoFor: { ja: "自分の信用情報を確認したい人", en: "Anyone who wants to check their credit record" },
    url: "https://www.jicc.co.jp/kaiji/01",
    publisher: { ja: "株式会社日本信用情報機構", en: "JICC" },
    situations: ["refused_guarantor", "past_arrears", "refused_screening"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "kscc",
    category: "credit",
    name: { ja: "全国銀行個人信用情報センター 本人開示", en: "Japanese Bankers Association credit centre: disclosure" },
    what: { ja: "銀行系の個人信用情報の本人開示の手続き。", en: "How to request your own bank-related credit information." },
    whoFor: { ja: "自分の信用情報を確認したい人", en: "Anyone who wants to check their credit record" },
    url: "https://www.zenginkyo.or.jp/pcic/open/",
    publisher: { ja: "一般社団法人全国銀行協会", en: "Japanese Bankers Association" },
    situations: ["refused_guarantor", "past_arrears"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "houterasu",
    category: "legal",
    name: { ja: "法テラス（日本司法支援センター）", en: "Houterasu (Japan Legal Support Center)" },
    what: {
      ja: "法的なトラブルについて、制度や相談窓口の情報を案内する公的な機関。",
      en: "A public body that gives information about legal schemes and where to get advice on legal problems.",
    },
    whoFor: { ja: "審査や契約について法的な助言が必要な人", en: "Anyone who needs legal advice about a screening or a contract" },
    url: "https://www.houterasu.or.jp/",
    publisher: { ja: "日本司法支援センター", en: "Japan Legal Support Center" },
    situations: ALL,
    lastChecked: LAST_CHECKED,
  },
];

export function matchSources(selected: Situation[], all = SOURCES): HousingSource[] {
  if (selected.length === 0) return all;
  return all.filter((s) => s.situations.some((x) => selected.includes(x)));
}
