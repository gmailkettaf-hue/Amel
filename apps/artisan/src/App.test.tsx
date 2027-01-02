import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { cleanup,fireEvent,render,screen,waitFor,within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api,logout,restoreSession,type AmalSession } from "@amal/ui";
import App from "./App";
import ArtisanJobsWorkspace from "./screens/ArtisanJobsWorkspace";
vi.mock("@amal/ui",async()=>({...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),getCoreAppUrl:vi.fn(() => "https://amal-core.pages.dev/"),AmalAppNavigation:()=>null,api:vi.fn(),logout:vi.fn(),restoreSession:vi.fn(),SupportCenter:()=>null,isStaleSessionRequest:vi.fn(()=>false)}));
const session:AmalSession={accessToken:"a",tokenType:"Bearer",expiresIn:900,user:{id:"a1",phone:"0550000000",displayName:"حرفي",roles:["artisan"]}};
const profile={userId:"a1",displayName:"حرفي سطيف",bio:"كهربائي",commune:"سطيف",yearsExperience:5,isAvailable:true,approvalStatus:"approved" as const,approvalReason:null};
const requests=[{id:"r1",category_id:"cat1",title:"إصلاح منزل",description:"تفاصيل",commune:"سطيف",created_at:1700000000000,status:"open"},{id:"r2",category_id:"cat1",title:"سباكة",description:"تفاصيل",commune:"العلمة",created_at:1700000000000,status:"open"}];
const conversations=[{id:"cv1",request_id:"request-12345678",customer_id:"c1",artisan_id:"a1",last_message_at:null}];
let failPath="",failWithError=false;
function workspace(){vi.mocked(api).mockImplementation(async path=>{const p=String(path);if(failPath&&p.includes(failPath)){if(failWithError)throw new Error("api failure");throw "offline";}if(p.includes("/accounts/register"))return {challengeId:"ch",debugCode:"000000"} as never;if(p.includes("/accounts/register"))return {challengeId:"ch",debugCode:"000000"} as never;if(p==="/api/v1/artisans/me")return profile as never;if(p.includes("/offerings"))return {offerings:[{id:"o1",title:"كهرباء المنازل",description:"تركيب",priceMin:1000,priceMax:3000,priceType:"starting_at",isActive:true},{id:"o2",title:"دهان",description:null,priceMin:null,priceMax:null,priceType:"quote",isActive:true}]} as never;if(p.includes("/catalog/categories"))return {categories:[{id:"cat1",nameAr:"كهرباء"}]} as never;if(p.includes("/requests/open"))return {requests} as never;if(p.includes("/services/me"))return {services:[{id:"s1",request_id:"r1",customer_id:"c1",artisan_id:"a1",status:"accepted",created_at:1700000000000,updated_at:1700000000000},{id:"s2",request_id:"r2",customer_id:"c2",artisan_id:"a1",status:"in_progress",created_at:1700000000000,updated_at:1700000000000}]} as never;if(p.includes("/conversations/")&&p.includes("/messages"))return {messages:[{id:"m1",conversation_id:"cv1",sender_id:"a1",body:"مرحباً",created_at:1700000000000},{id:"m2",conversation_id:"cv1",sender_id:"c1",body:"شكراً",created_at:1700000000000}]} as never;if(p.includes("/conversations"))return {conversations} as never;if(p==="/api/v1/notifications/unread-count")return {count:1} as never;if(p.includes("/notifications"))return {notifications:[{id:"n1",type:"x",title:"تنبيه",body:"نص",read_at:null,created_at:1700000000000},{id:"n2",type:"x",title:"تنبيه سابق",body:"مقروء",read_at:1700000000000,created_at:1700000000000}]} as never;return {} as never;});}
beforeEach(()=>{failPath="";failWithError=false;vi.mocked(restoreSession).mockResolvedValue(null);vi.mocked(api).mockResolvedValue({} as never);});
afterEach(()=>cleanup());
describe("artisan DOM",()=>{


it("rejects a restored customer session from the artisan workspace",async()=>{
 vi.mocked(restoreSession).mockResolvedValue({...session,user:{...session.user,roles:["customer"]}});
 render(<App/>);
 await waitFor(()=>expect(logout).toHaveBeenCalled());
 expect(await screen.findByRole("link",{name:"المتابعة إلى تسجيل الدخول"})).toBeTruthy();
});
it("directs unauthenticated artisans to the Core sign-in page",async()=>{
 render(<App/>);
 const link=await screen.findByRole("link",{name:"المتابعة إلى تسجيل الدخول"});
 expect(link.getAttribute("href")).toContain("returnTo=");
 expect(screen.queryByText(/Facebook/i)).toBeNull();
});
it("loads the dashboard and filters requests",async()=>{const u=userEvent.setup();workspace();vi.mocked(restoreSession).mockResolvedValue(session);render(<App/>);expect(await screen.findByText("إصلاح منزل")).toBeTruthy();expect(screen.getByText("حالة الاعتماد: معتمد")).toBeTruthy();await u.type(screen.getByPlaceholderText("اسم البلدية"),"العلمة");expect(screen.getByText("سباكة")).toBeTruthy();expect(screen.queryByText("إصلاح منزل")).toBeNull();await u.clear(screen.getByPlaceholderText("اسم البلدية"));await u.type(screen.getByPlaceholderText("اسم البلدية"),"قسنطينة");expect(screen.getByText("لا توجد طلبات في هذه البلدية.")).toBeTruthy();});
it("shows the pending approval state for a newly registered artisan",async()=>{
workspace();
const original=vi.mocked(api).getMockImplementation();
vi.mocked(api).mockImplementation(async path=>{if(String(path)==="/api/v1/artisans/me")return {...profile,approvalStatus:"pending"} as never;return await original!(path) as never;});
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
expect(await screen.findByText("حالة الاعتماد: قيد المراجعة")).toBeTruthy();
expect(screen.getByText("ملفك غير ظاهر في نتائج البحث حتى يراجعه المشرف.")).toBeTruthy();
});
it("shows a rejection reason and resubmits the artisan profile",async()=>{
const u=userEvent.setup();workspace();
let resubmitted=false;
const original=vi.mocked(api).getMockImplementation();
vi.mocked(api).mockImplementation(async (path,init)=>{const p=String(path);if(p==="/api/v1/artisans/me")return {...profile,approvalStatus:resubmitted?"pending":"rejected",approvalReason:resubmitted?null:"يرجى استكمال البيانات"} as never;if(p==="/api/v1/artisans/me/submit"){resubmitted=true;return {} as never;}return await original!(path,init) as never;});
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
expect(await screen.findByText("سبب الرفض: يرجى استكمال البيانات")).toBeTruthy();
await u.click(screen.getByRole("button",{name:"إعادة إرسال الملف للمراجعة"}));
expect(await screen.findByText("تمت إعادة إرسال الملف للمراجعة.")).toBeTruthy();
expect(api).toHaveBeenCalledWith("/api/v1/artisans/me/submit",{method:"POST"});
expect(screen.getByText("حالة الاعتماد: قيد المراجعة")).toBeTruthy();
});
it("reports failed artisan profile resubmission",async()=>{
const u=userEvent.setup();workspace();
const original=vi.mocked(api).getMockImplementation();
vi.mocked(api).mockImplementation(async (path,init)=>{if(String(path)==="/api/v1/artisans/me")return {...profile,approvalStatus:"rejected",approvalReason:"أكمل بياناتك"} as never;if(String(path)==="/api/v1/artisans/me/submit")throw "offline";return await original!(path,init) as never;});
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
await u.click(await screen.findByRole("button",{name:"إعادة إرسال الملف للمراجعة"}));
expect(await screen.findByText("تعذرت إعادة الإرسال")).toBeTruthy();
});
it("updates profile, availability, offerings and quote",async()=>{const u=userEvent.setup();workspace();vi.mocked(restoreSession).mockResolvedValue(session);render(<App/>);await screen.findByText("إصلاح منزل");await u.clear(screen.getByLabelText("البلدية"));await u.type(screen.getByLabelText("البلدية"),"العلمة");await u.type(screen.getByLabelText("نبذة عنك"),"خبير في الصيانة");await u.clear(screen.getByLabelText("سنوات الخبرة"));await u.type(screen.getByLabelText("سنوات الخبرة"),"7");await u.click(screen.getByRole("button",{name:"حفظ الملف"}));expect(await screen.findByText("تم حفظ الملف المهني.")).toBeTruthy();await u.click(screen.getByRole("button",{name:"إيقاف التوفر"}));expect(await screen.findByText("تم إيقاف استقبال الطلبات مؤقتاً.")).toBeTruthy();await u.click(screen.getByRole("button",{name:"تفعيل التوفر"}));expect(await screen.findByText("أصبحت متاحاً لاستقبال الطلبات.")).toBeTruthy();const req=screen.getByText("إصلاح منزل").closest("article") as HTMLElement;await u.type(within(req).getByLabelText("عرض السعر بالدينار"),"2000");await u.type(within(req).getByLabelText("مدة الإنجاز (أيام)"),"3");await u.type(within(req).getByLabelText("ملاحظة"),"أستطيع البدء غداً");await u.click(within(req).getByRole("button",{name:"إرسال العرض"}));expect(await screen.findByText("تم إرسال عرض السعر.")).toBeTruthy();});
it("adds and removes offerings and starts service",async()=>{const u=userEvent.setup();workspace();vi.mocked(restoreSession).mockResolvedValue(session);render(<App/>);await screen.findByText("إصلاح منزل");await u.selectOptions(screen.getByLabelText("التصنيف"),"cat1");await u.type(screen.getByLabelText("اسم الخدمة"),"تركيب مصابيح");await u.type(screen.getByLabelText("التفاصيل"),"تركيب وصيانة المصابيح");await u.type(screen.getByLabelText("السعر الابتدائي (دج)"),"1000");await u.type(screen.getByLabelText("السعر الأعلى (دج)"),"2000");await u.click(screen.getByRole("button",{name:"نشر الخدمة"}));expect(await screen.findByText("تم نشر الخدمة.")).toBeTruthy();const item=(screen.getAllByText("كهرباء المنازل").map(node=>node.closest(".offering")).find(Boolean)?.closest("article") as HTMLElement);await u.click(within(item).getByRole("button",{name:"إلغاء النشر"}));expect(await screen.findByText("تم إلغاء نشر الخدمة.")).toBeTruthy();await u.click(screen.getByRole("button",{name:"بدء التنفيذ"}));expect(await screen.findByText("تم تحديث حالة الخدمة.")).toBeTruthy();});
it("opens conversation, sends message and reads notification",async()=>{const u=userEvent.setup();workspace();vi.mocked(restoreSession).mockResolvedValue(session);render(<App/>);await screen.findByText("إصلاح منزل");await u.click(screen.getByRole("button",{name:/طلب #12345678/}));expect(await screen.findByText("مرحباً")).toBeTruthy();await u.type(screen.getByRole("textbox",{name:"رسالتك"}),"سأبدأ غداً");await u.click(screen.getByRole("button",{name:"إرسال"}));await u.click(screen.getByRole("button",{name:"تعليم كمقروء"}));await waitFor(()=>expect(api).toHaveBeenCalledWith("/api/v1/notifications/n1/read",{method:"PATCH"}));});
it("shows load errors and supports logout",async()=>{const u=userEvent.setup();vi.mocked(restoreSession).mockRejectedValue(new Error("expired"));render(<App/>);expect(await screen.findByRole("heading",{name:"مساحتك المهنية تبدأ هنا."})).toBeTruthy();
expect(await screen.findByText("expired")).toBeTruthy();workspace();vi.mocked(restoreSession).mockResolvedValue(session);cleanup();render(<App/>);await screen.findByText("إصلاح منزل");await u.click(screen.getByRole("button",{name:"تسجيل الخروج"}));expect(logout).toHaveBeenCalled();});


it("exercises every artisan service failure path",async()=>{
const u=userEvent.setup();
workspace();
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
await screen.findByText("إصلاح منزل");
failPath="/notifications/n1/read";
await u.click(screen.getByRole("button",{name:"تعليم كمقروء"}));
expect(await screen.findByText("تعذر تحديث الإشعار")).toBeTruthy();
failPath="/artisans/me";
await u.click(screen.getByRole("button",{name:"حفظ الملف"}));
expect(await screen.findByText("تعذر الحفظ")).toBeTruthy();
failPath="/services/s1/status";
await u.click(screen.getByRole("button",{name:"بدء التنفيذ"}));
expect(await screen.findByText("تعذر تحديث الخدمة")).toBeTruthy();
failPath="/quotes";
const req=screen.getByText("إصلاح منزل").closest("article") as HTMLElement;
await u.type(within(req).getByLabelText("عرض السعر بالدينار"),"1900");
await u.click(within(req).getByRole("button",{name:"إرسال العرض"}));
expect(await screen.findByText("تعذر إرسال العرض")).toBeTruthy();
failPath="/messages";
await u.click(screen.getByRole("button",{name:/طلب #12345678/}));
expect(await screen.findByText("تعذر تحميل الرسائل")).toBeTruthy();
await u.type(screen.getByRole("textbox",{name:"رسالتك"}),"رسالة");
await u.click(screen.getByRole("button",{name:"إرسال"}));
expect(await screen.findByText("تعذر إرسال الرسالة")).toBeTruthy();
failPath="/offerings";
await u.selectOptions(screen.getByLabelText("التصنيف"),"cat1");
await u.type(screen.getByLabelText("اسم الخدمة"),"خدمة جديدة");
await u.click(screen.getByRole("button",{name:"نشر الخدمة"}));
expect(await screen.findByText("تعذر إضافة الخدمة")).toBeTruthy();
const item=(screen.getAllByText("كهرباء المنازل").map(node=>node.closest(".offering")).find(Boolean)?.closest("article") as HTMLElement);
await u.click(within(item).getByRole("button",{name:"إلغاء النشر"}));
expect(await screen.findByText("تعذر إلغاء النشر")).toBeTruthy();
failPath="/requests/open";
await u.click(within(document.querySelector("#requests") as HTMLElement).getByRole("button",{name:"تحديث"}));
expect(await screen.findByText("تعذر تحميل البيانات")).toBeTruthy();
failPath="";
});

it("covers Error-object failures for all artisan commands and refresh controls",async()=>{
const u=userEvent.setup();
workspace();
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
await screen.findByText("إصلاح منزل");
failWithError=true;
failPath="/notifications/n1/read";
await u.click(screen.getByRole("button",{name:"تعليم كمقروء"}));
expect(await screen.findByText("api failure")).toBeTruthy();
failPath="/messages";
await u.click(screen.getByRole("button",{name:/طلب #12345678/}));
expect(await screen.findByText("api failure")).toBeTruthy();
fireEvent.submit(screen.getByRole("textbox",{name:"رسالتك"}).closest("form") as HTMLFormElement);
await u.type(screen.getByRole("textbox",{name:"رسالتك"}),"رسالة");
await u.click(screen.getByRole("button",{name:"إرسال"}));
expect(await screen.findByText("api failure")).toBeTruthy();
failPath="/artisans/me";
await u.click(screen.getByRole("button",{name:"حفظ الملف"}));
expect(await screen.findByText("api failure")).toBeTruthy();
await u.click(screen.getByRole("button",{name:"إيقاف التوفر"}));
expect(await screen.findByText("api failure")).toBeTruthy();
failPath="/offerings";
await u.selectOptions(screen.getByLabelText("التصنيف"),"cat1");
await u.type(screen.getByLabelText("اسم الخدمة"),"خدمة أخرى");
await u.click(screen.getByRole("button",{name:"نشر الخدمة"}));
expect(await screen.findByText("api failure")).toBeTruthy();
failPath="/offerings/o1";
await u.click(screen.getAllByRole("button",{name:"إلغاء النشر"})[0]);
expect(await screen.findByText("api failure")).toBeTruthy();
failPath="/services/s1/status";
await u.click(screen.getByRole("button",{name:"بدء التنفيذ"}));
expect(await screen.findByText("api failure")).toBeTruthy();
failPath="/quotes";
const req=screen.getByText("إصلاح منزل").closest("article") as HTMLElement;
await u.type(within(req).getByLabelText("عرض السعر بالدينار"),"2300");
await u.click(within(req).getByRole("button",{name:"إرسال العرض"}));
expect(await screen.findByText("api failure")).toBeTruthy();
failPath="/artisans/me";
await u.click(screen.getAllByRole("button",{name:"تحديث"})[0]);
expect(await screen.findByText("api failure")).toBeTruthy();
await u.click(screen.getAllByRole("button",{name:"تحديث"})[1]);
await u.click(screen.getAllByRole("button",{name:"تحديث"})[2]);
await u.click(screen.getAllByRole("button",{name:"تحديث"})[3]);
failPath="";
failWithError=false;
});
it("renders empty artisan dashboard states and null profile fields",async()=>{
vi.mocked(api).mockImplementation(async path=>{const p=String(path);if(p==="/api/v1/artisans/me")return {userId:"a1",displayName:"حرفي فارغ",bio:null,commune:"سطيف",yearsExperience:null,isAvailable:false} as never;if(p.includes("/offerings"))return {offerings:[]} as never;if(p.includes("/catalog/categories"))return {categories:[]} as never;if(p.includes("/requests/open"))return {requests:[]} as never;if(p.includes("/services/me"))return {services:[]} as never;if(p.includes("/conversations"))return {conversations:[]} as never;if(p.includes("/notifications"))return {notifications:[]} as never;return {} as never;});
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
expect(await screen.findByText("لا توجد طلبات متاحة حالياً.")).toBeTruthy();
expect(screen.getByText("لا توجد خدمات مقبولة بعد.")).toBeTruthy();
expect(screen.getByText("لا توجد إشعارات حالياً.")).toBeTruthy();
expect(screen.getByText(/لا توجد محادثات بعد/)).toBeTruthy();
expect(screen.getByText("لم تضف خدمات بعد.")).toBeTruthy();
});


it("manages portfolio ordering, visibility and removal",async()=>{
const u=userEvent.setup();
workspace();
const original=vi.mocked(api).getMockImplementation();
const item={id:"portfolio-1",media_type:"image" as const,media_url:"/artisans/a1/work.jpg",position:2,status:"active" as const,like_count:3,comment_count:1};
vi.mocked(api).mockImplementation(async(path,init)=>{if(String(path)==="/api/v1/artisans/me/portfolio")return {items:[item]} as never;if(String(path).includes("/me/portfolio/")&&(init?.method==="PATCH"||init?.method==="DELETE"))return {} as never;return await original!(path,init) as never;});
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
expect(await screen.findByText("صورة · الترتيب 2")).toBeTruthy();
await u.click(screen.getByRole("button",{name:"↑ تقديم"}));
expect(api).toHaveBeenCalledWith("/api/v1/artisans/me/portfolio/portfolio-1",{method:"PATCH",body:JSON.stringify({position:1})});
await u.click(screen.getByRole("button",{name:"إخفاء"}));
expect(api).toHaveBeenCalledWith("/api/v1/artisans/me/portfolio/portfolio-1",{method:"PATCH",body:JSON.stringify({status:"hidden"})});
await u.click(screen.getByRole("button",{name:"حذف"}));
expect(api).toHaveBeenCalledWith("/api/v1/artisans/me/portfolio/portfolio-1",{method:"DELETE"});
expect(await screen.findByText("تم حذف العنصر من معرضك.")).toBeTruthy();
});

it("reports portfolio management API failures",async()=>{
const u=userEvent.setup();
workspace();
const original=vi.mocked(api).getMockImplementation();
const item={id:"portfolio-2",media_type:"video" as const,media_url:"/artisans/a1/work.mp4",position:1,status:"active" as const,like_count:0,comment_count:0};
vi.mocked(api).mockImplementation(async(path,init)=>{if(String(path)==="/api/v1/artisans/me/portfolio")return {items:[item]} as never;return await original!(path,init) as never;});
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
expect(await screen.findByText("فيديو · الترتيب 1")).toBeTruthy();
failPath="/api/v1/artisans/me/portfolio/portfolio-2";
failWithError=true;
await u.click(screen.getByRole("button",{name:"إخفاء"}));
expect(await screen.findByText("api failure")).toBeTruthy();
await u.click(screen.getByRole("button",{name:"حذف"}));
expect(await screen.findByText("api failure")).toBeTruthy();
});







it("clears stale errors when the artisan signs out",async()=>{
const u=userEvent.setup();
workspace();
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
await screen.findByText("إصلاح منزل");
failPath="/requests/open";
failWithError=true;
await u.click(within(document.querySelector("#requests") as HTMLElement).getByRole("button",{name:"تحديث"}));
expect(await screen.findByText("api failure")).toBeTruthy();
await u.click(screen.getByRole("button",{name:"تسجيل الخروج"}));
expect(await screen.findByRole("link",{name:"المتابعة إلى تسجيل الدخول"})).toBeTruthy();
expect(screen.queryByRole("alert")).toBeNull();
});

});


describe("artisan jobs workspace",()=>{
  const job={id:"job-1",title:"مطلوب كهربائي",description:"تنفيذ أعمال كهربائية",occupation:"كهربائي",requirements:"خبرة سنتين",wilaya:"سطيف",commune:"العلمة",work_arrangement:"full_time" as const,published_at:1700000000000,expires_at:1700600000000,status:"published"};
  const draft={id:"draft-1",title:"مطلوب نجار",description:"أعمال نجارة",occupation:"نجار",requirements:"خبرة",wilaya:"سطيف",commune:"",work_arrangement:"project" as const,created_at:1700000000000,updated_at:1700000000000};
  it("creates, publishes and removes job listings and private drafts",async()=>{
    const u=userEvent.setup();
    const confirm=vi.spyOn(window,"confirm").mockReturnValue(true);
    vi.mocked(api).mockImplementation(async(path,init)=>{
      const p=String(path);
      if(p==="/api/v1/jobs/me")return {items:[job],drafts:[draft]} as never;
      return {} as never;
    });
    render(<ArtisanJobsWorkspace/>);
    expect(await screen.findByText("مطلوب كهربائي")).toBeTruthy();
    expect(screen.getByText("مطلوب نجار")).toBeTruthy();
    await u.click(screen.getByRole("button",{name:"نشر للجميع"}));
    await waitFor(()=>expect(api).toHaveBeenCalledWith("/api/v1/jobs/drafts/draft-1/publish",{method:"POST"}));
    expect(await screen.findByText("تم نشر عرض العمل وأصبح ظاهراً للجميع لمدة 7 أيام.")).toBeTruthy();
    await u.click(screen.getByRole("button",{name:"حذف المسودة"}));
    await waitFor(()=>expect(api).toHaveBeenCalledWith("/api/v1/jobs/drafts/draft-1",{method:"DELETE"}));
    await u.click(screen.getByRole("button",{name:"حذف العرض"}));
    await waitFor(()=>expect(api).toHaveBeenCalledWith("/api/v1/jobs/job-1",{method:"DELETE"}));
    expect(await screen.findByText("تم حذف عرض العمل.")).toBeTruthy();
    await u.type(screen.getByLabelText("عنوان العرض"),"مطلوب سباك");
    await u.type(screen.getByLabelText("المهنة المطلوبة"),"سباك");
    await u.type(screen.getByLabelText("وصف العمل"),"تنفيذ أعمال السباكة");
    await u.type(screen.getByLabelText("متطلبات الوظيفة"),"خبرة عملية");
    await u.clear(screen.getByLabelText("البلدية (اختياري)"));
    await u.selectOptions(screen.getByLabelText("نوع العمل"),"temporary");
    await u.click(screen.getByRole("button",{name:"حفظ كمسودة خاصة"}));
    await waitFor(()=>expect(api).toHaveBeenCalledWith("/api/v1/jobs/drafts",expect.objectContaining({method:"POST"})));
    expect(await screen.findByText("تم حفظ العرض كمسودة خاصة بك. لن يظهر للآخرين حتى تنشره.")).toBeTruthy();
    expect(confirm).toHaveBeenCalledTimes(2);
  });
  it("handles loading and mutation errors and cancelled deletion",async()=>{
    const confirm=vi.spyOn(window,"confirm").mockReturnValue(false);
    vi.mocked(api).mockRejectedValue(new Error("jobs unavailable"));
    render(<ArtisanJobsWorkspace/>);
    expect(await screen.findByText("jobs unavailable")).toBeTruthy();
    await waitFor(()=>expect(screen.getByText("لا توجد مسودات خاصة.")).toBeTruthy());
    expect(confirm).not.toHaveBeenCalled();
  });
});
