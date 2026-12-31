import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api, runAction } from "@amal/ui";

export type OrganizationWorkspaceTab = "overview" | "members" | "work-orders" | "invoices";
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "تعذر إتمام العملية. حاول مجدداً.";
}

type Organization = { id:string; name:string; slug:string; status:string; role:string };
type Member = { user_id:string; display_name:string; role:string; status:string; created_at:number };
type WorkOrder = { id:string; reference:string; title:string; description:string; status:string; priority:string; due_at:number|null; created_at:number };
type Invoice = { id:string; invoice_number:string; status:string; currency:"DZD"|"EUR"|"USD"; subtotal_minor:number; tax_minor:number; total_minor:number; due_at:number|null; issued_at:number|null; created_at:number };

export function formatOrganizationMoney(amountMinor:number,currency:string):string {
  try {
    return new Intl.NumberFormat("ar-DZ",{style:"currency",currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(amountMinor/100);
  } catch {
    return `${(amountMinor/100).toFixed(2)} ${currency}`;
  }
}

export function useOrganizationWorkspace() {
  const workspaceRequestRef=useRef(0);
  const organizationsRequestRef=useRef(0);
  const operationVersionRef=useRef(0);
  const mountedRef=useRef(false);
  const [organizations,setOrganizations]=useState<Organization[]>([]);
  const [selectedId,setSelectedId]=useState("");
  const [members,setMembers]=useState<Member[]>([]);
  const [workOrders,setWorkOrders]=useState<WorkOrder[]>([]);
  const [invoices,setInvoices]=useState<Invoice[]>([]);
  const [tab,setTab]=useState<OrganizationWorkspaceTab>("overview");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [showCreateForm,setShowCreateForm]=useState(false);
  const [organizationName,setOrganizationName]=useState("");
  const [organizationSlug,setOrganizationSlug]=useState("");
  const [memberEmail,setMemberEmail]=useState("");
  const [memberRole,setMemberRole]=useState("member");
  const [workTitle,setWorkTitle]=useState("");
  const [workDescription,setWorkDescription]=useState("");
  const [workPriority,setWorkPriority]=useState("normal");
  const [invoiceDescription,setInvoiceDescription]=useState("");
  const [invoiceAmount,setInvoiceAmount]=useState("");
  const [invoiceCurrency,setInvoiceCurrency]=useState<"DZD"|"EUR"|"USD">("DZD");

  const selected=useMemo(()=>organizations.find(item=>item.id===selectedId)??null,[organizations,selectedId]);

  const refreshOrganizations=useCallback(async (preferredId?:string,shouldApply:()=>boolean=()=>true) => {
    const requestId=++organizationsRequestRef.current;
    const result=await api<{items:Organization[]}>("/api/v1/organizations");
    if(!mountedRef.current||requestId!==organizationsRequestRef.current||!shouldApply())return [];
    const items=result.items??[];
    setOrganizations(items);
    setSelectedId(current=>{
      if(!shouldApply())return current;
      if(preferredId&&items.some(item=>item.id===preferredId))return preferredId;
      if(current&&items.some(item=>item.id===current))return current;
      return items[0]?.id??"";
    });
    return items;
  },[]);

  const refreshWorkspace=useCallback(async (organizationId:string) => {
    const requestId=++workspaceRequestRef.current;
    const base=`/api/v1/organizations/${encodeURIComponent(organizationId)}`;
    const [memberResult,workResult,invoiceResult]=await Promise.all([
      api<{items:Member[]}>(`${base}/members`),
      api<{items:WorkOrder[]}>(`${base}/work-orders`),
      api<{items:Invoice[]}>(`${base}/invoices`),
    ]);
    if(!mountedRef.current||requestId!==workspaceRequestRef.current)return;
    setMembers(memberResult.items??[]);
    setWorkOrders(workResult.items??[]);
    setInvoices(invoiceResult.items??[]);
  },[]);

  useEffect(()=>{
    mountedRef.current=true;
    let active=true;
    setLoading(true);
    void refreshOrganizations().catch(cause=>{if(active)setError(errorMessage(cause));})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;mountedRef.current=false;organizationsRequestRef.current+=1;workspaceRequestRef.current+=1;operationVersionRef.current+=1;};
  },[refreshOrganizations]);

  useEffect(()=>{
    if(!selectedId){
      workspaceRequestRef.current+=1;
      setMembers([]);setWorkOrders([]);setInvoices([]);
      return;
    }
    let active=true;
    const operationVersion=++operationVersionRef.current;
    setLoading(true);
    setError("");
    void refreshWorkspace(selectedId).catch(cause=>{if(active)setError(errorMessage(cause));})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{
      active=false;
      workspaceRequestRef.current+=1;
      operationVersionRef.current+=1;
      if(mountedRef.current)setBusy(false);
    };
  },[selectedId,refreshWorkspace]);

  async function perform<T>(action:()=>Promise<T>,successMessage:string,onSuccess?:(result:T,isCurrent:()=>boolean)=>void|Promise<void>) {
    if(!mountedRef.current)return;
    const operationVersion=operationVersionRef.current;
    const isCurrent=()=>mountedRef.current&&operationVersion===operationVersionRef.current;
    setNotice("");
    await runAction(action, {
      fallbackError: "تعذر إتمام العملية. حاول مجدداً.",
      setBusy,
      setError,
      shouldUpdate: isCurrent,
      onSuccess: async result => {
        if(!isCurrent())return;
        await onSuccess?.(result,isCurrent);
        if(isCurrent())setNotice(successMessage);
      },
    });
  }

  async function createOrganization(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await perform(
      ()=>api<{id:string}>("/api/v1/organizations",{method:"POST",body:JSON.stringify({name:organizationName.trim(),slug:organizationSlug.trim().toLowerCase()})}),
      "تم إنشاء المؤسسة.",
      async (result,isCurrent)=>{
        if(!isCurrent())return;
        setOrganizationName("");setOrganizationSlug("");setShowCreateForm(false);
        await refreshOrganizations(result.id,isCurrent);
      },
    );
  }

  async function addMember(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!selected)return;
    await perform(async()=>{
      await api(`/api/v1/organizations/${selected.id}/members`,{method:"POST",body:JSON.stringify({email:memberEmail.trim(),role:memberRole})});
      await refreshWorkspace(selected.id);
    },"تمت إضافة العضو.",()=>{
      setMemberEmail("");setMemberRole("member");
    });
  }

  async function createWorkOrder(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!selected)return;
    await perform(async()=>{
      await api(`/api/v1/organizations/${selected.id}/work-orders`,{method:"POST",body:JSON.stringify({title:workTitle.trim(),description:workDescription.trim(),priority:workPriority})});
      await refreshWorkspace(selected.id);
    },"تم إنشاء أمر العمل.",()=>{
      setWorkTitle("");setWorkDescription("");setWorkPriority("normal");
    });
  }

  async function createInvoice(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!selected)return;
    const amount=Number(invoiceAmount);
    if(!Number.isFinite(amount)||amount<=0){setError("أدخل مبلغاً صحيحاً أكبر من صفر.");return;}
    await perform(async()=>{
      await api(`/api/v1/organizations/${selected.id}/invoices`,{method:"POST",body:JSON.stringify({
        currency:invoiceCurrency,taxBasisPoints:0,
        lines:[{description:invoiceDescription.trim(),quantityMilli:1000,unitPriceMinor:Math.round(amount*100)}],
      })});
      await refreshWorkspace(selected.id);
    },"تم إنشاء مسودة الفاتورة.",()=>{
      setInvoiceDescription("");setInvoiceAmount("");
    });
  }

  async function updateWorkOrderStatus(order:WorkOrder,status:string) {
    if(!selected)return;
    await perform(async()=>{
      await api(`/api/v1/organizations/${selected.id}/work-orders/${order.id}`,{method:"PATCH",body:JSON.stringify({status})});
      await refreshWorkspace(selected.id);
    },"تم تحديث حالة أمر العمل.");
  }

  async function updateInvoiceStatus(invoice:Invoice,status:"issued"|"void") {
    if(!selected)return;
    await perform(async()=>{
      await api(`/api/v1/organizations/${selected.id}/invoices/${invoice.id}/status`,{method:"PATCH",body:JSON.stringify({status})});
      await refreshWorkspace(selected.id);
    },status==="issued"?"تم إصدار الفاتورة.":"تم إلغاء الفاتورة.");
  }

  return {
    organizations,selectedId,setSelectedId,members,workOrders,invoices,tab,setTab,loading,busy,error,notice,
    showCreateForm,setShowCreateForm,organizationName,setOrganizationName,organizationSlug,setOrganizationSlug,
    memberEmail,setMemberEmail,memberRole,setMemberRole,workTitle,setWorkTitle,workDescription,setWorkDescription,
    workPriority,setWorkPriority,invoiceDescription,setInvoiceDescription,invoiceAmount,setInvoiceAmount,
    invoiceCurrency,setInvoiceCurrency,selected,createOrganization,addMember,createWorkOrder,createInvoice,
    updateWorkOrderStatus,updateInvoiceStatus,
  };
}
