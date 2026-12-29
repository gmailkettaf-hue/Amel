import { formatOrganizationMoney } from "./useOrganizationWorkspace";
import type { useOrganizationWorkspace } from "./useOrganizationWorkspace";

type Workspace = ReturnType<typeof useOrganizationWorkspace>;

export const roleLabels:Record<string,string>={owner:"مالك المؤسسة",admin:"مدير",manager:"مسير",member:"عضو",auditor:"مدقق"};
export const statusLabels:Record<string,string>={active:"نشط",suspended:"موقوف",open:"مفتوح",in_progress:"قيد التنفيذ",completed:"مكتمل",cancelled:"ملغى",draft:"مسودة",issued:"صادرة",void:"ملغاة"};
const priorityLabels:Record<string,string>={low:"منخفضة",normal:"عادية",high:"مرتفعة",urgent:"عاجلة"};

export function OrganizationMembersPanel({workspace}:{workspace:Workspace}) {
  const {selected,members,memberEmail,setMemberEmail,memberRole,setMemberRole,busy,addMember}=workspace;
  if(!selected)return null;
  return (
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
  );
}

export function OrganizationWorkOrdersPanel({workspace}:{workspace:Workspace}) {
  const {selected,workOrders,workTitle,setWorkTitle,workDescription,setWorkDescription,workPriority,setWorkPriority,busy,createWorkOrder,updateWorkOrderStatus}=workspace;
  if(!selected)return null;
  return (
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
  );
}

export function OrganizationInvoicesPanel({workspace}:{workspace:Workspace}) {
  const {selected,invoices,invoiceDescription,setInvoiceDescription,invoiceAmount,setInvoiceAmount,invoiceCurrency,setInvoiceCurrency,busy,createInvoice,updateInvoiceStatus}=workspace;
  if(!selected)return null;
  const money = formatOrganizationMoney;
  return (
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
  );
}
