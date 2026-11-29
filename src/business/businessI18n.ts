/**
 * Arabic (Egyptian tone, primary) and English copy dictionary for the
 * Mugawer Restaurants & Shops (Business) web app.
 */

export function getBusinessCopy(lang: 'ar' | 'en') {
  const isAr = lang !== 'en';
  return {
    isAr,
    egp: isAr ? 'ج.م' : 'EGP',
    kg: isAr ? 'كجم' : 'kg',
    liter: isAr ? 'لتر' : 'L',
    loading: isAr ? 'جاري التحميل...' : 'Loading...',
    retry: isAr ? 'إعادة المحاولة' : 'Retry',
    loadMore: isAr ? 'تحميل المزيد' : 'Load more',
    backToSite: isAr ? 'الرجوع للموقع الرئيسي' : 'Back to main site',
    appTitle: isAr ? 'مُجاور للأعمال — المطاعم والمحلات' : 'Mugawer Business — Restaurants & Shops',
    nav: {
      dashboard: isAr ? 'الرئيسية' : 'Dashboard',
      requests: isAr ? 'الطلبات' : 'Requests',
      wallet: isAr ? 'المحفظة' : 'Wallet',
      subscriptions: isAr ? 'الباقات' : 'Plans',
      more: isAr ? 'المزيد' : 'More',
    },
    moreMenu: {
      title: isAr ? 'كل أدوات نشاطك' : 'All Business Tools',
      newRequest: isAr ? 'طلب تصريف جديد' : 'New Disposal Request',
      trackOrder: isAr ? 'تتبع طلب حالي' : 'Track Active Order',
      schedule: isAr ? 'الجدولة الدورية' : 'Recurring Schedule',
      invoices: isAr ? 'الفواتير والسجل' : 'Invoices & History',
      reports: isAr ? 'التقرير الشهري' : 'Monthly Report',
      branches: isAr ? 'الفروع' : 'Branches',
      account: isAr ? 'الحساب والإعدادات' : 'Account & Settings',
      support: isAr ? 'الدعم الفني' : 'Support',
      logout: isAr ? 'تسجيل الخروج' : 'Sign Out',
    },
    statuses: {
      requested: isAr ? 'تم الطلب' : 'Requested',
      confirmed: isAr ? 'تم التأكيد — المندوب في الطريق' : 'Confirmed — Collector on the way',
      collected: isAr ? 'تم الاستلام والوزن' : 'Collected & weighed',
      completed: isAr ? 'مكتمل' : 'Completed',
      cancelled: isAr ? 'ملغي' : 'Cancelled',
    },
    weekdays: isAr
      ? ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
      : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    demoTag: isAr ? 'تجريبي' : 'Demo',
    priorityBadge: isAr ? 'أولوية بريميوم' : 'Priority',
    freeTrialBadge: isAr ? 'أول طلب مجاناً' : '1st Request Free',
    lockedPro: isAr ? 'متاح في برو' : 'Pro Plan',
    lockedPremium: isAr ? 'متاح في بريميوم' : 'Premium Plan',
    upgradeCta: isAr ? 'ترقية الباقة' : 'Upgrade Plan',
  };
}
