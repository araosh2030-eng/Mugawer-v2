export type Lang = 'ar' | 'en';

export interface Translations {
  common: {
    brandAr: string;
    brandEn: string;
    tagline: string;
    egp: string;
    kg: string;
    gram: string;
    points: string;
    demoBanner: string;
    demoShort: string;
    learnMore: string;
    backHome: string;
    commissionShort: string;
    close: string;
    next: string;
    prev: string;
    pause: string;
    play: string;
  };
  nav: {
    home: string;
    citizens: string;
    services: string;
    storePreview: string;
    about: string;
    login: string;
    register: string;
    langSwitchLabel: string;
    langSwitchAria: string;
    themeLight: string;
    themeDark: string;
    themeToggleAria: string;
    openMenu: string;
    closeMenu: string;
  };
  hero: {
    headline: string;
    subheadline: string;
    primaryCta: string;
    secondaryCta: string;
    slideCounterLabel: string;
    trustPoints: string[];
  };
  sections: {
    heading: string;
    subheading: string;
    citizens: {
      title: string;
      audience: string;
      description: string;
      highlights: string[];
      cta: string;
      statusLabel: string;
    };
    restaurants: {
      title: string;
      audience: string;
      description: string;
      highlights: string[];
      cta: string;
      statusLabel: string;
    };
    collectors: {
      title: string;
      audience: string;
      description: string;
      highlights: string[];
      cta: string;
      statusLabel: string;
    };
  };
  loginAsWhat: {
    heading: string;
    subheading: string;
    items: Array<{
      roleKey: 'citizen' | 'business' | 'collector';
      title: string;
      fitFor: string;
      whatYouGet: string;
      cta: string;
    }>;
    riderBannerTitle: string;
    riderBannerDesc: string;
    riderBannerCta: string;
  };
  priceCalc: {
    heading: string;
    subheading: string;
    demoNotice: string;
    indexTitle: string;
    perKg: string;
    calcTitle: string;
    materialLabel: string;
    weightLabel: string;
    unitKg: string;
    unitG: string;
    weightPlaceholder: string;
    cashPayoutLabel: string;
    cashPayoutNote: string;
    walletPayoutLabel: string;
    walletFeeLabel: string;
    walletCommissionNotice: string;
    pointsEarnedLabel: string;
    pointsEarnedNote: string;
    sellCta: string;
    zeroMinNote: string;
  };
  points: {
    heading: string;
    subheading: string;
    perRequestTitle: string;
    perRequestValue: string;
    perRequestDesc: string;
    rateTitle: string;
    rateValue: string;
    rateDesc: string;
    redeemTitle: string;
    redeemDesc: string;
    converterTitle: string;
    converterInputLabel: string;
    grossValueLabel: string;
    walletAfterFeeLabel: string;
    feeLine: string;
    offersAltNote: string;
  };
  tiers: {
    heading: string;
    subheading: string;
    note: string;
    popularLabel: string;
  };
  storeTeaser: {
    heading: string;
    subheading: string;
    demoNotice: string;
    p2pNotice: string;
    viewAllCta: string;
    searchPlaceholder: string;
    allCategories: string;
    categories: {
      appliances: string;
      furniture: string;
      mobility: string;
      electronics: string;
    };
    emptyState: string;
    viewDetails: string;
    modalMeetingLabel: string;
    modalSellerLabel: string;
    modalPhoneLabel: string;
    modalPhoneHidden: string;
    modalNoPaymentNote: string;
    modalLoginCta: string;
  };
  citizensPage: {
    breadcrumb: string;
    headline: string;
    subheading: string;
    primaryCta: string;
    secondaryCta: string;
    whyHeading: string;
    whyItems: Array<{
      title: string;
      body: string;
    }>;
    workflowHeading: string;
    workflowSubheading: string;
    steps: Array<{
      num: string;
      state: string;
      title: string;
      desc: string;
    }>;
    payoutsHeading: string;
    payoutsSubheading: string;
    payoutMethods: Array<{
      title: string;
      detail: string;
    }>;
    walletDisclosureBox: string;
    bottomCtaHeading: string;
    bottomCtaDesc: string;
    bottomCtaButton: string;
  };
  aboutPage: {
    heading: string;
    subheading: string;
    storyHeading: string;
    storyParagraphs: string[];
    pillarsHeading: string;
    pillars: Array<{
      title: string;
      desc: string;
    }>;
    privacyHeading: string;
    privacyBody: string;
  };
  servicesPage: {
    heading: string;
    subheading: string;
    cards: Array<{
      title: string;
      desc: string;
      linkLabel: string;
      href: string;
    }>;
  };
  auth: {
    demoUiBanner: string;
    loginHeading: string;
    loginSubheading: string;
    tabPhone: string;
    tabEmail: string;
    phoneLabel: string;
    phonePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    useOtpToggle: string;
    usePasswordToggle: string;
    otpCodeLabel: string;
    otpPlaceholder: string;
    sendOtpDemo: string;
    otpSentNote: string;
    loginSubmit: string;
    orContinueWith: string;
    googleCta: string;
    noAccountPrompt: string;
    goToRegister: string;
    hasAccountPrompt: string;
    goToLogin: string;
    registerHeading: string;
    registerSubheading: string;
    stepMethodLabel: string;
    stepRoleLabel: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    districtLabel: string;
    districtPlaceholder: string;
    roleCitizenTitle: string;
    roleCitizenDesc: string;
    roleBusinessTitle: string;
    roleBusinessDesc: string;
    roleCollectorTitle: string;
    roleCollectorDesc: string;
    companyCheckboxLabel: string;
    companyCheckboxHint: string;
    companyNameLabel: string;
    companyNamePlaceholder: string;
    commercialRegLabel: string;
    commercialRegPlaceholder: string;
    fleetSizeLabel: string;
    fleetSizePlaceholder: string;
    registerSubmit: string;
    loginSuccessTitle: string;
    loginSuccessDesc: string;
    registerSuccessTitle: string;
    registerSuccessDesc: string;
    resetDemo: string;
    errors: {
      fullName: string;
      phone: string;
      email: string;
      password: string;
      otp: string;
      district: string;
      companyName: string;
      commercialReg: string;
    };
  };
  riderPage: {
    heading: string;
    subheading: string;
    subscriptionNoticeTitle: string;
    subscriptionNoticeBody: string;
    perksHeading: string;
    perks: string[];
    formHeading: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    governorateLabel: string;
    governoratePlaceholder: string;
    areaLabel: string;
    areaPlaceholder: string;
    vehicleLabel: string;
    vehicleOptions: {
      tricycle: string;
      car: string;
      pickup: string;
    };
    notesLabel: string;
    notesPlaceholder: string;
    acceptSubLabel: string;
    submitCta: string;
    successTitle: string;
    successBody: string;
    errors: {
      fullName: string;
      phone: string;
      governorate: string;
      area: string;
      vehicleType: string;
      acceptedSubscriptionNote: string;
    };
  };
  legal: {
    termsHeading: string;
    termsUpdated: string;
    termsSections: Array<{ title: string; body: string }>;
    privacyHeading: string;
    privacyUpdated: string;
    privacySections: Array<{ title: string; body: string }>;
    contactHeading: string;
    contactSubheading: string;
    contactName: string;
    contactPhoneOrEmail: string;
    contactMessage: string;
    contactSubmit: string;
    contactSuccess: string;
    contactError: string;
  };
  footer: {
    summary: string;
    navTitle: string;
    sectionsTitle: string;
    legalTitle: string;
    applyRider: string;
    contact: string;
    terms: string;
    privacy: string;
    socialHeading: string;
    demoFootnote: string;
    copyright: string;
    creditNote: string;
  };
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  ar: {
    common: {
      brandAr: 'مُجاور',
      brandEn: 'MUGAWER',
      tagline: 'سوق التدوير في منطقتك',
      egp: 'ج.م',
      kg: 'كجم',
      gram: 'جرام',
      points: 'نقطة',
      demoBanner: 'بيانات وأسعار تجريبية للعرض فقط — بدون حسابات أو مدفوعات حقيقية حالياً',
      demoShort: 'بيانات تجريبية',
      learnMore: 'اعرف أكتر',
      backHome: 'العودة للرئيسية',
      commissionShort: 'عمولة 0.5% على السحب للمحفظة فقط — التجميع وطلبات البيع مجانية، والكاش عند الاستلام بدون عمولة',
      close: 'إغلاق',
      next: 'التالي',
      prev: 'السابق',
      pause: 'إيقاف مؤقت',
      play: 'تشغيل العرض',
    },
    nav: {
      home: 'الرئيسية',
      citizens: 'المواطنين',
      services: 'خدماتنا',
      storePreview: 'متجر التبادل',
      about: 'من نحن',
      login: 'تسجيل الدخول',
      register: 'حساب جديد',
      langSwitchLabel: 'EN',
      langSwitchAria: 'التبديل إلى اللغة الإنجليزية',
      themeLight: 'نهاري',
      themeDark: 'ليلي',
      themeToggleAria: 'تبديل الوضع الليلي والنهاري',
      openMenu: 'فتح القائمة',
      closeMenu: 'إغلاق القائمة',
    },
    hero: {
      headline: 'من الزيوت المستعملة إلى الأجهزة القديمة.. حوّل مخلفاتك لكاش أو مكافآت من باب بيتك',
      subheadline:
        'مُجاور بيربط بيوت ومطاعم حيك بتجار الروبابيكيا وشركات التدوير في مسارات مجمّعة؛ سعر واضح بالكيلو والجرام قبل ما تطلب، واستلام في ميعاده من باب بيتك.',
      primaryCta: 'ابدأ مع قسم المواطنين',
      secondaryCta: 'استكشف بقية الأقسام',
      slideCounterLabel: 'شريحة',
      trustPoints: [
        'البيع بالجرام والكيلو من غير حد أدنى',
        'كاش عند الباب أو محفظة بعمولة 0.5% فقط على التحويل للمحفظة',
        '30 نقطة على كل طلب بيع (100 نقطة = 5 ج.م)',
      ],
    },
    sections: {
      heading: 'ثلاثة أقسام.. منصة واحدة لحيّك',
      subheading:
        'اختر القسم المناسب لدورك في دورة إعادة التدوير. قسم المواطنين مكتمل وجاهز للاستكشاف الآن، وبقية الأقسام وتطبيقات الحسابات جاية في المراحل التالية.',
      citizens: {
        title: 'المواطنين',
        audience: 'البيوت والأسر',
        description:
          'بيع زيت القلي المستعمل، الكرتون، البلاستيك، المعادن، والإلكترونيات من باب بيتك، وتبادل الحاجات المستعملة مع جيرانك.',
        highlights: [
          'سعر واضح لكل خامة بالجرام والكيلو من غير حد أدنى',
          'كاش عند الاستلام أو رصيد محفظة + 30 نقطة على كل طلب',
          'متجر تبادل بين الجيران بدون دفع داخل التطبيق',
        ],
        cta: 'استكشف قسم المواطنين',
        statusLabel: 'متاح الآن بالكامل',
      },
      restaurants: {
        title: 'المطاعم والمحلات',
        audience: 'النشاط التجاري',
        description:
          'تخلص آمن ومنتظم من زيت القلي والكرتون بباقات شهرية مرنة، تتبع مباشر للمندوب، فواتير وتقارير مخلفات شهرية.',
        highlights: [
          'باقة برو 50 ج.م وبريميوم 100 ج.م أو الدفع بالطلب',
          'مواعيد استلام دورية توفر مساحة التخزين في المحل',
          'فواتير وإيصالات وإدارة فروع متعددة في باقة بريميوم',
        ],
        cta: 'سجّل كمطعم أو محل',
        statusLabel: 'تفاصيل القسم في المرحلة القادمة',
      },
      collectors: {
        title: 'تجار الروبابيكيا والشركات',
        audience: 'الجامعين وشركات التدوير',
        description:
          'خريطة وقائمة بالطلبات الجاهزة في حيّك مع مناطق مجمّعة بكمياتها، عشان تطلع مشوار مليان وتوفر بنزين ووقت.',
        highlights: [
          'عرض الطلبات على الخريطة أو كقائمة عادية',
          'أبرز المناطق بكميات مجمّعة للشركات والتجار الكبار',
          'حساب واحد مع خيار التسجيل كشركة لإضافة بيانات الشركة',
        ],
        cta: 'سجّل كجامع أو شركة',
        statusLabel: 'تفاصيل القسم في المرحلة القادمة',
      },
    },
    loginAsWhat: {
      heading: 'تسجّل كإيه في مُجاور؟',
      subheading: 'اختار نوع الحساب اللي يناسب استخدامك: بيتك، محلك، أو شغلك في التجميع.',
      items: [
        {
          roleKey: 'citizen',
          title: 'حساب مواطن',
          fitFor: 'لو عندك مخلفات بيتك اليومية (زيت، كرتون، بلاستيك، أجهزة قديمة) أو حاجات مستعملة عايز تبيعها لجيرانك.',
          whatYouGet: 'طلبات بيع من باب البيت، كاش أو محفظة، 30 نقطة على كل طلب، وتصفح متجر التبادل.',
          cta: 'سجّل كمواطن',
        },
        {
          roleKey: 'business',
          title: 'حساب مطعم أو محل',
          fitFor: 'لو عندك مطعم، كافيه، سوبر ماركت أو محل بيطلع كرتون وزيت قلي بشكل مستمر.',
          whatYouGet: 'دفع بالطلب أو باقة برو (50 ج.م) أو بريميوم (100 ج.م) مع جدول دوري وفواتير وتتبع.',
          cta: 'سجّل كمطعم / محل',
        },
        {
          roleKey: 'collector',
          title: 'حساب تاجر روبابيكيا / شركة',
          fitFor: 'لو بتجمع روبابيكيا في منطقتك أو بتمثل شركة إعادة تدوير بتدور على كميات مجمّعة وجاهزة.',
          whatYouGet: 'طلبات مجمّعة على الخريطة والقائمة، ومناطق بأحجام جاهزة، مع خيار تسجيل بيانات الشركة.',
          cta: 'سجّل كتاجر / شركة',
        },
      ],
      riderBannerTitle: 'معاك تروسيكل أو عربية وعايز تشتغل في التجميع؟',
      riderBannerDesc:
        'تقدر تقدم من الموقع العام وتستلم طلبات جاهزة بخط سير وخريطة في المرحلة القادمة باشتراك رمزي تقريبي حوالي 50 ج.م شهرياً.',
      riderBannerCta: 'قدّم ككابتن تجميع',
    },
    priceCalc: {
      heading: 'مؤشر الأسعار وحاسبة القيمة',
      subheading: 'اعرف هتقبض كام بالظبط قبل ما تطلب المندوب — بالجرام أو بالكيلو ومن غير أي حد أدنى.',
      demoNotice: 'أسعار تجريبية للعرض فقط (جنيه مصري / كيلو)',
      indexTitle: 'أسعار الخامات اليوم (بيانات تجريبية)',
      perKg: 'ج.م / كجم',
      calcTitle: 'احسب قيمة مخلفاتك فوراً',
      materialLabel: 'اختر نوع الخامة',
      weightLabel: 'الكمية المتوقعة',
      unitKg: 'كيلو (كجم)',
      unitG: 'جرام (جم)',
      weightPlaceholder: 'اكتب الوزن مثل 2.5',
      cashPayoutLabel: 'عند الاستلام كاش',
      cashPayoutNote: 'التجميع وطلب البيع مجاني، وتستلم المبلغ كامل كاش عند الباب.',
      walletPayoutLabel: 'صافي التحويل للمحفظة',
      walletFeeLabel: 'عمولة تحويل المحفظة (0.5%)',
      walletCommissionNotice: 'تُخصم عمولة 0.5% فقط عند اختيار التحويل للمحفظة وتظهر لك بوضوح قبل التأكيد.',
      pointsEarnedLabel: 'النقاط المكتسبة على الطلب',
      pointsEarnedNote: 'كل طلب بيع مكتمل بيكسبك 30 نقطة (100 نقطة = 5 ج.م).',
      sellCta: 'سجّل وابدأ أول طلب بيع',
      zeroMinNote: 'مفيش حد أدنى للوزن — حتى لو 300 جرام زيت أو كرتون.',
    },
    points: {
      heading: 'نظام النقاط والمحفظة',
      subheading: 'كل مرة بتبيع مخلفاتك في مُجاور مش بس بتقبض تمنها، كمان بتجمع نقاط تتحول لكاش أو خصومات.',
      perRequestTitle: 'مع كل طلب بيع',
      perRequestValue: '30 نقطة',
      perRequestDesc: 'بتنضاف لحسابك تلقائياً بعد إتمام كل طلب بيع من باب بيتك.',
      rateTitle: 'سعر تحويل النقاط',
      rateValue: '100 نقطة = 5 ج.م',
      rateDesc: 'حساب واضح وبسيط من غير شروط مخفية ولا حسابات معقدة.',
      redeemTitle: 'اختار تستبدلها إزاي',
      redeemDesc:
        'حوّل نقاطك لرصيد في المحفظة (تُطبّق عمولة 0.5% عند سحب/تحويل رصيد المحفظة وتظهر قبل التأكيد) أو استخدمها في العروض والخصومات.',
      converterTitle: 'جرّب حاسبة النقاط',
      converterInputLabel: 'عدد النقاط اللي عايز تحسبها',
      grossValueLabel: 'القيمة الإجمالية',
      walletAfterFeeLabel: 'صافي التحويل للمحفظة بعد عمولة 0.5%',
      feeLine: 'عمولة المحفظة (0.5%)',
      offersAltNote: 'أو استبدلهم مباشرة في عروض وخصومات المتجر بقيمتهم الكاملة.',
    },
    tiers: {
      heading: 'باقات المطاعم والمحلات',
      subheading: 'اختر اللي يناسب حجم شغلك: من الدفع بالطلب لحد الجدولة الدورية وإدارة الفروع.',
      note: 'الأسعار والباقات المعتمدة للمطاعم والمحلات — واجهة إدارة المطاعم بتيجي في المرحلة القادمة.',
      popularLabel: 'الأكثر مناسبة للمطاعم',
    },
    storeTeaser: {
      heading: 'معاينة من متجر التبادل',
      subheading:
        'سوق بين الجيران زي دوبيزل: بتعرض حاجتك المستعملة، والشاري يتواصل معاك وتتقابلوا وجهاً لوجه. لا يوجد دفع داخل التطبيق ولا شحن.',
      demoNotice: 'إعلانات وصور تجريبية للعرض فقط (قراءة فقط — بدون سلة أو محادثة أو دفع في المعاينة العامة)',
      p2pNotice: 'البيع والتسليم وجهاً لوجه بين البائع والمشتري في مكان عام بالاتفاق.',
      viewAllCta: 'تصفح كل إعلانات المعاينة',
      searchPlaceholder: 'ابحث عن جهاز، مكتب، عجلة، أو منطقة...',
      allCategories: 'الكل',
      categories: {
        appliances: 'أجهزة منزلية',
        furniture: 'أثاث منزلي',
        mobility: 'أدوات ومعدات',
        electronics: 'إلكترونيات',
      },
      emptyState: 'مفيش إعلانات مطابقة لبحثك حالياً. جرّب كلمة تانية أو اختار كل التصنيفات.',
      viewDetails: 'تفاصيل الإعلان',
      modalMeetingLabel: 'مكان المقابلة المقترح',
      modalSellerLabel: 'البائع',
      modalPhoneLabel: 'رقم التواصل (اختياري — رقم تجريبي)',
      modalPhoneHidden: 'البائع اختار التواصل عبر المحادثة داخل حساب المواطنين بعد تسجيل الدخول.',
      modalNoPaymentNote: 'متجر التبادل بين الأفراد مباشرة: لا يوجد دفع إلكتروني داخل التطبيق، المعاينة والتسليم وجهاً لوجه.',
      modalLoginCta: 'سجّل الدخول للتواصل مع البائع',
    },
    citizensPage: {
      breadcrumb: 'القسم الأول · المواطنين',
      headline: 'مخلفات بيتك لها قيمة واضحة.. من أول جرام لحد باب البيت',
      subheading:
        'بدل ما ترمي زيت القلي والكرتون والبلاستيك أو تبيعهم بأي كلام، في مُجاور بتشوف السعر قبل الطلب، بتوزن قدامك عند الباب، وتختار تقبض كاش أو على محفظتك وتجمع نقاط ومكافآت.',
      primaryCta: 'أنشئ حساب مواطن الآن',
      secondaryCta: 'شوف خطوات البيع',
      whyHeading: 'ليه جيرانك بيختاروا مُجاور؟',
      whyItems: [
        {
          title: 'سعر واضح قبل ما تطلب',
          body: 'بتعرف سعر الكيلو والجرام والمبلغ المتوقع قبل تأكيد الطلب، والوزن الفعلي بيتأكد قدامك عند الباب من غير خلاف.',
        },
        {
          title: 'من غير حد أدنى للكمية',
          body: 'تقدر تبيع بالجرام أو بالكيلو لأن الطلبات بتتجمع في نفس المربع السكني مع جيرانك في الحي.',
        },
        {
          title: 'اختار طريقة القبض اللي تريحك',
          body: 'اقبض كاش وقت الاستلام من غير أي رسوم، أو حوّل لمحفظتك (فودافون كاش / إنستاباي) مع إظهار عمولة 0.5% قبل التأكيد.',
        },
        {
          title: 'خصوصية وتحكم كامل في بياناتك',
          body: 'بياناتك وعناوينك ملكك لوحدك، ومفيش بيع لبيانات المستخدمين، ومعاك خيار حذف الحساب والبيانات نهائياً بضغطة واحدة.',
        },
      ],
      workflowHeading: 'طلب البيع بيمشي إزاي في 4 خطوات؟',
      workflowSubheading: 'دورة واضحة من لحظة إنشاء الطلب لحد ما تستلم فلوسك ونقاطك.',
      steps: [
        {
          num: '01',
          state: 'مطلوب',
          title: 'أنشئ طلب البيع',
          desc: 'اختار الخامات (زيت، كرتون، بلاستيك، إلكترونيات أو أخرى) واكتب الوزن التقريبي بالجرام أو الكيلو وحدد العنوان والميعاد.',
        },
        {
          num: '02',
          state: 'مؤكد',
          title: 'المندوب يقبل في مسار حيّك',
          desc: 'أقرب جامع في منطقتك بيأكد الطلب ضمن مسار مجمّع في الحي بميعاد محدد وواضح.',
        },
        {
          num: '03',
          state: 'تم التجميع',
          title: 'تأكيد الوزن عند باب البيت',
          desc: 'المندوب يوزن الخامات قدامك بالميزان ويتحسب المبلغ النهائي بنفس السعر المعلن في المؤشر.',
        },
        {
          num: '04',
          state: 'مكتمل',
          title: 'القبض + 30 نقطة + إيصال بيئي',
          desc: 'تستلم فلوسك كاش أو في محفظتك (بعمولة 0.5% على سحب المحفظة فقط)، وتنضاف 30 نقطة لرصيدك.',
        },
      ],
      payoutsHeading: 'طرق الاستلام والشفافية في العمولة',
      payoutsSubheading: 'كل الأرقام واضحة قدامك قبل ما تدوس تأكيد.',
      payoutMethods: [
        {
          title: 'كاش عند باب البيت',
          detail: 'تستلم المبلغ كامل يداً بيد من المندوب وقت الاستلام من غير أي عمولة.',
        },
        {
          title: 'المحفظة (فودافون كاش / إنستاباي)',
          detail: 'رصيدك يتجمع في محفظة مُجاور، وعند التحويل أو السحب بتتطبق عمولة 0.5% فقط وبتظهرلك قبل التأكيد.',
        },
        {
          title: 'نقاط وعروض',
          detail: 'كل طلب بيع بيكسبك 30 نقطة، وكل 100 نقطة = 5 ج.م تقدر تحولهم للمحفظة أو تستخدمهم في العروض والخصومات.',
        },
      ],
      walletDisclosureBox:
        'توضيح مهم للشفافية: التجميع نفسه مجاني للمواطنين وطلبات البيع بدون رسوم. العمولة الوحيدة هي 0.5% على صرف وتحويل رصيد المحفظة فقط، وبتظهر لك قيمتها بالجنيه قبل التأكيد.',
      bottomCtaHeading: 'جاهز تحوّل أول شحنة من بيتك؟',
      bottomCtaDesc: 'سجّل حساب مواطن في دقيقة واحدة (تجربة واجهة الموقع العام الآن، وتطبيق المواطنين بيدخل في المرحلة التالية).',
      bottomCtaButton: 'إنشاء حساب مواطن',
    },
    aboutPage: {
      heading: 'عن مُجاور',
      subheading: 'منصة مصرية للاقتصاد الدائري بتربط الجيران والمطاعم وجامعي الروبابيكيا في كل حي.',
      storyHeading: 'المشكلة اللي شوفناها في الشارع المصري',
      storyParagraphs: [
        'من خلال مقابلات ميدانية مع أسر وأصحاب مطاعم وتجار روبابيكيا في القاهرة، لقينا إن الكرتون والبلاستيك وزيت القلي المستعمل يا إما بيترموا أو بيتباعوا بتراب الفلوس لأن مفيش سعر واضح قبل ما الجامع ييجي، والوزن دايماً محل جدال.',
        'وفي نفس الوقت، جامع الروبابيكيا بيضيع وقت وبنزين في مشاوير متفرقة ونص فاضية. مُجاور اتبنى عشان يحل المشكلتين مع بعض: أسعار شفافة بالجرام والكيلو للبيوت والمطاعم، ومسارات مجمّعة داخل المربع السكني للجامعين والشركات.',
      ],
      pillarsHeading: 'ركائز المنصة الخمسة',
      pillars: [
        {
          title: 'مؤشر أسعار شفاف',
          desc: 'أسعار معلنة لكل خامة بالجنيه للكيلو والجرام قبل تأكيد أي طلب.',
        },
        {
          title: 'بيع بالجرام ومن غير حد أدنى',
          desc: 'مش محتاج تحوّش كميات ضخمة في البيت عشان تطلب الاستلام.',
        },
        {
          title: 'تجميع جغرافي داخل الحي',
          desc: 'تجميع الطلبات القريبة من بعضها في نفس الشارع أو المنطقة لتوفير الوقت والبنزين.',
        },
        {
          title: 'متجر تبادل ونقاط ومكافآت',
          desc: '30 نقطة على كل طلب بيع (100 نقطة = 5 ج.م) وسوق تبادل بين الجيران وجهاً لوجه.',
        },
        {
          title: 'خصوصية وتحكم كامل',
          desc: 'إدارة كاملة للعناوين والملف الشخصي وحذف نهائي للحساب والبيانات بضغطة واحدة.',
        },
      ],
      privacyHeading: 'التزامنا بالوضوح والأمانة',
      privacyBody:
        'البيانات والأسعار والإعلانات المعروضة حالياً على الموقع العام هي بيانات تجريبية (Demo) لتوضيح تجربة المنصة. التجميع مجاني للمواطنين، وعمولة المنصة 0.5% على صرف المحفظة فقط وتُعرض قبل التأكيد.',
    },
    servicesPage: {
      heading: 'خدمات مُجاور',
      subheading: 'اللي تقدر تعمله في مُجاور دلوقتي: بيع بالكيلو والجرام (الزيت 45 ج.م تجريبي)، 30 نقطة على كل طلب، باقات المطاعم (50 و100 ج.م)، ومتجر التبادل.',
      cards: [
        {
          title: 'استلام المخلفات المنزلية (المواطنين)',
          desc: 'بيع زيت القلي المستعمل، الكرتون، البلاستيك، المعادن، والإلكترونيات من باب بيتك بالجرام والكيلو مع كاش فوري أو محفظة و30 نقطة لكل طلب.',
          linkLabel: 'افتح قسم المواطنين',
          href: '/citizens',
        },
        {
          title: 'متجر التبادل بين الجيران',
          desc: 'اعرض أجهزتك وأثاثك وأدواتك المستعملة لناس في منطقتك وتقابلوا وجهاً لوجه من غير وسيط أو دفع داخل التطبيق.',
          linkLabel: 'تصفح معاينة المتجر',
          href: '/store-preview',
        },
        {
          title: 'باقات المطاعم والمحلات',
          desc: 'تخلص منتظم وآمن من زيت القلي والكرتون باشتراك برو (50 ج.م/شهر)، أو بريميوم (100 ج.م/شهر) مع الفروع والتقارير الشهرية، أو الدفع بالطلب.',
          linkLabel: 'سجّل مطعمك أو محلك',
          href: '/register?role=business',
        },
        {
          title: 'تجميع مجمّع لتجار الروبابيكيا والشركات',
          desc: 'خريطة وقائمة طلبات جاهزة في نفس الحي مع مناطق بأحجام مجمّعة وخيار تسجيل حساب شركة.',
          linkLabel: 'سجّل كجامع أو شركة',
          href: '/register?role=collector',
        },
        {
          title: 'برنامج كباتن التروسيكل والسيارات',
          desc: 'اشتغل بتروسيكلك أو عربيتك واستلم طلبات جاهزة بخط سير واضح باشتراك رمزي تقريبي حوالي 50 ج.م.',
          linkLabel: 'قدّم الآن',
          href: '/apply-rider',
        },
      ],
    },
    auth: {
      demoUiBanner: 'واجهة عرض فقط (Demo UI) — لا يتم إنشاء حسابات حقيقية أو حفظ كلمات مرور في هذه المرحلة.',
      loginHeading: 'تسجيل الدخول',
      loginSubheading: 'ادخل لحسابك برقم الموبايل، البريد الإلكتروني، أو حساب جوجل.',
      tabPhone: 'رقم الموبايل',
      tabEmail: 'البريد الإلكتروني',
      phoneLabel: 'رقم الموبايل المصري',
      phonePlaceholder: '01012345678',
      emailLabel: 'البريد الإلكتروني',
      emailPlaceholder: 'name@example.com',
      passwordLabel: 'كلمة المرور',
      passwordPlaceholder: 'اكتب كلمة المرور (6 حروف على الأقل)',
      useOtpToggle: 'الدخول بكود تأكيد (OTP) بدل كلمة المرور',
      usePasswordToggle: 'الدخول بكلمة المرور',
      otpCodeLabel: 'كود التأكيد (6 أرقام تجريبية)',
      otpPlaceholder: '123456',
      sendOtpDemo: 'إرسال كود تجريبي',
      otpSentNote: 'تم إرسال كود تجريبي (استخدم أي 6 أرقام مثل 123456).',
      loginSubmit: 'تسجيل الدخول',
      orContinueWith: 'أو كمّل باستخدام',
      googleCta: 'المتابعة بحساب Google',
      noAccountPrompt: 'لسه معندكش حساب على مُجاور؟',
      goToRegister: 'إنشاء حساب جديد',
      hasAccountPrompt: 'عندك حساب بالفعل؟',
      goToLogin: 'تسجيل الدخول',
      registerHeading: 'إنشاء حساب جديد',
      registerSubheading: 'اختار طريقة التسجيل ونوع حسابك في مُجاور.',
      stepMethodLabel: '1. طريقة التسجيل',
      stepRoleLabel: '2. اختار نوع الحساب',
      fullNameLabel: 'الاسم الكامل',
      fullNamePlaceholder: 'مثال: أحمد محمد حسن',
      districtLabel: 'الحي / المنطقة',
      districtPlaceholder: 'مثال: المعادي، مدينة نصر، الدقي',
      roleCitizenTitle: 'مواطن',
      roleCitizenDesc: 'بيع مخلفات البيت وتصفح متجر التبادل وكسب النقاط.',
      roleBusinessTitle: 'مطعم / محل',
      roleBusinessDesc: 'تخلص دوري من الزيت والكرتون وباقات بريميوم وبرو.',
      roleCollectorTitle: 'تاجر روبابيكيا / شركة',
      roleCollectorDesc: 'استلام الطلبات المجمّعة في الأحياء (مع خيار تسجيل شركة).',
      companyCheckboxLabel: 'التسجيل كشركة إعادة تدوير / تجميع',
      companyCheckboxHint: 'أضف بيانات شركتك لفتح مزايا الشركات والكميات المجمّعة.',
      companyNameLabel: 'اسم الشركة',
      companyNamePlaceholder: 'مثال: شركة النيل للتدوير',
      commercialRegLabel: 'رقم السجل التجاري / البطاقة الضريبية',
      commercialRegPlaceholder: 'مثال: CR-49201',
      fleetSizeLabel: 'عدد المركبات أو نطاق التغطية (اختياري)',
      fleetSizePlaceholder: 'مثال: 3 سيارات نقل — القاهرة الكبرى',
      registerSubmit: 'إنشاء الحساب (معاينة تجريبية)',
      loginSuccessTitle: 'تم التحقق من بيانات الدخول (وضع تجريبي)',
      loginSuccessDesc:
        'دي معاينة واجهة تسجيل الدخول في الموقع العام. تطبيقات الويب خلف تسجيل الدخول (المواطنين، المطاعم، الجامعين) هتُبنى في المراحل القادمة.',
      registerSuccessTitle: 'تم تسجيل بيانات الحساب التجريبي بنجاح',
      registerSuccessDesc:
        'تم التحقق من كل الحقول في الواجهة الأمامية. لم يتم إنشاء حساب حقيقي بعد لأن الخادم وتطبيقات ما بعد الدخول خارج نطاق هذه المرحلة.',
      resetDemo: 'تجربة بيانات أخرى',
      errors: {
        fullName: 'اكتب اسمك الكامل (حرفين على الأقل).',
        phone: 'اكتب رقم موبايل مصري صحيح (يبدأ بـ 010 أو 011 أو 012 أو 015).',
        email: 'اكتب بريد إلكتروني صحيح.',
        password: 'كلمة المرور لازم تكون 6 حروف أو أرقام على الأقل.',
        otp: 'اكتب كود التأكيد المكوّن من 6 أرقام.',
        district: 'اكتب اسم الحي أو المنطقة.',
        companyName: 'اكتب اسم الشركة لإتمام التسجيل كشركة.',
        commercialReg: 'اكتب رقم السجل التجاري أو البطاقة الضريبية (4 حروف على الأقل).',
      },
    },
    riderPage: {
      heading: 'قدّم ككابتن تجميع بتروسيكل أو عربية',
      subheading:
        'لو معاك تروسيكل أو عربية أو ربع نقل، انضم لشبكة مُجاور واستلم طلبات مجمّعة في منطقتك بخط سير وخريطة جاهزة.',
      subscriptionNoticeTitle: 'اشتراك رمزي تقريبي حوالي 50 ج.م شهرياً',
      subscriptionNoticeBody:
        'واجهة الكباتن (بخط السير والخريطة الجغرافية) هتُطلق في مرحلة لاحقة. تقديمك دلوقتي بيسجل بياناتك في القائمة المبدئية (نموذج تجريبي حالياً).',
      perksHeading: 'ليه تنضم كمندوب تجميع في مُجاور؟',
      perks: [
        'طلبات جاهزة ومجمّعة في نفس المنطقة عشان توفر بنزين ووقت.',
        'خط سير وخريطة واضحة لكل شحنة (في واجهة الكباتن القادمة).',
        'تعامل مباشر وسلس مع الأسر والمطاعم القريبة منك.',
      ],
      formHeading: 'استمارة التقديم',
      fullNameLabel: 'الاسم الكامل',
      fullNamePlaceholder: 'مثال: رجب محمود علي',
      phoneLabel: 'رقم الموبايل',
      phonePlaceholder: '01212345678',
      governorateLabel: 'المحافظة',
      governoratePlaceholder: 'مثال: القاهرة، الجيزة، الإسكندرية',
      areaLabel: 'المنطقة المفضلة للشغل',
      areaPlaceholder: 'مثال: المعادي ودار السلام',
      vehicleLabel: 'نوع المركبة',
      vehicleOptions: {
        tricycle: 'تروسيكل',
        car: 'سيارة ملاكي / فان',
        pickup: 'سيارة ربع نقل',
      },
      notesLabel: 'ملاحظات إضافية (اختياري)',
      notesPlaceholder: 'أوقات الشغل المتاحة أو أي تفاصيل عن المركبة',
      acceptSubLabel: 'أعلم أن العمل على واجهة الكباتن يتضمن اشتراكاً رمزياً تقريبياً حوالي 50 ج.م شهرياً عند التشغيل الفعلي.',
      submitCta: 'إرسال طلب التقديم',
      successTitle: 'تم استلام طلبك التجريبي بنجاح',
      successBody:
        'شكراً لتقديمك في مُجاور. هذه استمارة عرض تجريبية حالياً، ومع إطلاق واجهة الكباتن سيتم ربط الطلبات مباشرة.',
      errors: {
        fullName: 'اكتب اسمك الكامل.',
        phone: 'اكتب رقم موبايل مصري صحيح.',
        governorate: 'اكتب اسم المحافظة.',
        area: 'اكتب المنطقة اللي بتشتغل فيها.',
        vehicleType: 'اختر نوع المركبة.',
        acceptedSubscriptionNote: 'يرجى تأكيد الاطلاع على ملاحظة الاشتراك التقريبي.',
      },
    },
    legal: {
      termsHeading: 'الشروط والأحكام',
      termsUpdated: 'نسخة تمهيدية للعرض العام — 2026',
      termsSections: [
        {
          title: '1. طبيعة المنصة',
          body: 'مُجاور منصة وساطة وتنظيم لعمليات بيع المخلفات القابلة لإعادة التدوير والتخلص الآمن للمطاعم، بالإضافة إلى متجر تبادل بين الأفراد.',
        },
        {
          title: '2. الأسعار والعمولة',
          body: 'تُعرض أسعار الخامات قبل تأكيد الطلب، والتجميع وطلبات البيع مجانية للمواطنين. تُطبّق عمولة 0.5% فقط على عمليات الصرف والتحويل من المحفظة وتُعرض قيمتها بوضوح قبل التأكيد. الكاش عند الاستلام بدون أي عمولة.',
        },
        {
          title: '3. متجر التبادل بين الأفراد',
          body: 'متجر التبادل مخصص للتواصل المباشر بين البائع والمشتري والمقابلة وجهاً لوجه. لا يوفر مُجاور دفعاً إلكترونياً داخل المتجر ولا يتحمل مسؤولية المعاينة أو التسليم بين الطرفين.',
        },
        {
          title: '4. اشتراكات المطاعم والكباتن',
          body: 'تتوفر باقات المطاعم (برو 50 ج.م/شهر، بريميوم 100 ج.م/شهر) أو الدفع بالطلب. كما يتضمن برنامج الكباتن اشتراكاً رمزياً تقريبياً حوالي 50 ج.م شهرياً عند إطلاق واجهة الكباتن.',
        },
      ],
      privacyHeading: 'سياسة الخصوصية',
      privacyUpdated: 'نسخة تمهيدية للعرض العام — 2026',
      privacySections: [
        {
          title: '1. البيانات التي نجمعها',
          body: 'عند التشغيل الفعلي، نجمع فقط البيانات اللازمة لتنفيذ الاستلام: الاسم، رقم الموبايل أو البريد، والعناوين التي تحفظها بنفسك.',
        },
        {
          title: '2. عدم بيع البيانات',
          body: 'لا نبيع بيانات المستخدمين أو أرقامهم لأي جهات تسويقية خارجية. إظهار رقم الهاتف في متجر التبادل اختياري بالكامل.',
        },
        {
          title: '3. حذف الحساب نهائياً',
          body: 'يحق لكل مستخدم حذف حسابه وجميع بياناته المحفوظة نهائياً بضغطة واحدة من إعدادات الحساب عند إطلاق التطبيق.',
        },
      ],
      contactHeading: 'تواصل معنا',
      contactSubheading: 'عندك سؤال عن مُجاور أو اقتراح لحيّك؟ ابعتلنا رسالة.',
      contactName: 'الاسم',
      contactPhoneOrEmail: 'رقم الموبايل أو البريد الإلكتروني',
      contactMessage: 'رسالتك',
      contactSubmit: 'إرسال الرسالة (تجريبي)',
      contactSuccess: 'وصلت رسالتك التجريبية! شكراً لتواصلك مع فريق مُجاور.',
      contactError: 'تأكد من ملء الاسم ووسيلة التواصل والرسالة قبل الإرسال.',
    },
    footer: {
      summary: 'سوق التدوير في منطقتك — بيع زيت القلي والكرتون والبلاستيك والأجهزة من باب بيتك بأسعار واضحة.',
      navTitle: 'الموقع العام',
      sectionsTitle: 'الأقسام والانضمام',
      legalTitle: 'الدعم والقانوني',
      applyRider: 'التقديم ككابتن تروسيكل / سيارة',
      contact: 'تواصل معنا',
      terms: 'الشروط والأحكام',
      privacy: 'سياسة الخصوصية',
      socialHeading: 'تابعنا',
      demoFootnote: 'جميع الأسعار والإعلانات المعروضة حالياً بيانات تجريبية (Demo) للتوضيح فقط.',
      copyright: '© 2026 مُجاور (MUGAWER). جميع الحقوق محفوظة.',
      creditNote: 'تصميم وتطوير واجهة الموقع العام — المرحلة الأولى (A + قسم المواطنين)',
    },
  },
  en: {
    common: {
      brandAr: 'مُجاور',
      brandEn: 'MUGAWER',
      tagline: 'Neighborhood recycling marketplace',
      egp: 'EGP',
      kg: 'kg',
      gram: 'g',
      points: 'pts',
      demoBanner: 'Demo prices and sample listings for preview only — no live accounts or payments yet',
      demoShort: 'Demo data',
      learnMore: 'Learn more',
      backHome: 'Back to home',
      commissionShort: '0.5% commission on wallet payouts only — pickup and sell requests are free, and cash on pickup has no fee',
      close: 'Close',
      next: 'Next',
      prev: 'Previous',
      pause: 'Pause',
      play: 'Play slideshow',
    },
    nav: {
      home: 'Home',
      citizens: 'Citizens',
      services: 'Services',
      storePreview: 'Exchange store',
      about: 'About',
      login: 'Log in',
      register: 'Sign up',
      langSwitchLabel: 'عربي',
      langSwitchAria: 'Switch language to Arabic',
      themeLight: 'Light',
      themeDark: 'Dark',
      themeToggleAria: 'Toggle dark and light theme',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
    },
    hero: {
      headline: 'From used cooking oil to old electronics — turn household recyclables into cash or rewards at your doorstep',
      subheadline:
        'Mugawer connects Egyptian homes and shops with neighborhood collectors on clustered routes. Clear live prices by gram and kilo upfront, with fixed doorstep pickups.',
      primaryCta: 'Explore citizens section',
      secondaryCta: 'Explore other sections',
      slideCounterLabel: 'Slide',
      trustPoints: [
        'Sell by gram or kilo with zero minimum quantity',
        'Cash on pickup or wallet payout (0.5% fee on wallet payouts only)',
        '30 points earned per sell request (100 points = 5 EGP)',
      ],
    },
    sections: {
      heading: 'Three audiences, one neighborhood platform',
      subheading:
        'Pick the section that matches your role in the circular loop. The Citizens section is complete and ready to explore now; the remaining sections and signed-in web apps follow in upcoming stages.',
      citizens: {
        title: 'Citizens',
        audience: 'Households',
        description:
          'Sell used cooking oil, cardboard, plastics, metals, paper, and e-waste from your door, and trade pre-loved items with neighbors.',
        highlights: [
          'Live price index by gram and kilo with no minimum',
          'Cash at your door or wallet payout + 30 points per request',
          'Peer-to-peer neighborhood exchange with in-person handoff',
        ],
        cta: 'Explore citizens section',
        statusLabel: 'Complete now',
      },
      restaurants: {
        title: 'Restaurants & shops',
        audience: 'Commercial businesses',
        description:
          'Safe, scheduled disposal for frying oil and cartons with flexible monthly tiers, live collector tracking, invoices, and monthly waste reports.',
        highlights: [
          'Pro (50 EGP/mo), Premium (100 EGP/mo), or pay per request',
          'Recurring pickup windows that free up kitchen storage',
          'Invoices, receipts, and multi-branch management on Premium',
        ],
        cta: 'Register as a business',
        statusLabel: 'Full section in next phase',
      },
      collectors: {
        title: 'Collectors & companies',
        audience: 'Rubabikia dealers & recyclers',
        description:
          'Map and list views of ready pickups plus highlighted neighborhood zones with aggregated quantities so routes stay full and save fuel.',
        highlights: [
          'Switch between map pins and normal post-feed list view',
          'Highlighted zones with aggregated district volumes',
          'One account with a company toggle for business details',
        ],
        cta: 'Register as collector / company',
        statusLabel: 'Full section in next phase',
      },
    },
    loginAsWhat: {
      heading: 'Which account fits you?',
      subheading: 'Pick the account type that matches how you use Mugawer: home, shop, or collection.',
      items: [
        {
          roleKey: 'citizen',
          title: 'Citizen account',
          fitFor: 'You have household recyclables (cooking oil, cardboard, plastic, old gadgets) or used items to pass on to neighbors.',
          whatYouGet: 'Doorstep sell requests, cash or wallet payouts, 30 points per request, and peer-to-peer exchange store access.',
          cta: 'Sign up as citizen',
        },
        {
          roleKey: 'business',
          title: 'Restaurant / shop account',
          fitFor: 'You run a restaurant, cafe, grocery, or retail shop producing regular cardboard and frying oil.',
          whatYouGet: 'Pay-per-request or Pro (50 EGP) / Premium (100 EGP) subscriptions with schedules, tracking, and invoices.',
          cta: 'Sign up as business',
        },
        {
          roleKey: 'collector',
          title: 'Collector / company account',
          fitFor: 'You collect recyclables locally or operate a recycling company sourcing grouped district shipments.',
          whatYouGet: 'Clustered map & list requests, highlighted bulk zones, plus optional company registration fields.',
          cta: 'Sign up as collector',
        },
      ],
      riderBannerTitle: 'Have a tricycle or car and want to collect with Mugawer?',
      riderBannerDesc:
        'Apply from the public website to receive ready pickups, prepared routes, and map guidance in the upcoming rider interface for an indicative subscription of ~50 EGP/month.',
      riderBannerCta: 'Apply as a rider',
    },
    priceCalc: {
      heading: 'Live price index & calculator',
      subheading: 'See what your recyclables are worth before requesting pickup — by gram or kilo, with zero minimum.',
      demoNotice: 'Demo prices for preview only (EGP per kg)',
      indexTitle: 'Material price index (demo data)',
      perKg: 'EGP / kg',
      calcTitle: 'Estimate your payout now',
      materialLabel: 'Select material',
      weightLabel: 'Estimated weight',
      unitKg: 'Kilograms (kg)',
      unitG: 'Grams (g)',
      weightPlaceholder: 'e.g. 2.5',
      cashPayoutLabel: 'Cash on pickup',
      cashPayoutNote: 'Collection and sell requests are free — receive the full amount in cash at your door.',
      walletPayoutLabel: 'Net wallet payout',
      walletFeeLabel: 'Wallet payout commission (0.5%)',
      walletCommissionNotice: 'A 0.5% commission applies to wallet payouts only and is always shown before you confirm.',
      pointsEarnedLabel: 'Points earned on this request',
      pointsEarnedNote: 'Every completed sell request earns 30 points (100 points = 5 EGP).',
      sellCta: 'Create citizen account',
      zeroMinNote: 'Zero minimum weight — even 300 g of cooking oil or cardboard counts.',
    },
    points: {
      heading: 'Points & wallet rewards',
      subheading: 'Every doorstep sell request earns loyalty points alongside your cash or wallet payout.',
      perRequestTitle: 'Per sell request',
      perRequestValue: '30 points',
      perRequestDesc: 'Credited automatically after each completed household sell request.',
      rateTitle: 'Conversion rate',
      rateValue: '100 points = 5 EGP',
      rateDesc: 'Simple, transparent rate with no hidden tiers or confusing math.',
      redeemTitle: 'Redeem your way',
      redeemDesc:
        'Move points to your wallet as cash (0.5% commission applies on wallet payouts and is shown before confirming) or spend them on offers and discounts.',
      converterTitle: 'Try the points converter',
      converterInputLabel: 'Points balance to convert',
      grossValueLabel: 'Gross value',
      walletAfterFeeLabel: 'Net wallet payout after 0.5% fee',
      feeLine: 'Wallet payout fee (0.5%)',
      offersAltNote: 'Or redeem full point value directly on offers and partner discounts.',
    },
    tiers: {
      heading: 'Restaurant & shop subscriptions',
      subheading: 'Pick what matches your disposal volume — from pay-per-request to scheduled routes and multi-branch reports.',
      note: 'Confirmed subscription tiers for restaurants & shops — the signed-in business web app comes in a later build.',
      popularLabel: 'Best for busy restaurants',
    },
    storeTeaser: {
      heading: 'Exchange store preview',
      subheading:
        'Peer-to-peer neighborhood marketplace (Dubizzle style): list used items, connect directly, and meet in person. No in-app payment or delivery.',
      demoNotice: 'Demo listings & sample photos (read-only public teaser — no cart, chat, or payment here)',
      p2pNotice: 'Buyer and seller agree on a public meeting spot and complete handoff in person.',
      viewAllCta: 'Browse full preview',
      searchPlaceholder: 'Search appliances, desk, bike, or area...',
      allCategories: 'All',
      categories: {
        appliances: 'Home appliances',
        furniture: 'Furniture',
        mobility: 'Tools & gear',
        electronics: 'Electronics',
      },
      emptyState: 'No demo listings match your search. Try another term or reset the category filter.',
      viewDetails: 'View details',
      modalMeetingLabel: 'Suggested meeting spot',
      modalSellerLabel: 'Seller',
      modalPhoneLabel: 'Contact phone (optional — demo number)',
      modalPhoneHidden: 'Seller chose to connect via in-app chat inside the Citizens app after sign-in.',
      modalNoPaymentNote: 'Peer-to-peer exchange: there is no in-app checkout or payment. Inspect and trade in person.',
      modalLoginCta: 'Log in to contact seller',
    },
    citizensPage: {
      breadcrumb: 'Section 1 · Citizens',
      headline: 'Your household recyclables have clear value — from the very first gram at your door',
      subheading:
        'Instead of tossing cooking oil, cardboard, and plastic or guessing prices at the curb, Mugawer shows live rates upfront, confirms weight at your door, and pays cash or wallet plus reward points.',
      primaryCta: 'Create citizen account',
      secondaryCta: 'See pickup steps',
      whyHeading: 'Why Egyptian households choose Mugawer',
      whyItems: [
        {
          title: 'Transparent price before pickup',
          body: 'Check the exact rate per kg and gram upfront, then confirm actual weight on the scale at your door with zero guesswork.',
        },
        {
          title: 'Gram-level selling, zero minimum',
          body: 'Sell small or large quantities anytime — neighborhood clustering groups nearby homes so collectors arrive reliably.',
        },
        {
          title: 'Cash or wallet on your terms',
          body: 'Take full cash at your doorstep with no fee, or withdraw via Vodafone Cash / InstaPay with the 0.5% wallet commission shown before confirming.',
        },
        {
          title: 'Privacy and full data control',
          body: 'We never sell user data, phone display in the exchange store is optional, and one-click permanent account deletion is built into our plan.',
        },
      ],
      workflowHeading: 'How a citizen sell request works in 4 steps',
      workflowSubheading: 'A clear status flow from creating your request to receiving cash and points.',
      steps: [
        {
          num: '01',
          state: 'Requested',
          title: 'Create your sell request',
          desc: 'Pick materials (oil, cardboard, plastic, e-waste, or custom items), enter weight in grams or kg, and choose your address and window.',
        },
        {
          num: '02',
          state: 'Confirmed',
          title: 'Collector accepts in your neighborhood',
          desc: 'A nearby collector claims your request as part of a clustered local route with a fixed arrival window.',
        },
        {
          num: '03',
          state: 'Collected',
          title: 'Weight confirmed at your door',
          desc: 'Actual weight is verified on site and final payout is calculated directly from the transparent price index.',
        },
        {
          num: '04',
          state: 'Completed',
          title: 'Paid + 30 points + impact receipt',
          desc: 'Receive cash on pickup or wallet payout (0.5% commission on wallet payouts only) plus 30 points credited to your balance.',
        },
      ],
      payoutsHeading: 'Payout methods & transparent fees',
      payoutsSubheading: 'Every pound and fee is clear before you tap confirm.',
      payoutMethods: [
        {
          title: 'Cash on pickup',
          detail: 'Receive 100% of the confirmed amount in cash at your door with no payout fee.',
        },
        {
          title: 'Wallet (Vodafone Cash / InstaPay)',
          detail: 'Keep earnings in your Mugawer wallet; a 0.5% commission applies only on wallet payouts and is shown before confirming.',
        },
        {
          title: 'Points & offers',
          detail: 'Earn 30 points per sell request (100 points = 5 EGP) to convert to wallet cash or redeem on offers and discounts.',
        },
      ],
      walletDisclosureBox:
        'Fee transparency note: Collection is free for citizens and sell requests are never charged. The platform charges a 0.5% commission on wallet payouts only, shown clearly before you confirm.',
      bottomCtaHeading: 'Ready to turn your first home batch into value?',
      bottomCtaDesc: 'Create a citizen account in a minute (public website UI preview now; signed-in citizen web app comes in the next build).',
      bottomCtaButton: 'Create citizen account',
    },
    aboutPage: {
      heading: 'About Mugawer',
      subheading: 'An Egyptian circular-economy platform connecting households, restaurants, and local collectors in every neighborhood.',
      storyHeading: 'Built from real street interviews in Egypt',
      storyParagraphs: [
        'Through field interviews with households, restaurant owners, and local rubabikia collectors in Cairo, one pattern stood out: valuable cardboard, plastics, and used cooking oil are either dumped or undersold because prices are opaque and weights are disputed.',
        'At the same time, informal collectors burn fuel and time on scattered, half-empty routes. Mugawer connects both sides with upfront gram-level pricing for residents and businesses, and neighborhood route clustering for collectors and recycling companies.',
      ],
      pillarsHeading: 'Our five product pillars',
      pillars: [
        {
          title: 'Transparent live price index',
          desc: 'Upfront EGP rates per kg and gram visible before every pickup request.',
        },
        {
          title: 'Gram-level weighing, zero minimum',
          desc: 'No need to hoard huge piles at home — every gram counts.',
        },
        {
          title: 'Neighborhood route clustering',
          desc: 'Pickups grouped by neighborhood block so routes stay full and reliable.',
        },
        {
          title: 'Exchange store + points & wallet',
          desc: '30 points per request (100 pts = 5 EGP) and peer-to-peer neighborhood trading.',
        },
        {
          title: 'Privacy and control',
          desc: 'Clean address management, no data selling, and one-click permanent account deletion.',
        },
      ],
      privacyHeading: 'Honesty & transparency first',
      privacyBody:
        'All prices, listings, and photos shown on this public preview are clearly labeled demo data. Collection stays free for citizens, and the platform applies a 0.5% commission on wallet payouts only, disclosed before confirmation.',
    },
    servicesPage: {
      heading: 'Mugawer services',
      subheading: 'What you can do on Mugawer: sell by gram or kg (cooking oil 45 EGP demo), earn 30 points per request, pick a business plan (50 or 100 EGP/mo), or browse the exchange store.',
      cards: [
        {
          title: 'Household recyclable pickup (Citizens)',
          desc: 'Sell used cooking oil, cardboard, plastic, metals, and e-waste from your door by gram or kg with cash or wallet payout and 30 points per request.',
          linkLabel: 'Open citizens section',
          href: '/citizens',
        },
        {
          title: 'Peer-to-peer exchange store',
          desc: 'List pre-loved appliances, furniture, and tools for neighbors nearby and meet in person — no in-app payments or middlemen.',
          linkLabel: 'Browse store preview',
          href: '/store-preview',
        },
        {
          title: 'Restaurant & shop subscriptions',
          desc: 'Reliable cooking oil and carton disposal with Pro (50 EGP/mo), Premium (100 EGP/mo with reports & branches), or pay per request.',
          linkLabel: 'Register your business',
          href: '/register?role=business',
        },
        {
          title: 'Clustered collection for dealers & companies',
          desc: 'Switchable map and feed views of ready pickups, highlighted bulk zones, and company account details.',
          linkLabel: 'Register as collector',
          href: '/register?role=collector',
        },
        {
          title: 'Tricycle & car rider program',
          desc: 'Collect with your own tricycle or car using ready neighborhood routes for an indicative ~50 EGP monthly subscription.',
          linkLabel: 'Apply as a rider',
          href: '/apply-rider',
        },
      ],
    },
    auth: {
      demoUiBanner: 'UI preview only (Demo) — no real accounts are created and no passwords are stored in this build.',
      loginHeading: 'Log in',
      loginSubheading: 'Sign in with your Egyptian phone number, email, or Google.',
      tabPhone: 'Phone number',
      tabEmail: 'Email',
      phoneLabel: 'Egyptian mobile number',
      phonePlaceholder: '01012345678',
      emailLabel: 'Email address',
      emailPlaceholder: 'name@example.com',
      passwordLabel: 'Password',
      passwordPlaceholder: 'Enter your password (min. 6 characters)',
      useOtpToggle: 'Use one-time code (OTP) instead of password',
      usePasswordToggle: 'Use password instead',
      otpCodeLabel: 'Verification code (6 demo digits)',
      otpPlaceholder: '123456',
      sendOtpDemo: 'Send demo code',
      otpSentNote: 'Demo OTP ready — enter any 6 digits (e.g. 123456).',
      loginSubmit: 'Log in',
      orContinueWith: 'Or continue with',
      googleCta: 'Continue with Google',
      noAccountPrompt: 'New to Mugawer?',
      goToRegister: 'Create an account',
      hasAccountPrompt: 'Already have an account?',
      goToLogin: 'Log in',
      registerHeading: 'Create an account',
      registerSubheading: 'Choose how to sign up and select your Mugawer role.',
      stepMethodLabel: '1. Sign-up method',
      stepRoleLabel: '2. Choose your role',
      fullNameLabel: 'Full name',
      fullNamePlaceholder: 'e.g. Ahmed Mohamed Hassan',
      districtLabel: 'Neighborhood / district',
      districtPlaceholder: 'e.g. Maadi, Nasr City, Dokki',
      roleCitizenTitle: 'Citizen',
      roleCitizenDesc: 'Sell household recyclables, earn points, and trade in the exchange store.',
      roleBusinessTitle: 'Restaurant / shop',
      roleBusinessDesc: 'Scheduled oil & carton disposal with Premium and Pro tiers.',
      roleCollectorTitle: 'Collector / company',
      roleCollectorDesc: 'Accept clustered neighborhood pickups (with optional company profile).',
      companyCheckboxLabel: 'Register as a recycling / collection company',
      companyCheckboxHint: 'Add company info to unlock company features and bulk area claims.',
      companyNameLabel: 'Company name',
      companyNamePlaceholder: 'e.g. Nile Circular Recycling Co.',
      commercialRegLabel: 'Commercial registration / tax ID',
      commercialRegPlaceholder: 'e.g. CR-49201',
      fleetSizeLabel: 'Fleet size or coverage area (optional)',
      fleetSizePlaceholder: 'e.g. 3 pickup trucks — Greater Cairo',
      registerSubmit: 'Create account (demo preview)',
      loginSuccessTitle: 'Demo sign-in validated',
      loginSuccessDesc:
        'This is the public website login UI. Signed-in web apps (Citizens, Restaurants, Collectors) are built in upcoming phases.',
      registerSuccessTitle: 'Demo registration validated',
      registerSuccessDesc:
        'All client-side fields passed validation. No live account was created yet because backend auth and signed-in web apps are out of scope for Prompt #1.',
      resetDemo: 'Try another entry',
      errors: {
        fullName: 'Enter your full name (at least 2 characters).',
        phone: 'Enter a valid Egyptian mobile number (starts with 010, 011, 012, or 015).',
        email: 'Enter a valid email address.',
        password: 'Password must be at least 6 characters.',
        otp: 'Enter the 6-digit verification code.',
        district: 'Enter your neighborhood or district.',
        companyName: 'Enter your company name to register as a company.',
        commercialReg: 'Enter a commercial registration or tax ID (at least 4 characters).',
      },
    },
    riderPage: {
      heading: 'Apply to collect with your tricycle or car',
      subheading:
        'Have a tricycle, van, or pickup truck? Join Mugawer to receive ready neighborhood requests with a prepared route and map.',
      subscriptionNoticeTitle: 'Indicative subscription of ~50 EGP / month',
      subscriptionNoticeBody:
        'The dedicated rider app interface (prepared routes & map guidance) launches in a later phase. Submitting now records your interest in this demo preview.',
      perksHeading: 'Why drive with Mugawer?',
      perks: [
        'Ready, clustered neighborhood pickups that cut wasted fuel and empty trips.',
        'Prepared collection route and map view (in the upcoming rider interface).',
        'Direct, reliable work with households and local businesses in your district.',
      ],
      formHeading: 'Rider application form',
      fullNameLabel: 'Full name',
      fullNamePlaceholder: 'e.g. Ragab Mahmoud Ali',
      phoneLabel: 'Mobile number',
      phonePlaceholder: '01212345678',
      governorateLabel: 'Governorate',
      governoratePlaceholder: 'e.g. Cairo, Giza, Alexandria',
      areaLabel: 'Preferred working area',
      areaPlaceholder: 'e.g. Maadi & Dar El Salam',
      vehicleLabel: 'Vehicle type',
      vehicleOptions: {
        tricycle: 'Tricycle',
        car: 'Car / van',
        pickup: 'Pickup truck',
      },
      notesLabel: 'Additional notes (optional)',
      notesPlaceholder: 'Available hours or vehicle capacity details',
      acceptSubLabel: 'I understand the rider platform carries an indicative subscription of ~50 EGP/month once live.',
      submitCta: 'Submit application',
      successTitle: 'Demo application submitted',
      successBody:
        'Thanks for applying to Mugawer. This is a front-end preview form — live onboarding connects once the rider interface launches.',
      errors: {
        fullName: 'Enter your full name.',
        phone: 'Enter a valid Egyptian mobile number.',
        governorate: 'Enter your governorate.',
        area: 'Enter your preferred neighborhood or area.',
        vehicleType: 'Select your vehicle type.',
        acceptedSubscriptionNote: 'Please acknowledge the indicative subscription note.',
      },
    },
    legal: {
      termsHeading: 'Terms and conditions',
      termsUpdated: 'Public preview draft — 2026',
      termsSections: [
        {
          title: '1. Platform role',
          body: 'Mugawer coordinates doorstep recyclable pickups for households, scheduled commercial disposal for restaurants and shops, and a peer-to-peer exchange store for neighbors.',
        },
        {
          title: '2. Pricing and commission',
          body: 'Material prices are displayed before confirming any request. Collection and sell requests are free for citizens. A 0.5% commission applies to wallet payouts only and is disclosed before you confirm. Cash on pickup carries no wallet fee.',
        },
        {
          title: '3. Peer-to-peer exchange store',
          body: 'The exchange store connects local buyers and sellers to meet in person. Mugawer does not process in-app payments or handle fulfillment for exchange store listings.',
        },
        {
          title: '4. Business & rider subscriptions',
          body: 'Restaurants and shops may choose Pay per request, Pro (50 EGP/month), or Premium (100 EGP/month). The upcoming rider program carries an indicative ~50 EGP/month subscription.',
        },
      ],
      privacyHeading: 'Privacy policy',
      privacyUpdated: 'Public preview draft — 2026',
      privacySections: [
        {
          title: '1. Data we collect',
          body: 'When live accounts launch, Mugawer collects only the details needed to fulfill pickups: your name, phone/email, and saved pickup addresses.',
        },
        {
          title: '2. No selling of user data',
          body: 'We never sell personal data or phone numbers to third parties. Showing a phone number on an exchange store listing is strictly optional.',
        },
        {
          title: '3. Permanent account deletion',
          body: 'Users have full control over their profile and can permanently delete their account and associated data in one click once live accounts launch.',
        },
      ],
      contactHeading: 'Contact us',
      contactSubheading: 'Have a question about Mugawer or want to suggest your neighborhood? Send us a note.',
      contactName: 'Your name',
      contactPhoneOrEmail: 'Phone number or email',
      contactMessage: 'Message',
      contactSubmit: 'Send message (demo)',
      contactSuccess: 'Your demo message has been recorded. Thank you for reaching out to Mugawer.',
      contactError: 'Please fill in your name, contact info, and message before sending.',
    },
    footer: {
      summary: 'Neighborhood recycling marketplace — sell used oil, cardboard, plastic, and electronics from your doorstep at clear prices.',
      navTitle: 'Public site',
      sectionsTitle: 'Sections & join',
      legalTitle: 'Support & legal',
      applyRider: 'Apply as a tricycle / car rider',
      contact: 'Contact us',
      terms: 'Terms & conditions',
      privacy: 'Privacy policy',
      socialHeading: 'Follow us',
      demoFootnote: 'All prices and listings shown on this preview are labeled demo data.',
      copyright: '© 2026 MUGAWER (مُجاور). All rights reserved.',
      creditNote: 'Public website build — Stage 1 (Entry + Citizens section)',
    },
  },
};
