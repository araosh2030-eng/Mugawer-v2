/**
 * Bilingual Egyptian Arabic (RTL) + English (LTR) copy dictionary for the
 * Collection Organisations App (`/d/*`).
 *
 * Role boundary: ONLY recycling companies & collection shops (`collector_org`)
 * and their field drivers (`السائقين / طاقم الجمع`). Zero "captain" wording.
 */

export function getCollectorCopy(lang: 'ar' | 'en') {
  const isAr = lang !== 'en';
  return {
    isAr,
    currency: isAr ? 'ج.م' : 'EGP',
    kgUnit: isAr ? 'كجم' : 'kg',
    literUnit: isAr ? 'لتر' : 'L',
    pieceUnit: isAr ? 'قطعة' : 'pc',
    kmUnit: isAr ? 'كم' : 'km',
    loading: isAr ? 'جاري التحميل...' : 'Loading...',
    close: isAr ? 'إغلاق' : 'Close',
    cancel: isAr ? 'إلغاء' : 'Cancel',
    save: isAr ? 'حفظ' : 'Save',
    back: isAr ? 'رجوع' : 'Back',
    backToSite: isAr ? 'العودة لموقع مُجاور' : 'Back to Mugawer site',
    demoNotice: isAr
      ? 'عرض تجريبي للتخرج: التحويلات المالية، تتبع الحركة، ورمز التحقق OTP محاكاة تجريبية. جميع الطلبات والأسطول والمحفظة والتقارير محفوظة فعلياً في قاعدة البيانات.'
      : 'Graduation demo: payments, live movement, and OTP are simulated. All requests, drivers, wallet entries, and reports are real persisted data.',
    orgKinds: {
      company: isAr ? 'شركة جمع وتدوير' : 'Collection Company',
      shop: isAr ? 'محل خامات وجمع' : 'Collection Shop',
      shortCompany: isAr ? 'شركة' : 'Company',
      shortShop: isAr ? 'محل' : 'Shop',
    },
    sellerTypes: {
      restaurant: isAr ? 'مطعم / كافيه' : 'Restaurant / Cafe',
      shop: isAr ? 'محل تجاري' : 'Commercial Shop',
      citizen: isAr ? 'مواطن' : 'Citizen',
    },
    statusLabels: {
      requested: isAr ? 'مفتوح للقبول' : 'Open',
      confirmed: isAr ? 'تم القبول' : 'Confirmed',
      collected: isAr ? 'تم الجمع' : 'Collected',
      completed: isAr ? 'مكتمل' : 'Completed',
      cancelled: isAr ? 'ملغي' : 'Cancelled',
    } as Record<string, string>,
    vehicleLabels: {
      bike: isAr ? 'تروسيكل / دراجة نقل' : 'Cargo Bike / Tricycle',
      toktok: isAr ? 'توك توك نقل' : 'Cargo Toktok',
      pickup: isAr ? 'ربع نقل' : 'Pickup Truck',
      truck: isAr ? 'سيارة نقل كبيرة' : 'Heavy Truck',
    } as Record<string, string>,
    nav: {
      areas: isAr ? 'المناطق' : 'Areas',
      myJobs: isAr ? 'شغلي' : 'My jobs',
      round: isAr ? 'الجولة' : 'Round',
      wallet: isAr ? 'المحفظة' : 'Wallet',
      more: isAr ? 'المزيد' : 'More',
    },
    moreMenu: {
      title: isAr ? 'قائمة جهة الجمع' : 'Organisation Menu',
      browseAll: isAr ? 'تصفح كل المناطق والطلبات' : 'Browse All Areas & Requests',
      fleet: isAr ? 'السائقين والمركبات (الأسطول)' : 'Drivers & Vehicles (Fleet)',
      reports: isAr ? 'التقارير وتصدير CSV' : 'Reports & CSV Export',
      account: isAr ? 'حساب الجهة والأمان' : 'Account & Security',
      support: isAr ? 'الدعم الفني' : 'Support',
      logout: isAr ? 'تسجيل الخروج' : 'Sign out',
      weeklyRating: isAr ? 'التقييم الأسبوعي للجهة' : 'Weekly org rating',
    },
    dashboard: {
      title: isAr ? 'خريطة المناطق النشطة' : 'Active Areas Map',
      subtitle: isAr
        ? 'أقوى مناطق فيها طلبات جمع مفتوحة الآن — اختار منطقة وشوف الطلبات أو اسحبها بالكامل.'
        : 'Top districts with open pickup requests right now — pick an area to inspect or pull.',
      browseAllCta: isAr ? 'كل المناطق والطلبات' : 'All Areas & Requests',
      jobsToday: isAr ? 'مهام اليوم المكتملة' : 'Completed Today',
      earningsToday: isAr ? 'أرباح اليوم' : 'Today Earnings',
      earningsMonth: isAr ? 'أرباح الشهر' : 'Month Earnings',
      openNear: isAr ? 'طلبات مفتوحة متاحة' : 'Open Requests',
      activeJobs: isAr ? 'مهام قيد التنفيذ' : 'Active Jobs',
      collectedToday: isAr ? 'الكمية المجمّعة اليوم' : 'Collected Today',
      co2Today: isAr ? 'وفر CO₂ اليوم' : 'CO₂ Saved Today',
      activeDrivers: isAr ? 'سائقون نشطون' : 'Active Drivers',
      priorityTag: isAr ? 'أولوية بريميوم' : 'Priority',
      pullAreaBtn: isAr ? 'سحب المنطقة بالكامل' : 'Pull Whole Area',
      viewAreaRequestsBtn: isAr ? 'عرض طلبات المنطقة' : 'View Area Requests',
      showRouteBtn: isAr ? 'عرض المسار المباشر' : 'Show Straight-Line Route',
      noAreasTitle: isAr ? 'لا توجد طلبات مفتوحة حالياً' : 'No open pickup requests right now',
      noAreasSub: isAr
        ? 'عند إضافة طلبات جديدة من المطاعم أو المواطنين ستظهر تلقائياً على الخريطة.'
        : 'New restaurant and citizen requests will appear automatically on this map.',
      pullConfirmTitle: isAr ? 'سحب كل الطلبات المفتوحة في المنطقة' : 'Pull all open requests in area',
      pullSuccess: (count: number) =>
        isAr
          ? `تم قبول ${count} طلب في المنطقة ونقلها إلى شغلي.`
          : `Accepted ${count} open request(s) in this area into My Jobs.`,
    },
    areas: {
      title: isAr ? 'المناطق والطلبات المفتوحة' : 'Browse Areas & Open Requests',
      modeMap: isAr ? 'خريطة' : 'Map',
      modeQuantities: isAr ? 'الكميات' : 'Quantities',
      modeList: isAr ? 'الوضع العادي' : 'Plain List',
      filterMaterial: isAr ? 'نوع الخامة' : 'Material',
      filterDistrict: isAr ? 'المنطقة' : 'District',
      filterMinQty: isAr ? 'أقل كمية (كجم)' : 'Min qty (kg)',
      searchPlaceholder: isAr ? 'ابحث باسم المطعم أو المنطقة أو الخامة...' : 'Search seller, district, or material...',
      allOption: isAr ? 'الكل' : 'All',
      openCount: (n: number) => (isAr ? `${n} طلب مفتوح` : `${n} open`),
      priorityCount: (n: number) => (isAr ? `${n} أولوية` : `${n} priority`),
      inspectBtn: isAr ? 'التفاصيل والقبول' : 'Details & Accept',
      emptyRequests: isAr ? 'لا توجد طلبات مطابقة للفلاتر الحالية.' : 'No open requests match these filters.',
    },
    detail: {
      title: isAr ? 'تفاصيل طلب الجمع' : 'Collection Request Detail',
      sellerSection: isAr ? 'بيانات البائع والموقع' : 'Seller & Location',
      materialsSection: isAr ? 'الخامات والكميات التقديرية' : 'Estimated Materials & Pricing',
      preferredWindow: isAr ? 'الموعد المفضل' : 'Preferred window',
      notes: isAr ? 'ملاحظات إضافية' : 'Additional notes',
      estimatedValue: isAr ? 'القيمة التقديرية' : 'Estimated value',
      actualValue: isAr ? 'القيمة الفعلية النهائية' : 'Final actual value',
      assignDriverLabel: isAr ? 'تعيين سائق عند القبول (اختياري)' : 'Assign a driver on accept (optional)',
      noDriverYet: isAr ? 'تعيين السائق لاحقاً' : 'Assign driver later',
      acceptCta: isAr ? 'قبول الطلب الآن' : 'Accept Request Now',
      showRouteCta: isAr ? 'عرض المسار المباشر للموقع' : 'Show On-Demand Route',
      alreadyOwned: isAr ? 'هذا الطلب ضمن مهام جهتك حالياً' : 'This request is currently in your active jobs',
      goToMyJobs: isAr ? 'الذهاب إلى شغلي' : 'Go to My Jobs',
      routeNotice: isAr
        ? 'مسار مباشر عند الطلب (خط مستقيم بين مقر جهتك والموقع، بدون خوارزميات مرور).'
        : 'On-demand straight-line route from your base to this location.',
    },
    myJobs: {
      title: isAr ? 'شغلي (المهام المقبولة)' : 'My Jobs (Accepted)',
      allTab: isAr ? 'الكل' : 'All',
      confirmedTab: isAr ? 'مؤكدة' : 'Confirmed',
      collectedTab: isAr ? 'تم الجمع' : 'Collected',
      completedTab: isAr ? 'مكتملة' : 'Completed',
      assignDriver: isAr ? 'السائق المكلّف' : 'Assigned driver',
      unassigned: isAr ? 'غير معيّن بعد' : 'Unassigned',
      markCollected: isAr ? 'تأكيد الاستلام (تم الجمع)' : 'Mark Collected',
      completeBtn: isAr ? 'تأكيد الوزن الفعلي وإتمام' : 'Confirm Actual Weight & Complete',
      routeBtn: isAr ? 'المسار المباشر' : 'Route',
      empty: isAr ? 'لا توجد مهام في هذا القسم حالياً.' : 'No jobs in this filter yet.',
      modalTitle: isAr ? 'تأكيد الوزن الفعلي وإتمام الطلب' : 'Confirm Actual Weight & Complete',
      modalHint: isAr
        ? 'عدّل الكمية الفعلية بعد الوزن عند العميل. سيتم إضافة أرباح الجمع إلى محفظتك تلقائياً (0% عمولة على الطلب).'
        : 'Adjust actual weighed quantities. Your organisation earning credits automatically (0% per-deal commission).',
      confirmCompleteCta: isAr ? 'اعتماد الوزن وإتمام الطلب' : 'Confirm Weight & Complete',
      completedSuccess: isAr
        ? 'تم إتمام الطلب بنجاح وإضافة أرباح الجمع لمحفظة الجهة.'
        : 'Job completed and collection earning credited to your wallet.',
    },
    round: {
      title: isAr ? 'أداة الجولة اليدوية (اختيارية)' : 'Manual Round Dispatch Tool (Optional)',
      subtitle: isAr
        ? 'ابدأ جولة عند الحاجة: اختار المناطق أو الطلبات اللي عايز تجمعها النهارده، رتّبها بنفسك، واعرض المسار المباشر بينها فقط.'
        : 'Start a round only when you want: pick areas or accepted jobs as stops, reorder them manually, and view the straight-line path.',
      startBtn: isAr ? 'ابدأ الجولة' : 'Start Round',
      saveBtn: isAr ? 'حفظ تعديلات الجولة' : 'Save Round Changes',
      completeBtn: isAr ? 'إنهاء الجولة' : 'Finish Round',
      roundTitleLabel: isAr ? 'اسم الجولة' : 'Round title',
      roundTitlePlaceholder: isAr ? 'مثال: جولة المعادي والزمالك - صباحاً' : 'e.g. Maadi & Zamalek Morning Round',
      addAreaStops: isAr ? 'إضافة منطقة مفتوحة كمحطة' : 'Add an Open Area Stop',
      addJobStops: isAr ? 'إضافة مهمة مقبولة كمحطة' : 'Add an Accepted Job Stop',
      selectedStops: isAr ? 'محطات الجولة المختارة' : 'Selected Round Stops',
      noStops: isAr
        ? 'لم تختر أي محطات بعد. أضف منطقة أو مهمة مقبولة من الأسفل لبدء الجولة.'
        : 'No stops chosen yet. Add an area or accepted job below to start a round.',
      markDone: isAr ? 'تمت المحطة' : 'Done',
      moveUp: isAr ? 'أعلى' : 'Up',
      moveDown: isAr ? 'أسفل' : 'Down',
      remove: isAr ? 'حذف' : 'Remove',
      totalDistance: isAr ? 'المسافة المباشرة التقديرية' : 'Est. straight-line distance',
    },
    wallet: {
      title: isAr ? 'محفظة جهة الجمع' : 'Organisation Wallet',
      balanceLabel: isAr ? 'الرصيد المتاح الآن' : 'Available Balance',
      zeroCommissionBadge: isAr
        ? '0% عمولة على عمليات الجمع · 0.5% عمولة عند السحب فقط'
        : '0% per-deal commission · 0.5% commission on withdrawals only',
      demoSettlementNote: isAr
        ? 'ملاحظة العرض التجريبي: يتم صرف رصيد البائع ورصيد جهة الجمع من المنصة حتى ربط مسار المصانع لاحقاً.'
        : 'Demo note: both seller and collector organisation are credited by the platform until the factories settlement flow is added.',
      withdrawBtn: isAr ? 'سحب أرباح' : 'Withdraw',
      topupBtn: isAr ? 'شحن تجريبي' : 'Demo Top-up',
      historyTitle: isAr ? 'سجل الحركات المالية' : 'Ledger History',
      amountLabel: isAr ? 'المبلغ (بالجنيه المصري)' : 'Amount (EGP)',
      methodLabel: isAr ? 'طريقة التحويل' : 'Transfer Method',
      commissionPreview: isAr ? 'عمولة السحب (0.5%)' : 'Withdrawal commission (0.5%)',
      netPreview: isAr ? 'الصافي المستلم' : 'Net payout',
      confirmWithdraw: isAr ? 'تأكيد السحب' : 'Confirm Withdrawal',
      confirmTopup: isAr ? 'تأكيد الشحن التجريبي' : 'Confirm Demo Top-up',
      emptyTx: isAr ? 'لا توجد حركات مالية بعد.' : 'No ledger transactions yet.',
    },
    fleet: {
      title: isAr ? 'طاقم السائقين والمركبات' : 'Drivers & Vehicles (Fleet)',
      subtitle: isAr
        ? 'أضف سائقين جهتك والمركبات الخاصة بهم لتعيينهم على طلبات الجمع.'
        : 'Manage your organisation drivers and vehicles to assign on pickup jobs.',
      addBtn: isAr ? 'إضافة سائق جديد' : 'Add New Driver',
      nameLabel: isAr ? 'اسم السائق' : 'Driver Name',
      mobileLabel: isAr ? 'رقم موبايل السائق (مصري)' : 'Driver Egyptian Mobile',
      vehicleTypeLabel: isAr ? 'نوع المركبة' : 'Vehicle Type',
      vehiclePlateLabel: isAr ? 'رقم اللوحة (اختياري)' : 'Vehicle Plate (optional)',
      activeStatus: isAr ? 'نشط' : 'Active',
      inactiveStatus: isAr ? 'موقوف' : 'Inactive',
      jobsDone: (n: number) => (isAr ? `${n} مهمة مكتملة` : `${n} completed jobs`),
      toggleActive: isAr ? 'تفعيل' : 'Activate',
      toggleDeactivate: isAr ? 'إيقاف مؤقت' : 'Deactivate',
      editBtn: isAr ? 'تعديل' : 'Edit',
      empty: isAr ? 'لم تضف أي سائقين بعد.' : 'No drivers added yet.',
    },
    reports: {
      title: isAr ? 'التقارير الشهرية والكميات المجمّعة' : 'Monthly Reports & Collected Quantities',
      monthLabel: isAr ? 'الشهر' : 'Month',
      downloadCsv: isAr ? 'تنزيل ملف CSV' : 'Download CSV',
      printBtn: isAr ? 'طباعة التقرير' : 'Print Report',
      completedJobs: isAr ? 'مهام مكتملة' : 'Completed Jobs',
      totalWeight: isAr ? 'إجمالي الوزن المجمّع' : 'Total Weight Collected',
      totalEarnings: isAr ? 'إجمالي أرباح الشهر' : 'Monthly Earnings',
      co2Saved: isAr ? 'وفر CO₂ البيئي' : 'CO₂ Saved',
      chartTitle: isAr ? 'التوزيع حسب نوع الخامة' : 'Breakdown by Material',
      tableTitle: isAr ? 'تفاصيل المهام المكتملة' : 'Completed Job Rows',
      empty: isAr ? 'لا توجد مهام مكتملة مسجّلة في هذا الشهر.' : 'No completed jobs recorded in this month.',
    },
    account: {
      title: isAr ? 'حساب جهة الجمع والأمان' : 'Organisation Account & Security',
      profileSection: isAr ? 'بيانات الشركة / المحل' : 'Company / Shop Details',
      orgNameLabel: isAr ? 'اسم الشركة أو المحل' : 'Organisation Name',
      orgKindLabel: isAr ? 'نوع الجهة' : 'Organisation Type',
      responsibleLabel: isAr ? 'اسم المسؤول' : 'Responsible Person',
      commercialRegLabel: isAr ? 'السجل التجاري (اختياري)' : 'Commercial Register (optional)',
      addressLabel: isAr ? 'عنوان المقر الرئيسي' : 'Main Base Address',
      monthlyFeeNote: isAr
        ? 'الاشتراك الشهري لجهات الجمع: 0 ج.م حالياً (مفتوح للعرض التجريبي).'
        : 'Organisation monthly fee: 0 EGP currently (open for demo).',
      passwordSection: isAr ? 'تغيير كلمة المرور' : 'Change Password',
      currentPassword: isAr ? 'كلمة المرور الحالية' : 'Current Password',
      newPassword: isAr ? 'كلمة المرور الجديدة' : 'New Password',
      confirmPassword: isAr ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password',
      dangerSection: isAr ? 'حذف حساب جهة الجمع' : 'Delete Organisation Account',
      dangerWarning: isAr
        ? 'حذف الحساب نهائي بضغطة واحدة: سيتم تعطيل الدخول وإخفاء بيانات التواصل، مع الاحتفاظ بسجلات المحفظة لأغراض المراجعة.'
        : 'One-tap permanent account deletion: disables login and anonymizes contact details while preserving financial ledger records.',
      deleteBtn: isAr ? 'حذف الحساب نهائياً' : 'Delete Account Permanently',
      savedSuccess: isAr ? 'تم حفظ التعديلات بنجاح.' : 'Changes saved successfully.',
      passwordSuccess: isAr ? 'تم تحديث كلمة المرور بنجاح.' : 'Password updated successfully.',
    },
    support: {
      title: isAr ? 'الدعم الفني لجهات الجمع' : 'Collector Organisations Support',
      subtitle: isAr
        ? 'تواصل مع فريق مُجاور لأي استفسار عن الطلبات أو الأسطول أو المحفظة.'
        : 'Contact the Mugawer team regarding requests, fleet dispatch, or payouts.',
      subjectLabel: isAr ? 'عنوان الرسالة' : 'Subject',
      messageLabel: isAr ? 'تفاصيل المشكلة أو الاستفسار' : 'Message Details',
      submitBtn: isAr ? 'إرسال تذكرة الدعم' : 'Send Support Ticket',
      sentSuccess: isAr
        ? 'تم استلام رسالتك بنجاح وسيتواصل معك فريق الدعم قريباً.'
        : 'Your support ticket has been received. Our team will follow up shortly.',
    },
  };
}
