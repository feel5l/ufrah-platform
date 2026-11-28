const base = import.meta.env.BASE_URL;

const panelPhotos = {
  farm: { image: 'saudi-date-farm.jpg', file: 'مزرعة-هضيم-.jpg', title: 'من المزرعة تبدأ الرحلة', description: 'النخيل المثمر في مزارع هضيم · المملكة العربية السعودية', position: 'center 15%' },
  market: { image: 'saudi-date-farm.jpg', file: 'مزرعة-هضيم-.jpg', title: 'محاصيل محلية، وفرص جديدة', description: 'عذوق التمر من مزارع هضيم السعودية', position: 'center 88%' },
  routing: { image: 'saudi-date-production.jpg', file: 'مصنع-هضيم-.jpg', title: 'لكل محصول مسار يحفظ قيمته', description: 'فرز التمور وتجهيزها في مصنع هضيم · السعودية', position: 'center 18%' },
  logistics: { image: 'saudi-date-production.jpg', file: 'مصنع-هضيم-.jpg', title: 'من تجهيز المحصول إلى رحلة وصوله', description: 'تجهيز وتعبئة التمور في مصنع هضيم السعودي؛ صورة توضيحية لمرحلة ما قبل النقل', position: 'center 85%' },
  impact: { image: 'saudi-date-farm.jpg', file: 'مزرعة-هضيم-.jpg', title: 'قيمة المحصول تستحق أن تبقى', description: 'مزارع النخيل في المملكة؛ الصورة سياق زراعي وليست توثيقًا لأثر المحاكاة', position: 'center 28%' },
  wallet: { image: 'saudi-date-production.jpg', file: 'مصنع-هضيم-.jpg', title: 'قيمة تبدأ من خير أرضنا', description: 'إنتاج التمور في السعودية؛ صورة سياقية وليست توثيقًا لمعاملات مالية', position: 'center 75%' },
};

export function SaudiPanelPhoto({ panel }: { panel: keyof typeof panelPhotos }) {
  const photo = panelPhotos[panel];
  return <figure className={`saudi-panel-photo saudi-panel-photo--${panel}`} aria-label={`صورة من البيئة السعودية: ${photo.title}`}>
    <img src={`${base}images/${photo.image}`} alt={photo.description} width="1024" height="1024" style={{ objectPosition: photo.position }} />
    <figcaption>
      <span className="saudi-panel-photo-tag">من البيئة السعودية</span>
      <h2>{photo.title}</h2>
      <p>{photo.description}</p>
      <PhotoCredit file={photo.file} />
      <small className="saudi-panel-photo-note">صور تعريفية، لا تعني شراكة مع الجهات الظاهرة.</small>
    </figcaption>
  </figure>;
}

export function SaudiFarmPhoto() {
  return <figure className="hero-art saudi-hero-photo">
    <img src={`${base}images/saudi-date-farm.jpg`} alt="نخيل مثمر وعذوق تمر في مزارع هضيم بالمملكة العربية السعودية" width="1024" height="1024" fetchPriority="high" />
    <figcaption><span>من أرضنا</span><strong>خيرٌ ينمو في مزارع المملكة</strong><small>مزارع هضيم للتمور · السعودية</small></figcaption>
  </figure>;
}

export function SaudiPhotos() {
  return <section className="saudi-photos" aria-labelledby="saudi-photos-title">
    <div className="saudi-photos-heading"><span className="eyebrow">من البيئة السعودية</span><h2 id="saudi-photos-title">من نخيلنا… إلى قيمة تبقى.</h2><p>صور حقيقية من الزراعة وإنتاج التمور في المملكة. للتعريف بالبيئة المحلية، ولا تعني وجود شراكة مع الجهات الظاهرة.</p></div>
    <div className="saudi-photo-grid">
      <figure><img src={`${base}images/saudi-date-farm.jpg`} alt="صفوف نخيل مزارع هضيم وعذوق التمر السعودي" width="1024" height="1024" loading="lazy" /><figcaption><h3>بداية الخير من المزرعة</h3><p>نخيل وثمار من مزارع هضيم في المملكة العربية السعودية.</p><PhotoCredit file="مزرعة-هضيم-.jpg" /></figcaption></figure>
      <figure><img src={`${base}images/saudi-date-production.jpg`} alt="فرز التمور وتجهيزها وتعبئتها في مصنع هضيم بالسعودية" width="1024" height="1024" loading="lazy" /><figcaption><h3>قيمة تمتد بعد الحصاد</h3><p>خطوط تجهيز وتعبئة التمور في مصنع هضيم بالمملكة.</p><PhotoCredit file="مصنع-هضيم-.jpg" /></figcaption></figure>
    </div>
  </section>;
}

function PhotoCredit({ file }: { file: string }) {
  return <small className="saudi-photo-credit">تصوير: سليمان الجربوع · <a href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`} target="_blank" rel="noreferrer">ويكيميديا كومنز</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" lang="en">CC BY 4.0</a> · عرض مقتصّ</small>;
}
