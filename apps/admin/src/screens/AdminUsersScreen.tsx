import type { AdminUser } from "../types";

type Props = {
  className: string;
  users: AdminUser[];
  busy: boolean;
  isSuperAdmin: boolean;
  onSetUserStatus: (id: string, status: "active" | "suspended") => void;
  onSetUserRoles: (id: string, roles: string[]) => void;
};

export default function AdminUsersScreen({ className, users, busy, isSuperAdmin, onSetUserStatus, onSetUserRoles }: Props) {
  return <section id="users" className={className}><div className="section-head"><div><h2>إدارة الحسابات</h2><p className="muted">عرض الحسابات وتعليق الحسابات أو إعادة تفعيل الحسابات الموثقة. إدارة الحسابات متاحة للمالك الأعلى فقط.</p></div><strong className="count">{users.length}</strong></div>{isSuperAdmin?users.map(user=><article className="notification-item" key={user.id}><div><b>{user.display_name}</b><p>{user.phone}{user.email?" · "+user.email:""} · الأدوار: {user.roles||"—"}</p><small>الحالة: {user.status} · {user.id}</small></div>{!user.roles.split(",").includes("super_admin")&&<div className="case-actions">{user.status!=="pending_verification"&&<button type="button" className={user.status==="active"?"danger":"primary"} disabled={busy} onClick={()=>onSetUserStatus(user.id,user.status==="active"?"suspended":"active")>{user.status==="active"?"تعليق الحساب":"إعادة التفعيل"}</button>}{["customer","artisan","admin"].map(role=><button type="button" key={role} className={user.roles.split(",").includes(role)?"primary":"ghost"} disabled={busy||user.status!=="active"||(user.roles.split(",").filter(Boolean).length===1&&user.roles.split(",").includes(role))} onClick={()=>{const current=user.roles.split(",").filter(Boolean);const roles=current.includes(role)?current.filter(value=>value!==role):[...current,role];onSetUserRoles(user.id,roles);}}>{role==="customer"?"زبون":role==="artisan"?"حرفي":"مشرف"}</button>)}</div>}</article>):<p className="muted">هذه الإدارة محجوزة للمالك الأعلى.</p>}{session.user.roles.includes("super_admin")&&!users.length&&<p className="muted">لا توجد حسابات للعرض أو تعذر تحميلها.</p>}</section>;
}
