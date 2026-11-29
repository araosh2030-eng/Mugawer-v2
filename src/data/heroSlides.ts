export interface HeroSlide {
  id: string;
  image: string;
  ar: {
    alt: string;
    caption: string;
  };
  en: {
    alt: string;
    caption: string;
  };
}

/**
 * Shared 5-slide visual asset list for Mugawer.
 * Used by the public website hero slider and reusable in the Citizens web app.
 */
export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'oil-cardboard-wallet',
    image: '/assets/slides/1795700750902.jpg',
    ar: {
      alt: 'زجاجة زيت قلي مستعمل وكراتين أمام باب بيت مصري تتحول إلى عملات ورصيد في المحفظة',
      caption: 'زيت وكراتين على بابك، وفلوس في محفظتك',
    },
    en: {
      alt: 'Used cooking oil bottle and cardboard boxes at a Cairo doorstep turning into coins and wallet balance',
      caption: 'Oil and cardboard at your door, cash in your wallet',
    },
  },
  {
    id: 'neighborhood-collector',
    image: '/assets/slides/1795700820093.jpg',
    ar: {
      alt: 'مجمّع من الحي يستلم كراتين وبلاستيك وزيت من سيدة أمام باب البيت بتروسيكل التجميع',
      caption: 'مجمّع من منطقتك ييجي لحد باب بيتك',
    },
    en: {
      alt: 'A neighborhood collector with a tricycle receiving bundled cardboard from a resident at her doorstep',
      caption: 'A collector from your own neighborhood comes to your door',
    },
  },
  {
    id: 'ewaste-cycle',
    image: '/assets/slides/1795700869564.jpg',
    ar: {
      alt: 'دورة تدوير الأجهزة الإلكترونية القديمة مثل الموبايل والكابلات ولوحة المفاتيح والشاشة',
      caption: 'الإلكترونيات القديمة ليها طريق تتدوّر منه',
    },
    en: {
      alt: 'Recycling cycle of old electronics including phone, monitor, keyboard, cables, and landline',
      caption: 'Old electronics get a proper way back into use',
    },
  },
  {
    id: 'collector-map-route',
    image: '/assets/slides/1795700913679.jpg',
    ar: {
      alt: 'خريطة القاهرة والنيل والأهرامات توضّح وصول الطلب لأقرب تروسيكل وسيارة تجميع',
      caption: 'الطلب بيوصل لأقرب مجمّع على الخريطة',
    },
    en: {
      alt: 'Cairo map along the Nile and pyramids routing a pickup request to the nearest tricycle and truck',
      caption: 'Your request goes to the nearest collector on the map',
    },
  },
  {
    id: 'family-sorting-bins',
    image: '/assets/slides/1795700959352.jpg',
    ar: {
      alt: 'أم وطفل يفصلان المخلفات في البيت داخل أربعة صناديق للورق والبلاستيك والزجاج والزيت',
      caption: 'افصل في البيت: ورق وبلاستيك وزجاج وزيت',
    },
    en: {
      alt: 'Mother and child sorting household recyclables at home into four bins for paper, plastic, glass, and oil',
      caption: 'Sort at home: paper, plastic, glass and oil',
    },
  },
];
