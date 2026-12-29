import { useOrganizationWorkspace, type OrganizationWorkspaceTab } from "./useOrganizationWorkspace";
import { OrganizationInvoicesPanel, OrganizationMembersPanel, OrganizationWorkOrdersPanel, roleLabels, statusLabels } from "./OrganizationWorkspacePanels";


export default function OrganizationWorkspace() {
  const workspace = useOrganizationWorkspace();
  const {
    organizations,selectedId,setSelectedId,members,workOrders,invoices,tab,setTab,loading,busy,error,notice,
    showCreateForm,setShowCreateForm,organizationName,setOrganizationName,organizationSlug,setOrganizationSlug,
    memberEmail,setMemberEmail,memberRole,setMemberRole,workTitle,setWorkTitle,workDescription,setWorkDescription,
    workPriority,setWorkPriority,invoiceDescription,setInvoiceDescription,invoiceAmount,setInvoiceAmount,
    invoiceCurrency,setInvoiceCurrency,selected,createOrganization,addMember,createWorkOrder,createInvoice,
    updateWorkOrderStatus,updateInvoiceStatus,
  } = workspace;


    <main className="org-workspace" dir="rtl">
      <header className="org-header">
        <div>
          <span className="org-eyebrow">AMAL · ENTERPRISE WORKSPACE</span>
          <h1>مساحة المؤسسات</h1>
          <p>إدارة فرق العمل والمهام والفواتير ضمن صلاحيات كل مؤسسة.</p>
        </div>
        <span className="org-mark" aria-hidden="true">▦</span>
      </header>

      {error?<p className="org-alert" role="alert">{error}</p>:null}
      {notice?<p className="org-notice" role="status">{notice}</p>:null}

      {loading&&!organizations.length? <div className="org-loading" role="status">جارٍ تحميل المؤسسات…</div> : null}

      {!loading&&(!organizations.length||showCreateForm)?(
        <section className="org-empty">
          <span className="org-section-label">مساحة عمل جديدة</span>
          <h2>ابدأ بإنشاء مؤسستك</h2>
          <p>أنشئ مساحة مستقلة لإدارة الأعضاء وأوامر العمل والفواتير. صلاحيات كل عضو تُحدد من الخادم.</p>
          <form className="org-form org-create-form" onSubmit={createOrganization}>
            <label>اسم المؤسسة<input required minLength={2} maxLength={120} value={organizationName} onChange={e=>setOrganizationName(e.target.value)} placeholder="مثال: مؤسسة البناء الحديث" /></label>
            <label>المعرّف المختصر<input required minLength={3} maxLength={50} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={organizationSlug} onChange={e=>setOrganizationSlug(e.target.value.toLowerCase())} placeholder="modern-builders" dir="ltr" /></label>
            <div className="org-create-actions"><button className="org-primary" type="submit" disabled={busy}>{busy?"جارٍ الإنشاء…":"إنشاء المؤسسة"}</button>{organizations.length>0?<button className="org-secondary" type="button" onClick={()=>setShowCreateForm(false)}>إلغاء</button>:null}</div>
          </form>
        </section>
      ):null}

      {organizations.length>0?(
        <>
          <section className="org-selector">
            <label htmlFor="org-select">المؤسسة الحالية</label>
            <select id="org-select" value={selectedId} onChange={e=>setSelectedId(e.target.value)}>
              {organizations.map(item=><option value={item.id} key={item.id}>{item.name} · {roleLabels[item.role]??item.role}</option>)}
            </select>
            <span className="org-status"><i /> {selected?statusLabels[selected.status]??selected.status:""}</span>
            <button className="org-secondary org-add-organization" type="button" onClick={()=>setShowCreateForm(value=>!value)}>{showCreateForm?"إخفاء النموذج":"إنشاء مؤسسة"}</button>
          </section>

          {selected?(
            <>
              <section className="org-summary">
                <div><span className="org-section-label">مساحة المؤسسة</span><h2>{selected.name}</h2><p dir="ltr">{selected.slug}</p></div>
                <div className="org-role-chip">{roleLabels[selected.role]??selected.role}</div>
              </section>
              <nav className="org-tabs" aria-label="أقسام المؤسسة">
                {([{id:"overview",label:"نظرة عامة"},{id:"members",label:"الأعضاء"},{id:"work-orders",label:"أوامر العمل"},{id:"invoices",label:"الفواتير"}] as Array<{id:OrganizationWorkspaceTab;label:string}>).map(item=>
                  <button key={item.id} type="button" className={tab===item.id?"active":""} onClick={()=>setTab(item.id)}>{item.label}</button>
                )}
              </nav>

              {loading?<div className="org-loading" role="status">جارٍ تحديث بيانات المؤسسة…</div>:null}

              {tab==="overview"?(
                <section className="org-metrics">
                  <article><span>الأعضاء النشطون</span><strong>{members.filter(m=>m.status==="active").length}</strong></article>
                  <article><span>أوامر العمل المفتوحة</span><strong>{workOrders.filter(w=>w.status==="open"||w.status==="in_progress").length}</strong></article>
                  <article><span>الفواتير المسودة</span><strong>{invoices.filter(i=>i.status==="draft").length}</strong></article>
                  <article><span>الفواتير الصادرة</span><strong>{invoices.filter(i=>i.status==="issued").length}</strong></article>
                </section>
              ):null}

              {tab==="members"?<OrganizationMembersPanel workspace={workspace} />:null}
              {tab==="work-orders"?<OrganizationWorkOrdersPanel workspace={workspace} />:null}
              {tab==="invoices"?<OrganizationInvoicesPanel workspace={workspace} />:null}
            </>
          ):null}
        </>
      ):null}
    </main>
  );
}
