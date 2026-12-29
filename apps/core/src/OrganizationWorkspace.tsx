import { useOrganizationWorkspace, formatOrganizationMoney } from "./useOrganizationWorkspace";

const roleLabels:Record<string,string>={owner:"مالك المؤسسة",admin:"مدير",manager:"مسير",member:"عضو",auditor:"مدقق"};
const statusLabels:Record<string,string>={active:"نشط",suspended:"موقوف",open:"مفتوح",in_progress:"قيد التنفيذ",completed:"مكتمل",cancelled:"ملغى",draft:"مسودة",issued:"صادرة",void:"ملغاة"};
const priorityLabels:Record<string,string>={low:"منخفضة",normal:"عادية",high:"مرتفعة",urgent:"عاجلة"};

export default function OrganizationWorkspace() {
  const {
    organizations,selectedId,setSelectedId,members,workOrders,invoices,tab,setTab,loading,busy,error,notice,
    showCreateForm,setShowCreateForm,organizationName,setOrganizationName,organizationSlug,setOrganizationSlug,
    memberEmail,setMemberEmail,memberRole,setMemberRole,workTitle,setWorkTitle,workDescription,setWorkDescription,
    workPriority,setWorkPriority,invoiceDescription,setInvoiceDescription,invoiceAmount,setInvoiceAmount,
    invoiceCurrency,setInvoiceCurrency,selected,createOrganization,addMember,createWorkOrder,createInvoice,
    updateWorkOrderStatus,updateInvoiceStatus,
  } = useOrganizationWorkspace();
  const money = formatOrganizationMoney;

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
                {([{id:"overview",label:"نظرة عامة"},{id:"members",label:"الأعضاء"},{id:"work-orders",label:"أوامر العمل"},{id:"invoices",label:"الفواتير"}] as Array<{id:Tab;label:string}>).map(item=>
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

              {tab==="members"?(
                <section className="org-panel">
                  <div className="org-panel-heading"><div><span className="org-section-label">إدارة الفريق</span><h3>أعضاء المؤسسة</h3></div><span>{members.length} عضو</span></div>
                  {(selected.role==="owner"||selected.role==="admin")?(
                    <form className="org-inline-form" onSubmit={addMember}>
                      <label>البريد الإلكتروني<input type="email" required value={memberEmail} onChange={e=>setMemberEmail(e.target.value)} placeholder="member@example.com" dir="ltr" /></label>
                      <label>الدور<select value={memberRole} onChange={e=>setMemberRole(e.target.value)}><option value="member">عضو</option><option value="manager">مسير</option><option value="auditor">مدقق</option>{selected.role==="owner"?<option value="admin">مدير</option>:null}</select></label>
                      <button className="org-primary" type="submit" disabled={busy}>إضافة عضو</button>
                    </form>
                  ):null}
                  <div className="org-table-wrap"><table className="org-table"><thead><tr><th>العضو</th><th>الدور</th><th>الحالة</th></tr></thead><tbody>
                    {members.map(member=><tr key={member.user_id}><td>{member.display_name}</td><td>{roleLabels[member.role]??member.role}</td><td><span className={member.status==="active"?"org-pill":"org-pill muted"}>{statusLabels[member.status]??member.status}</span></td></tr>)}
                  </tbody></table></div>
                </section>
              ):null}

              {tab==="work-orders"?(
                <section className="org-panel">
                  <div className="org-panel-heading"><div><span className="org-section-label">التنفيذ والمتابعة</span><h3>أوامر العمل</h3></div><span>{workOrders.length} أمر</span></div>
                  {(selected.role==="owner"||selected.role==="admin"||selected.role==="manager")?(
                    <form className="org-form org-create-form" onSubmit={createWorkOrder}>
                      <label>عنوان المهمة<input required minLength={3} maxLength={180} value={workTitle} onChange={e=>setWorkTitle(e.target.value)} placeholder="مثال: تجهيز موقع العمل" /></label>
                      <label>الوصف<textarea maxLength={10000} rows={3} value={workDescription} onChange={e=>setWorkDescription(e.target.value)} placeholder="تفاصيل المهمة والمتطلبات" /></label>
                      <label>الأولوية<select value={workPriority} onChange={e=>setWorkPriority(e.target.value)}><option value="low">منخفضة</option><option value="normal">عادية</option><option value="high">مرتفعة</option><option value="urgent">عاجلة</option></select></label>
                      <button className="org-primary" type="submit" disabled={busy}>إنشاء أمر عمل</button>
                    </form>
                  ):null}
                  <div className="org-record-list">{workOrders.map(order=><article className="org-record" key={order.id}>
                    <div><div className="org-record-meta"><span dir="ltr">{order.reference}</span><span className={`org-priority priority-${order.priority}`}>{priorityLabels[order.priority]??order.priority}</span></div><h4>{order.title}</h4><p>{order.description||"لا يوجد وصف."}</p></div>
                    <div className="org-record-actions"><span className="org-pill">{statusLabels[order.status]??order.status}</span>
                      {(selected.role==="owner"||selected.role==="admin"||selected.role==="manager")&&order.status==="open"?<button type="button" disabled={busy} onClick={()=>void updateWorkOrderStatus(order,"in_progress")}>بدء التنفيذ</button>:null}
                      {(selected.role==="owner"||selected.role==="admin"||selected.role==="manager")&&order.status==="in_progress"?<button type="button" disabled={busy} onClick={()=>void updateWorkOrderStatus(order,"completed")}>إكمال</button>:null}
                    </div>
                  </article>)}</div>
                </section>
              ):null}

              {tab==="invoices"?(
                <section className="org-panel">
                  <div className="org-panel-heading"><div><span className="org-section-label">الإدارة المالية</span><h3>الفواتير</h3></div><span>{invoices.length} فاتورة</span></div>
                  {(selected.role==="owner"||selected.role==="admin")?(
                    <form className="org-inline-form invoice-form" onSubmit={createInvoice}>
                      <label>بيان الفاتورة<input required maxLength={240} value={invoiceDescription} onChange={e=>setInvoiceDescription(e.target.value)} placeholder="وصف الخدمة أو الأعمال" /></label>
                      <label>المبلغ<input required type="number" min="0.01" step="0.01" value={invoiceAmount} onChange={e=>setInvoiceAmount(e.target.value)} placeholder="0.00" dir="ltr" /></label>
                      <label>العملة<select value={invoiceCurrency} onChange={e=>setInvoiceCurrency(e.target.value as "DZD"|"EUR"|"USD")}><option value="DZD">DZD</option><option value="EUR">EUR</option><option value="USD">USD</option></select></label>
                      <button className="org-primary" type="submit" disabled={busy}>إنشاء مسودة</button>
                    </form>
                  ):null}
                  <div className="org-record-list">{invoices.map(invoice=><article className="org-record" key={invoice.id}>
                    <div><div className="org-record-meta"><span dir="ltr">{invoice.invoice_number}</span><span className="org-pill">{statusLabels[invoice.status]??invoice.status}</span></div><h4>{money(invoice.total_minor,invoice.currency)}</h4><p>المجموع قبل الضريبة: {money(invoice.subtotal_minor,invoice.currency)}</p></div>
                    <div className="org-record-actions">
                      {invoice.status==="draft"&&(selected.role==="owner"||selected.role==="admin")?<button type="button" disabled={busy} onClick={()=>void updateInvoiceStatus(invoice,"issued")}>إصدار</button>:null}
                      {invoice.status==="issued"&&(selected.role==="owner"||selected.role==="admin")?<button type="button" className="org-danger" disabled={busy} onClick={()=>void updateInvoiceStatus(invoice,"void")}>إلغاء</button>:null}
                    </div>
                  </article>)}</div>
                </section>
              ):null}
            </>
          ):null}
        </>
      ):null}
    </main>
  );
}
