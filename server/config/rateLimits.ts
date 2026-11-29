/**
 * Centralized rate-limit configuration for all sensitive Mugawer API endpoints.
 * Keeping every limit in one config file makes tuning and future Redis migration trivial.
 */

export interface RateLimitRule {
  id: string;
  windowMs: number;
  max: number;
  /** Optional Arabic/English action label for clearer 429 messages */
  actionAr: string;
  actionEn: string;
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export const RATE_LIMITS = {
  // Login: 5 attempts per 15 minutes per IP + identifier, plus a 20/15m IP cap against spraying
  loginIdentity: {
    id: 'login_identity',
    windowMs: 15 * MINUTE,
    max: 5,
    actionAr: 'تسجيل الدخول',
    actionEn: 'login attempts',
  },
  loginIp: {
    id: 'login_ip',
    windowMs: 15 * MINUTE,
    max: 20,
    actionAr: 'تسجيل الدخول',
    actionEn: 'login attempts',
  },

  // Registration: 5 accounts per hour per IP
  registerIp: {
    id: 'register_ip',
    windowMs: HOUR,
    max: 5,
    actionAr: 'إنشاء حساب جديد',
    actionEn: 'registration',
  },

  // Referral/Invite claims & reads
  inviteClaimIp: {
    id: 'invite_claim_ip',
    windowMs: HOUR,
    max: 5,
    actionAr: 'استخدام رابط الدعوة',
    actionEn: 'invite referrals',
  },
  inviteClaimInviter: {
    id: 'invite_claim_inviter',
    windowMs: HOUR,
    max: 10,
    actionAr: 'دعوات الأصدقاء',
    actionEn: 'invite claims',
  },
  inviteReadUser: {
    id: 'invite_read_user',
    windowMs: MINUTE,
    max: 30,
    actionAr: 'عرض الدعوات',
    actionEn: 'invite stats requests',
  },
  inviteReadIp: {
    id: 'invite_read_ip',
    windowMs: MINUTE,
    max: 60,
    actionAr: 'عرض الدعوات',
    actionEn: 'invite stats requests',
  },
  checkUsernameIp: {
    id: 'check_username_ip',
    windowMs: MINUTE,
    max: 60,
    actionAr: 'التحقق من اسم المستخدم',
    actionEn: 'username availability checks',
  },
  changePasswordUser: {
    id: 'change_password_user',
    windowMs: 15 * MINUTE,
    max: 5,
    actionAr: 'تغيير كلمة المرور',
    actionEn: 'password changes',
  },
  changePasswordIp: {
    id: 'change_password_ip',
    windowMs: 15 * MINUTE,
    max: 15,
    actionAr: 'تغيير كلمة المرور',
    actionEn: 'password changes',
  },

  // Exchange Store listing creation
  createListingUser: {
    id: 'create_listing_user',
    windowMs: HOUR,
    max: 10,
    actionAr: 'نشر إعلان جديد',
    actionEn: 'creating listings',
  },
  createListingIp: {
    id: 'create_listing_ip',
    windowMs: HOUR,
    max: 20,
    actionAr: 'نشر الإعلانات',
    actionEn: 'creating listings',
  },

  // Store Chat sending (start chat + send message)
  chatSendUser: {
    id: 'chat_send_user',
    windowMs: MINUTE,
    max: 30,
    actionAr: 'إرسال رسائل المحادثة',
    actionEn: 'sending chat messages',
  },
  chatSendIp: {
    id: 'chat_send_ip',
    windowMs: MINUTE,
    max: 60,
    actionAr: 'إرسال رسائل المحادثة',
    actionEn: 'sending chat messages',
  },

  // QR lookup, issuance, and deal confirmation
  qrConfirmUser: {
    id: 'qr_confirm_user',
    windowMs: 15 * MINUTE,
    max: 10,
    actionAr: 'تأكيد صفقات الـ QR',
    actionEn: 'QR deal confirmations',
  },
  qrConfirmIp: {
    id: 'qr_confirm_ip',
    windowMs: 15 * MINUTE,
    max: 20,
    actionAr: 'تأكيد صفقات الـ QR',
    actionEn: 'QR deal confirmations',
  },
  qrLookupUser: {
    id: 'qr_lookup_user',
    windowMs: 15 * MINUTE,
    max: 20,
    actionAr: 'فحص رموز الـ QR',
    actionEn: 'QR code lookups',
  },
  qrLookupIp: {
    id: 'qr_lookup_ip',
    windowMs: 15 * MINUTE,
    max: 40,
    actionAr: 'فحص رموز الـ QR',
    actionEn: 'QR code lookups',
  },
  qrIssueUser: {
    id: 'qr_issue_user',
    windowMs: 15 * MINUTE,
    max: 20,
    actionAr: 'إنشاء رمز QR للبيع',
    actionEn: 'generating sale QR codes',
  },
  qrIssueIp: {
    id: 'qr_issue_ip',
    windowMs: 15 * MINUTE,
    max: 40,
    actionAr: 'إنشاء رمز QR للبيع',
    actionEn: 'generating sale QR codes',
  },

  // Points redemption
  pointsRedeemUser: {
    id: 'points_redeem_user',
    windowMs: 15 * MINUTE,
    max: 10,
    actionAr: 'استبدال النقاط',
    actionEn: 'points redemptions',
  },
  pointsRedeemIp: {
    id: 'points_redeem_ip',
    windowMs: 15 * MINUTE,
    max: 20,
    actionAr: 'استبدال النقاط',
    actionEn: 'points redemptions',
  },

  // Wallet withdraw & topup
  walletWithdrawUser: {
    id: 'wallet_withdraw_user',
    windowMs: 15 * MINUTE,
    max: 5,
    actionAr: 'سحب الرصيد من المحفظة',
    actionEn: 'wallet withdrawals',
  },
  walletWithdrawIp: {
    id: 'wallet_withdraw_ip',
    windowMs: 15 * MINUTE,
    max: 15,
    actionAr: 'سحب الرصيد من المحفظة',
    actionEn: 'wallet withdrawals',
  },
  walletTopupUser: {
    id: 'wallet_topup_user',
    windowMs: 15 * MINUTE,
    max: 10,
    actionAr: 'شحن المحفظة',
    actionEn: 'wallet top-ups',
  },
  walletTopupIp: {
    id: 'wallet_topup_ip',
    windowMs: 15 * MINUTE,
    max: 20,
    actionAr: 'شحن المحفظة',
    actionEn: 'wallet top-ups',
  },

  // Sell request creation
  createSellRequestUser: {
    id: 'create_sell_request_user',
    windowMs: HOUR,
    max: 10,
    actionAr: 'إنشاء طلب بيع',
    actionEn: 'creating sell requests',
  },
  createSellRequestIp: {
    id: 'create_sell_request_ip',
    windowMs: HOUR,
    max: 20,
    actionAr: 'إنشاء طلبات البيع',
    actionEn: 'creating sell requests',
  },

  // Business (Restaurants & Shops) write endpoints
  businessDisposalCreateUser: {
    id: 'business_disposal_create_user',
    windowMs: HOUR,
    max: 20,
    actionAr: 'إنشاء طلب تخلص تجاري',
    actionEn: 'creating business disposal requests',
  },
  businessDisposalCreateIp: {
    id: 'business_disposal_create_ip',
    windowMs: HOUR,
    max: 40,
    actionAr: 'إنشاء طلبات التخلص التجارية',
    actionEn: 'creating business disposal requests',
  },
  businessSubscriptionUser: {
    id: 'business_subscription_user',
    windowMs: 15 * MINUTE,
    max: 15,
    actionAr: 'تعديل الاشتراك',
    actionEn: 'subscription changes',
  },
  businessSubscriptionIp: {
    id: 'business_subscription_ip',
    windowMs: 15 * MINUTE,
    max: 30,
    actionAr: 'تعديل الاشتراكات',
    actionEn: 'subscription changes',
  },
  businessWriteUser: {
    id: 'business_write_user',
    windowMs: 15 * MINUTE,
    max: 60,
    actionAr: 'تحديث بيانات النشاط التجاري',
    actionEn: 'updating business records',
  },
  businessWriteIp: {
    id: 'business_write_ip',
    windowMs: 15 * MINUTE,
    max: 120,
    actionAr: 'تحديث بيانات الأنشطة التجارية',
    actionEn: 'updating business records',
  },

  // Collection Organisations (/api/v1/collector/*) write endpoints
  collectorAcceptUser: {
    id: 'collector_accept_user',
    windowMs: 15 * MINUTE,
    max: 60,
    actionAr: 'قبول طلبات الجمع',
    actionEn: 'accepting collection requests',
  },
  collectorAcceptIp: {
    id: 'collector_accept_ip',
    windowMs: 15 * MINUTE,
    max: 120,
    actionAr: 'قبول طلبات الجمع',
    actionEn: 'accepting collection requests',
  },
  collectorPullAreaUser: {
    id: 'collector_pull_area_user',
    windowMs: 15 * MINUTE,
    max: 15,
    actionAr: 'سحب طلبات المنطقة بالكامل',
    actionEn: 'pulling an entire area',
  },
  collectorPullAreaIp: {
    id: 'collector_pull_area_ip',
    windowMs: 15 * MINUTE,
    max: 30,
    actionAr: 'سحب طلبات المناطق',
    actionEn: 'pulling areas',
  },
  collectorWriteUser: {
    id: 'collector_write_user',
    windowMs: 15 * MINUTE,
    max: 80,
    actionAr: 'تحديث بيانات الجمع والأسطول',
    actionEn: 'updating collection and fleet records',
  },
  collectorWriteIp: {
    id: 'collector_write_ip',
    windowMs: 15 * MINUTE,
    max: 160,
    actionAr: 'تحديث بيانات الجمع والأسطول',
    actionEn: 'updating collection and fleet records',
  },
} as const satisfies Record<string, RateLimitRule>;
