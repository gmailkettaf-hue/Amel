import type { CustomerDashboardState } from "../useCustomerDashboard";
import CustomerArtisanCard from "../components/CustomerArtisanCard";

type Props = { dashboard: CustomerDashboardState };

export default function CustomerExploreSection({ dashboard }: Props) {
  const { view, categories, items, query, commune, searchCategoryId, directoryCategoryId, hasSearched, busy, setItems, setQuery, setCommune, setSearchCategoryId, setDirectoryCategoryId, setHasSearched, search, searchByCategory, categoryPhotoPosition, isCustomer, favoriteArtisanIds, toggleFavorite } = dashboard;
  return (
  <section className={"section category-directory "+(view==="explore"?"":"app-view-hidden")}>
   {!directoryCategoryId?<>
    <div className="section-head"><div><span className="eyebrow">دليل الحرفيين</span><h2>اختر التخصص</h2><p className="muted">اختر المجال الذي تبحث عنه لعرض الحرفيين المتخصصين فيه.</p></div></div>
    <div className="category-grid">{categories.map((category,index)=><button type="button" className="category-tile" key={category.id} onClick={()=>{setDirectoryCategoryId(category.id);void searchByCategory(category.id);}}><span className="category-tile-photo" role="img" aria-label={`صورة تمثل تخصص ${category.nameAr}`} style={{backgroundPosition:categoryPhotoPosition(category.nameAr,index)}}/><span className="category-tile-copy"><strong>{category.nameAr}</strong><small>استكشف الحرفيين في هذا التخصص</small></span><span className="category-tile-arrow" aria-hidden="true">←</span></button>)}</div>
    {!categories.length&&<div className="empty"><b>جارٍ تحميل التخصصات أو لا توجد تخصصات مفعّلة.</b></div>}
    <div className="directory-search">
     <div className="section-head"><div><span className="eyebrow">بحث مباشر</span><h2>ابحث عن حرفي</h2></div></div>
     <form className="searchbar" onSubmit={search}><input aria-label="الخدمة أو اسم الحرفي" placeholder="ما الخدمة التي تحتاجها؟" value={query} onChange={e=>setQuery(e.target.value)}/><input aria-label="البلدية" placeholder="البلدية" value={commune} onChange={e=>setCommune(e.target.value)}/><select aria-label="التخصص" value={searchCategoryId} onChange={e=>setSearchCategoryId(e.target.value)}><option value="">كل التخصصات</option>{categories.map(c=><option key={c.id} value={c.id}>{c.nameAr}</option>)}</select><button type="submit" disabled={busy}>{busy?"جارٍ البحث…":"بحث"}</button></form>
     {hasSearched&&<><p className="result-count">عدد النتائج: {items.length}</p><div className="results">{items.map(item => <CustomerArtisanCard key={item.offering_id} artisan={item} isCustomer={isCustomer} isFavorite={favoriteArtisanIds.includes(item.user_id)} busy={busy} onToggleFavorite={id => void toggleFavorite(id)} />)}</div>{!items.length&&<div className="empty"><b>لا توجد نتائج مطابقة</b></div>}</>}
    </div>
   </>:<>
    <div className="section-head category-results-head"><div><span className="eyebrow">التخصص المختار</span><h2>{categories.find(c=>c.id===searchCategoryId)?.nameAr??"الحرفيون"}</h2><p className="muted">الحرفيون المتخصصون في هذا المجال.</p></div><button type="button" className="ghost" onClick={()=>{setDirectoryCategoryId("");setSearchCategoryId("");setItems([]);setHasSearched(false);setQuery("");setCommune("");}}>العودة إلى التخصصات</button></div>
    <form className="searchbar" onSubmit={search}><input aria-label="اسم الحرفي أو الخدمة" placeholder="ابحث باسم الحرفي أو الخدمة" value={query} onChange={e=>setQuery(e.target.value)}/><input aria-label="البلدية" placeholder="تصفية حسب البلدية" value={commune} onChange={e=>setCommune(e.target.value)}/><button type="submit" disabled={busy}>{busy?"جارٍ البحث…":"بحث"}</button></form>
    {hasSearched&&<p className="result-count" aria-live="polite">عدد النتائج: {items.length}</p>}
    <div className="results">{items.map(item => <CustomerArtisanCard key={item.offering_id} artisan={item} isCustomer={isCustomer} isFavorite={favoriteArtisanIds.includes(item.user_id)} busy={busy} onToggleFavorite={id => void toggleFavorite(id)} />)}</div>
    {hasSearched&&!items.length&&<div className="empty"><b>لا يوجد حرفيون في هذا التخصص حالياً</b><p>يمكنك العودة إلى التخصصات واختيار مجال آخر.</p></div>}
   </>}
  </section>
  );
}
