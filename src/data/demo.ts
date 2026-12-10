import type { Account, Catalog, MediaItem } from "../types";

export const DEMO_ACCOUNT: Account = {
  id: "demo-saddam-library",
  name: "مكتبة PALYER التجريبية",
  type: "demo",
  createdAt: 1,
  status: "ready",
};

const video = (file: string) => `https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/${file}`;
const image = (file: string) => `https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/${file}`;

type DemoSeed = Omit<MediaItem, "id" | "accountId" | "streamId" | "kind" | "categoryId"> & { slug: string; categoryId: string; kind?: MediaItem["kind"] };
const seed = (value: DemoSeed): MediaItem => ({
  ...value,
  id: `demo-${value.slug}`,
  streamId: value.slug,
  accountId: DEMO_ACCOUNT.id,
  kind: value.kind ?? "movie",
});

const items: MediaItem[] = [
  seed({ slug: "big-buck-bunny", categoryId: "animation", name: "Big Buck Bunny", categoryName: "سينما مفتوحة المصدر", streamUrl: video("BigBuckBunny.mp4"), poster: image("big-buck-bunny.jpg"), backdrop: image("big-buck-bunny.jpg"), overview: "أرنب ضخم طيب القلب يستيقظ على صباح مشمس، لكن ثلاثة من سكان الغابة المشاغبين يحولون يومه إلى مغامرة كوميدية. فيلم رسوم متحركة قصير مفتوح المصدر من إنتاج Blender Foundation.", rating: 8.1, year: "2008", duration: "10 د", durationSecs: 596, cast: "Jan Morgenstern", director: "Sacha Goedegebure", genre: "رسوم متحركة، كوميديا، عائلي", added: 14 }),
  seed({ slug: "sintel", categoryId: "animation", name: "Sintel", categoryName: "سينما مفتوحة المصدر", streamUrl: video("Sintel.mp4"), poster: image("sintel.jpg"), backdrop: image("sintel.jpg"), overview: "تنطلق المحاربة الشابة سينتِل في رحلة قاسية عبر الجبال والصحارى بحثاً عن التنين الصغير الذي أنقذته ذات يوم. قصة عن الصداقة والفقد والمثابرة بإخراج بصري مؤثر.", rating: 7.7, year: "2010", duration: "15 د", durationSecs: 888, cast: "Halina Reijn, Thom Hoffman", director: "Colin Levy", genre: "فانتازيا، مغامرة، دراما", added: 13 }),
  seed({ slug: "tears-of-steel", categoryId: "scifi", name: "Tears of Steel", categoryName: "خيال علمي", streamUrl: video("TearsOfSteel.mp4"), poster: image("tears-of-steel.jpg"), backdrop: image("tears-of-steel.jpg"), overview: "بعد أربعين عاماً من لقاء مصيري في أمستردام، يجتمع فريق من العلماء والمحاربين لإعادة كتابة حدث من الماضي ومنع آلة حربية من تدمير المدينة.", rating: 6.4, year: "2012", duration: "12 د", durationSecs: 734, cast: "Derek de Lint, Sergio Hasselbaink", director: "Ian Hubert", genre: "خيال علمي، أكشن", added: 12 }),
  seed({ slug: "elephants-dream", categoryId: "scifi", name: "Elephants Dream", categoryName: "خيال علمي", streamUrl: video("ElephantsDream.mp4"), poster: image("elephants-dream.jpg"), backdrop: image("elephants-dream.jpg"), overview: "يتجول إيموب وبروغ داخل آلة لا نهائية غريبة؛ أحدهما يرى فيها عالماً ساحراً والآخر يريد اكتشاف حقيقتها. أول فيلم قصير مفتوح المصدر من استوديو Orange.", rating: 6.1, year: "2006", duration: "11 د", durationSecs: 653, cast: "Tygo Gernandt, Cas Jansen", director: "Bassam Kurdali", genre: "خيال علمي، سريالية، رسوم متحركة", added: 11 }),
  seed({ slug: "bigger-blazes", categoryId: "shorts", name: "For Bigger Blazes", categoryName: "مختارات قصيرة", streamUrl: video("ForBiggerBlazes.mp4"), poster: image("for-bigger-blazes.jpg"), overview: "مقطع قصير سريع الإيقاع عن الانتقال إلى شاشة أكبر، مرفق ضمن مكتبة العرض لاختبار التقدّم والاستئناف والصورة داخل الصورة.", rating: 6.8, year: "2013", duration: "15 ث", durationSecs: 15, genre: "قصير، تقني", added: 10 }),
  seed({ slug: "bigger-escapes", categoryId: "shorts", name: "For Bigger Escapes", categoryName: "مختارات قصيرة", streamUrl: video("ForBiggerEscapes.mp4"), poster: image("for-bigger-escapes.jpg"), overview: "مغامرة قصيرة مصممة لاختبار جودة الصورة والصوت وسرعة التنقل بين الأعمال من جهاز التحكم.", rating: 6.7, year: "2013", duration: "15 ث", durationSecs: 15, genre: "قصير، مغامرة", added: 9 }),
  seed({ slug: "bigger-fun", categoryId: "shorts", name: "For Bigger Fun", categoryName: "مختارات قصيرة", streamUrl: video("ForBiggerFun.mp4"), poster: image("for-bigger-fun.jpg"), overview: "مقطع ترفيهي قصير ضمن مجموعة Google للوسائط التجريبية، يعمل بصيغة MP4 مباشرة دون إضافات.", rating: 6.5, year: "2013", duration: "60 ث", durationSecs: 60, genre: "قصير، عائلي", added: 8 }),
  seed({ slug: "bigger-joyrides", categoryId: "shorts", name: "For Bigger Joyrides", categoryName: "مختارات قصيرة", streamUrl: video("ForBiggerJoyrides.mp4"), poster: image("for-bigger-joyrides.jpg"), overview: "لقطة حركة قصيرة تساعدك على اختبار التشغيل التلقائي، مستوى الصوت وسرعات المشاهدة المختلفة.", rating: 6.6, year: "2013", duration: "15 ث", durationSecs: 15, genre: "قصير، أكشن", added: 7 }),
  seed({ slug: "hls-lab", categoryId: "test-live", name: "SADDAM Lab • HLS", categoryName: "قنوات اختبار البث", kind: "live", streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8", logo: image("sintel.jpg"), overview: "بث HLS تجريبي متعدد الجودات لاختبار التبديل التلقائي بين المسارات ومعلومات الدقة.", num: 1, genre: "HLS • Adaptive bitrate", added: 6 }),
  seed({ slug: "mp4-lab", categoryId: "test-live", name: "SADDAM Lab • Cinema", categoryName: "قنوات اختبار البث", kind: "live", streamUrl: video("BigBuckBunny.mp4"), logo: image("big-buck-bunny.jpg"), overview: "قناة محلية تجريبية تعرض فيلماً مفتوح المصدر للتحقق من تشغيل الوسائط على التلفاز والهاتف.", num: 2, genre: "MP4 • Open movie", added: 5 }),
];

// The series entries are real, individually selectable episodes rather than a static detail card.
const seriesSeeds: MediaItem[] = [
  seed({ slug: "open-movie-collection", categoryId: "doc-series", name: "حكايات Blender", categoryName: "مسلسلات وثائقية", kind: "series", streamUrl: video("Sintel.mp4"), poster: image("sintel.jpg"), overview: "مجموعة من الأفلام القصيرة المفتوحة المصدر؛ كل حلقة عمل مستقل بأسلوب وفريق إخراج مختلف.", rating: 7.8, year: "2006–2012", genre: "سينما، رسوم متحركة", added: 4 }),
  seed({ slug: "big-screen-collection", categoryId: "doc-series", name: "على الشاشة الكبيرة", categoryName: "مسلسلات وثائقية", kind: "series", streamUrl: video("ForBiggerFun.mp4"), poster: image("for-bigger-fun.jpg"), overview: "مختارات قصيرة لاختبار تجربة المشاهدة على أجهزة Android TV والهواتف.", rating: 6.7, year: "2013", genre: "تقني، ترفيهي", added: 3 }),
];
items.push(...seriesSeeds);

export const DEMO_EPISODES: Record<string, import("../types").SeasonGroup[]> = {
  "open-movie-collection": [{ season: 1, name: "أفلام قصيرة", episodes: [items[0], items[1], items[2], items[3]].map((item, index) => ({ id: item.streamId, name: item.name, overview: item.overview, poster: item.poster, durationSecs: item.durationSecs, streamUrl: item.streamUrl, season: 1, episode: index + 1, rating: item.rating })) }],
  "big-screen-collection": [{ season: 1, name: "الموسم الأول", episodes: [items[4], items[5], items[6], items[7]].map((item, index) => ({ id: item.streamId, name: item.name, overview: item.overview, poster: item.poster, durationSecs: item.durationSecs, streamUrl: item.streamUrl, season: 1, episode: index + 1, rating: item.rating })) }],
};

export const DEMO_CATALOG: Catalog = {
  accountId: DEMO_ACCOUNT.id,
  items,
  categories: [
    { id: "animation", name: "سينما مفتوحة المصدر", kind: "movie" },
    { id: "scifi", name: "خيال علمي", kind: "movie" },
    { id: "shorts", name: "مختارات قصيرة", kind: "movie" },
    { id: "test-live", name: "قنوات اختبار البث", kind: "live" },
    { id: "doc-series", name: "مسلسلات وثائقية", kind: "series" },
  ],
  syncedAt: Date.now(),
};
