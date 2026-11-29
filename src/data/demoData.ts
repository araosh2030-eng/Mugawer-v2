export interface DemoStoreListing {
  id: string;
  category: 'appliances' | 'furniture' | 'mobility' | 'electronics';
  priceEgp: number;
  image: string;
  demoPhone?: string;
  isDemo: true;
  ar: {
    title: string;
    condition: string;
    area: string;
    meetingLocation: string;
    sellerName: string;
    description: string;
    categoryLabel: string;
  };
  en: {
    title: string;
    condition: string;
    area: string;
    meetingLocation: string;
    sellerName: string;
    description: string;
    categoryLabel: string;
  };
}

export interface SubscriptionTier {
  id: 'pay_per_request' | 'premium' | 'pro';
  priceEgp: number | null;
  highlighted?: boolean;
  ar: {
    name: string;
    priceLabel: string;
    subtitle: string;
    perks: string[];
    cta: string;
  };
  en: {
    name: string;
    priceLabel: string;
    subtitle: string;
    perks: string[];
    cta: string;
  };
}

export const LOGO_ASSETS = {
  full1024: '/assets/aistudio/mugawer-logo_3f7935e0.png',
  standard512: '/assets/aistudio/mugawer-logo-512_a8e96973.png',
  icon192: '/assets/aistudio/mugawer-logo-192_7fcc4f02.png',
  dark1024: '/assets/aistudio/mugawer-logo-dark_5f503124.png',
  dark512: '/assets/aistudio/mugawer-logo-dark-512_c09677a7.png',
  dark192: '/assets/aistudio/mugawer-logo-dark-192_d4a5bcf8.png',
} as const;

export { HERO_SLIDES, type HeroSlide } from './heroSlides';

export const DEMO_STORE_LISTINGS: DemoStoreListing[] = [
  {
    id: 'listing-blender',
    category: 'appliances',
    priceEgp: 650,
    image: '/src/assets/images/store_kitchen_blender_1795709698945.jpg',
    demoPhone: '0100-000-0101',
    isDemo: true,
    ar: {
      title: 'خلاط مطبخ ستانلس بشفشق زجاج',
      condition: 'بحالة جيدة',
      area: 'المعادي، القاهرة',
      meetingLocation: 'أمام محطة مترو المعادي — بوابة شارع 9',
      sellerName: 'سارة م. (حساب تجريبي)',
      description: 'استعمال خفيف سنة واحدة، الموتور شغال بكفاءة والشفشق الزجاج سليم من غير أي شرخ.',
      categoryLabel: 'أجهزة منزلية',
    },
    en: {
      title: 'Stainless kitchen blender with glass jar',
      condition: 'Good condition',
      area: 'Maadi, Cairo',
      meetingLocation: 'Outside Maadi Metro Station — Street 9 exit',
      sellerName: 'Sara M. (demo seller)',
      description: 'Lightly used for one year, strong motor, clean glass pitcher with no cracks.',
      categoryLabel: 'Home appliances',
    },
  },
  {
    id: 'listing-desk',
    category: 'furniture',
    priceEgp: 1450,
    image: '/src/assets/images/store_study_desk_1795709699608.jpg',
    demoPhone: '0110-000-0202',
    isDemo: true,
    ar: {
      title: 'مكتب مذاكرة خشب زان مع كرسي',
      condition: 'بحالة جيدة',
      area: 'الدقي، الجيزة',
      meetingLocation: 'ميدان المساحة، الدقي — المعاينة والاستلام بالاتفاق',
      sellerName: 'كريم ع. (حساب تجريبي)',
      description: 'مكتب متين بدرجين، مناسب للطلبة أو الشغل من البيت، الخشب نظيف وجاهز للاستخدام.',
      categoryLabel: 'أثاث منزلي',
    },
    en: {
      title: 'Solid beechwood study desk with chair',
      condition: 'Good condition',
      area: 'Dokki, Giza',
      meetingLocation: 'Mesaha Square, Dokki — inspect & pick up in person',
      sellerName: 'Karim A. (demo seller)',
      description: 'Sturdy two-drawer desk ideal for studying or remote work. Clean finish, ready to use.',
      categoryLabel: 'Home furniture',
    },
  },
  {
    id: 'listing-bicycle',
    category: 'mobility',
    priceEgp: 2800,
    image: '/src/assets/images/store_city_bicycle_1795709700397.jpg',
    isDemo: true,
    ar: {
      title: 'عجلة مدينة مقاس 26 بسلة أمامية',
      condition: 'بحالة جيدة',
      area: 'مصر الجديدة، القاهرة',
      meetingLocation: 'محيط حديقة الميريلاند، مصر الجديدة',
      sellerName: 'يوسف ت. (حساب تجريبي)',
      description: 'فرامل وكاوتش بحالة ممتازة، مناسبة لمشاوير الحي اليومية. التواصل بعد تسجيل الدخول.',
      categoryLabel: 'أدوات ومعدات',
    },
    en: {
      title: '26-inch city commuter bicycle with basket',
      condition: 'Good condition',
      area: 'Heliopolis, Cairo',
      meetingLocation: 'Near Merryland Park, Heliopolis',
      sellerName: 'Youssef T. (demo seller)',
      description: 'Brakes and tires in solid shape, practical for neighborhood errands. Contact after sign-in.',
      categoryLabel: 'Tools & gear',
    },
  },
  {
    id: 'listing-monitor',
    category: 'electronics',
    priceEgp: 2100,
    image: '/src/assets/images/store_monitor_screen_1795709705251.jpg',
    demoPhone: '0120-000-0404',
    isDemo: true,
    ar: {
      title: 'شاشة كمبيوتر 24 بوصة IPS',
      condition: 'مستعمل - يعمل بكفاءة',
      area: 'مدينة نصر، القاهرة',
      meetingLocation: 'أمام النادي الأهلي — فرع مدينة نصر',
      sellerName: 'ندى خ. (حساب تجريبي)',
      description: 'ألوان واضحة ومن غير أي بيكسل ميت، مع كابل الكهرباء وكابل HDMI.',
      categoryLabel: 'إلكترونيات',
    },
    en: {
      title: '24-inch IPS computer monitor',
      condition: 'Used — works well',
      area: 'Nasr City, Cairo',
      meetingLocation: 'Outside Al Ahly Club — Nasr City branch',
      sellerName: 'Nada K. (demo seller)',
      description: 'Sharp display with zero dead pixels, includes power cable and HDMI cable.',
      categoryLabel: 'Electronics',
    },
  },
];

export const RESTAURANT_TIERS: SubscriptionTier[] = [
  {
    id: 'pay_per_request',
    priceEgp: null,
    ar: {
      name: 'الدفع بالطلب',
      priceLabel: 'بدون اشتراك شهري',
      subtitle: 'مناسب للمحلات اللي كميتها مش ثابتة كل أسبوع',
      perks: [
        'التكلفة بتظهر بوضوح قبل تأكيد كل طلب',
        'تخلص آمن من زيت القلي والكرتون والعبوات',
        'بدون التزام شهري أو عقد ثابت',
      ],
      cta: 'سجّل مطعمك أو محلك',
    },
    en: {
      name: 'Pay per request',
      priceLabel: 'No monthly subscription',
      subtitle: 'Fits shops with irregular weekly volumes',
      perks: [
        'Exact cost shown upfront before confirming each request',
        'Safe disposal for used frying oil, cartons, and packaging',
        'No monthly commitment',
      ],
      cta: 'Register your business',
    },
  },
  {
    id: 'premium',
    priceEgp: 100,
    highlighted: true,
    ar: {
      name: 'بريميوم (Premium)',
      priceLabel: '100 ج.م / شهرياً',
      subtitle: 'للسلاسل والمطاعم ذات الفروع المتعددة والأحجام الكبيرة',
      perks: [
        'كل مزايا باقة برو بالكامل',
        'أولوية توجيه وتنفيذ فوري للطلبات',
        'تقرير شهري بكميات المخلفات حسب الخامة',
        'إدارة عدة فروع من حساب واحد',
      ],
      cta: 'اختر باقة بريميوم',
    },
    en: {
      name: 'Premium',
      priceLabel: '100 EGP / month',
      subtitle: 'For multi-branch restaurants and higher daily volumes',
      perks: [
        'Everything included in Pro',
        'Priority dispatch and immediate order handling',
        'Monthly waste report broken down by material',
        'Multiple shop branches under one account',
      ],
      cta: 'Choose Premium',
    },
  },
  {
    id: 'pro',
    priceEgp: 50,
    ar: {
      name: 'برو (Pro)',
      priceLabel: '50 ج.م / شهرياً',
      subtitle: 'للمطاعم والكافيهات اللي محتاجة مواعيد استلام منتظمة',
      perks: [
        'جدول استلام دوري أسبوعي أو شهري',
        'فواتير وإيصالات لكل عملية استلام',
        'تتبع جغرافي أساسي لوصول المندوب',
      ],
      cta: 'اختر باقة برو',
    },
    en: {
      name: 'Pro',
      priceLabel: '50 EGP / month',
      subtitle: 'For restaurants and cafes needing regular scheduled pickups',
      perks: [
        'Recurring weekly or monthly pickup schedule',
        'Per-pickup invoices and disposal receipts',
        'Basic live geographic tracking of collector arrival',
      ],
      cta: 'Choose Pro',
    },
  },
];
