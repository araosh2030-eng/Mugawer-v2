import type { MainRecyclableCategory } from '../lib/citizenRules';

/**
 * Single source of truth for Mugawer's household recyclables catalog:
 * - Realistic Egyptian buyer-side (collector / "السريح" doorstep payout) prices in EGP
 * - Free-to-use stock product photography (Creative Commons via Openverse / Flickr / Rawpixel)
 *
 * Updating a price or imageUrl here automatically syncs to SQLite on server startup
 * and propagates to Categories, Create Sell Request, and server-side request totals.
 */
export const CATALOG_LAST_UPDATED = '2026-11-27';

export interface RecyclableCatalogConfigItem {
  id: string;
  nameAr: string;
  nameEn: string;
  unit: 'kg' | 'piece';
  price: number;
  category: MainRecyclableCategory;
  icon: string;
  imageUrl: string;
  isCutout?: boolean;
  /** Note documenting researched Egyptian market range or whether value is estimated. */
  pricingNote: string;
}

export const RECYCLABLES_CATALOG: RecyclableCatalogConfigItem[] = [
  // ── Metals ────────────────────────────────────────────────────────────────
  {
    id: 'cat_iron',
    nameAr: 'حديد',
    nameEn: 'Iron',
    unit: 'kg',
    // Researched Egyptian collector ("السريح") household payout: 17–19 EGP/kg (scrap yards 20–24)
    price: 18,
    category: 'metals',
    icon: 'wrench',
    imageUrl: 'https://live.staticflickr.com/2832/34115823175_af61566e63_b.jpg',
    pricingNote: 'Researched Egypt collector rate: 17-19 EGP/kg',
  },
  {
    id: 'cat_aluminum',
    nameAr: 'ألومنيوم',
    nameEn: 'Aluminum',
    unit: 'kg',
    // Researched Egyptian household scrap aluminum: cans 85–90, hard 110–120, soft 130–150 EGP/kg
    price: 115,
    category: 'metals',
    icon: 'layers',
    imageUrl: 'https://live.staticflickr.com/2438/3613515017_50e2e73171_b.jpg',
    pricingNote: 'Researched Egypt collector rate: 85-150 EGP/kg (blended household rate 115)',
  },
  {
    id: 'cat_copper',
    nameAr: 'نحاس',
    nameEn: 'Copper',
    unit: 'kg',
    // Researched Egyptian collector payout for red copper: 400–450 EGP/kg (yellow brass 250–270)
    price: 420,
    category: 'metals',
    icon: 'zap',
    imageUrl: 'https://live.staticflickr.com/4023/4681168119_934db0a149_b.jpg',
    pricingNote: 'Researched Egypt collector rate: 400-450 EGP/kg (red copper)',
  },
  {
    id: 'cat_other_metals',
    nameAr: 'معادن وخردة أخرى',
    nameEn: 'Other metals / scrap',
    unit: 'kg',
    // Estimated blended household tin / zinc / stainless / mixed metal scrap
    price: 35,
    category: 'metals',
    icon: 'nut',
    imageUrl: 'https://live.staticflickr.com/7046/6784187344_af4e833369_b.jpg',
    pricingNote: 'Estimated blended household mixed metals (tin/zinc/stainless)',
  },

  // ── Plastic & Glass ───────────────────────────────────────────────────────
  {
    id: 'cat_plastic',
    nameAr: 'بلاستيك منزلي',
    nameEn: 'Household plastic',
    unit: 'kg',
    // Researched Egyptian collector rate: jerikans/containers 13–15, hard household plastic 18–25 EGP/kg
    price: 16,
    category: 'plastic_glass',
    icon: 'package',
    imageUrl: 'https://live.staticflickr.com/3683/9357572424_af6e5497a5_b.jpg',
    pricingNote: 'Researched Egypt collector rate: 13-25 EGP/kg (mixed household plastic)',
  },
  {
    id: 'cat_pet',
    nameAr: 'زجاجات PET',
    nameEn: 'PET bottles',
    unit: 'kg',
    // Researched Egyptian clean transparent PET water/soda bottles: 25–28 EGP/kg
    price: 25,
    category: 'plastic_glass',
    icon: 'milk',
    imageUrl: 'https://live.staticflickr.com/2834/34081668035_35207b180c_b.jpg',
    pricingNote: 'Researched Egypt market rate: 25-28 EGP/kg (clear PET bottles)',
  },
  {
    id: 'cat_glass',
    nameAr: 'زجاج',
    nameEn: 'Glass',
    unit: 'kg',
    // Estimated household cullet / glass bottles payout by weight (~2–4 EGP/kg)
    price: 3,
    category: 'plastic_glass',
    icon: 'wine',
    imageUrl: 'https://live.staticflickr.com/1085/1313880256_8ecc0df8b6_b.jpg',
    pricingNote: 'Estimated household glass cullet/bottles rate (~2-4 EGP/kg)',
  },

  // ── Oil ───────────────────────────────────────────────────────────────────
  {
    id: 'cat_cooking_oil',
    nameAr: 'زيت قلي مستعمل',
    nameEn: 'Used cooking oil',
    unit: 'kg',
    // Researched Egyptian household oil collectors & apps payout: 15–30 EGP/kg
    price: 25,
    category: 'oil',
    icon: 'droplet',
    imageUrl: 'https://live.staticflickr.com/7078/7083621931_c1b4d9f8d1_b.jpg',
    pricingNote: 'Researched Egypt household used-oil buyer rate: 15-30 EGP/kg',
  },

  // ── Paper & Wood ──────────────────────────────────────────────────────────
  {
    id: 'cat_cardboard',
    nameAr: 'كرتون',
    nameEn: 'Cardboard',
    unit: 'kg',
    // Researched Egyptian collector ("السريح") payout: 6–7 EGP/kg (yards 8–9)
    price: 7,
    category: 'paper_wood',
    icon: 'box',
    imageUrl: 'https://live.staticflickr.com/180/454494396_9afb8c3607_b.jpg',
    pricingNote: 'Researched Egypt collector rate: 6-7 EGP/kg',
  },
  {
    id: 'cat_paper',
    nameAr: 'ورق أبيض ومكتبي',
    nameEn: 'Paper',
    unit: 'kg',
    // Estimated clean white office paper above mixed books/notebooks (6.5–7 EGP/kg)
    price: 9,
    category: 'paper_wood',
    icon: 'file-text',
    imageUrl:
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZnJuZXdzcGFwZXJfcGlsZV9zdGFja19tYXRlcmlhbC1pbWFnZS1reWJkNHBoNC5qcGc.jpg',
    pricingNote: 'Estimated clean white office paper rate (above mixed books)',
  },
  {
    id: 'cat_newspapers',
    nameAr: 'جرائد ومجلات',
    nameEn: 'Newspapers & magazines',
    unit: 'kg',
    // Researched Egyptian collector payout: 5.5–6 EGP/kg
    price: 6,
    category: 'paper_wood',
    icon: 'newspaper',
    imageUrl: 'https://live.staticflickr.com/932/43712537211_1a393f0bdc_b.jpg',
    pricingNote: 'Researched Egypt collector rate: 5.5-6 EGP/kg',
  },
  {
    id: 'cat_books',
    nameAr: 'كتب قديمة',
    nameEn: 'Old books',
    unit: 'kg',
    // Researched Egyptian schoolbooks / notebooks collector payout: 6–7 EGP/kg
    price: 6.5,
    category: 'paper_wood',
    icon: 'book-open',
    imageUrl: 'https://live.staticflickr.com/3162/2956665665_9a1f11be90_b.jpg',
    pricingNote: 'Researched Egypt collector rate: 6-7 EGP/kg',
  },
  {
    id: 'cat_wood',
    nameAr: 'خشب',
    nameEn: 'Wood',
    unit: 'kg',
    // Researched Egyptian scrap wood / pallets: 4–7.5 EGP/kg
    price: 5,
    category: 'paper_wood',
    icon: 'trees',
    imageUrl: 'https://live.staticflickr.com/4112/5197040836_04dc59a308_b.jpg',
    pricingNote: 'Researched Egypt scrap wood/pallets rate: 4-7.5 EGP/kg',
  },

  // ── Textiles ──────────────────────────────────────────────────────────────
  {
    id: 'cat_textiles',
    nameAr: 'ملابس وأقمشة',
    nameEn: 'Cloth & textiles',
    unit: 'kg',
    // Estimated household clothes/textiles for fiber recycling
    price: 12,
    category: 'textiles',
    icon: 'shirt',
    imageUrl: 'https://live.staticflickr.com/1572/25045780746_e412de3f10_b.jpg',
    pricingNote: 'Estimated household textile/fabric recycling payout',
  },

  // ── Electronics ───────────────────────────────────────────────────────────
  {
    id: 'cat_electronics',
    nameAr: 'إلكترونيات قديمة',
    nameEn: 'Old electronics',
    unit: 'kg',
    // Estimated mixed household e-waste / circuit boards payout
    price: 95,
    category: 'electronics',
    icon: 'cpu',
    imageUrl: 'https://live.staticflickr.com/5210/5227842611_e65fa83134_b.jpg',
    pricingNote: 'Estimated mixed household e-waste / circuit boards rate',
  },
  {
    id: 'cat_batteries',
    nameAr: 'بطاريات مستعملة',
    nameEn: 'Used batteries',
    unit: 'kg',
    // Researched Egyptian collector rate for scrap batteries: 30–35 EGP/kg
    price: 35,
    category: 'electronics',
    icon: 'battery',
    imageUrl: 'https://live.staticflickr.com/116/256401902_1c8c64829a_b.jpg',
    pricingNote: 'Researched Egypt collector rate: 30-35 EGP/kg',
  },
  {
    id: 'cat_cables',
    nameAr: 'كابلات وأسلاك',
    nameEn: 'Cables & wires',
    unit: 'kg',
    // Estimated insulated household copper cables/wires prior to stripping
    price: 140,
    category: 'electronics',
    icon: 'cable',
    imageUrl: 'https://live.staticflickr.com/3142/2923863893_097f04286b_b.jpg',
    pricingNote: 'Estimated unstripped insulated household copper cables rate',
  },
  {
    id: 'cat_appliances',
    nameAr: 'أجهزة منزلية قديمة',
    nameEn: 'Old home appliances',
    unit: 'piece',
    // Researched Egyptian scrap appliance payouts: washing machines 500–1000, heaters 550+, fridges 1000+ EGP/piece
    price: 650,
    category: 'electronics',
    icon: 'tv',
    imageUrl: 'https://live.staticflickr.com/2022/2473522040_3571818aac_b.jpg',
    pricingNote: 'Researched Egypt scrap appliance payout: 500-1000+ EGP/piece',
  },

  // ── Other ─────────────────────────────────────────────────────────────────
  {
    id: 'cat_tires',
    nameAr: 'إطارات ومطاط',
    nameEn: 'Tires & rubber',
    unit: 'piece',
    // Researched Egyptian rubber tire scrap: 4–6 EGP/kg × ~8 kg passenger tire ≈ 40 EGP/piece
    price: 40,
    category: 'other',
    icon: 'circle-dot',
    imageUrl: 'https://live.staticflickr.com/5473/11920724166_76f5fe9942_b.jpg',
    pricingNote: 'Researched Egypt scrap tire rate: 4-6 EGP/kg (~40 EGP/passenger tire)',
  },
  {
    id: 'cat_furniture_scrap',
    nameAr: 'خردة أثاث',
    nameEn: 'Furniture scrap',
    unit: 'piece',
    // Estimated household scrap wooden/metal furniture piece payout
    price: 90,
    category: 'other',
    icon: 'armchair',
    imageUrl: 'https://live.staticflickr.com/2441/4273253021_0a1d909646_b.jpg',
    pricingNote: 'Estimated household scrap furniture piece payout',
  },
];
