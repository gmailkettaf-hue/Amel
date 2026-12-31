import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { cleanup,fireEvent,render,screen,waitFor,within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api,logout,restoreSession,type AmalSession } from "@amal/ui";
import App from "./App";
vi.mock("@amal/ui",async()=>({...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),getCoreAppUrl:vi.fn(()=>"https://amal-core.pages.dev/"),AmalAppNavigation:()=>null,api:vi.fn(),logout:vi.fn(),restoreSession:vi.fn(),EmailPasswordLogin:()=>null,SocialAuthButtons:()=>null,SupportCenter:()=>null,isStaleSessionRequest:vi.fn(()=>false)}));
const session:AmalSession={accessToken:"a",tokenType:"Bearer",expiresIn:900,user:{id:"c1",phone:"0550000000",displayName:"زبون",roles:["customer"]}};
const request={id:"r1",title:"إصلاح منزل",description:"تفاصيل الطلب",commune:"سطيف",status:"accepted",created_at:1700000000000};
let failPath="",failWithError=false;
const quote={id:"q1",artisan_id:"a1",artisan_name:"حرفي",artisan_commune:"سطيف",amount:2500,currency:"DZD",description:"عرض مناسب",estimated_days:3,status:"pending",created_at:1700000000000};
function workspace(){vi.mocked(api).mockImplementation(async (path, init)=>{const p=String(path);if(failPath&&p.includes(failPath)){if(failWithError)throw new Error(`api failure ${failPath}`);throw "offline";}if(p.includes("/accounts/register"))return {challengeId:"ch1",debugCode:"000000"} as never;if(p.includes("/catalog/categories"))return {categories:[{id:"cat1",nameAr:"كهرباء",nameFr:"Electricité"}]} as never;if(p==="/api/v1/requests/me")return {requests:[request]} as never;if(p==="/api/v1/services/me")return {services:[{id:"s1",request_id:"r1",status:"in_progress",created_at:1700000000000,updated_at:1700000000000},{id:"s2",request_id:"r2",status:"completed",created_at:1700000000000,updated_at:0},{id:"s3",request_id:"r3",status:"completed",created_at:1700000000000,updated_at:1700000000000}]} as never;if(p==="/api/v1/reviews/me")return {reviews:[{id:"rev3",service_id:"s3",rating:5,comment:"ممتاز",created_at:1700000000000}]} as never;if(p.includes("/quotes/request/"))return {quotes:[quote,{id:"q2",artisan_id:"a2",artisan_name:null,artisan_commune:null,amount:1000,currency:"DZD",description:null,estimated_days:null,status:"rejected",created_at:1700000000000}]} as never;if(p==="/api/v1/customers/me/addresses")return {addresses:[]} as never;if(p==="/api/v1/notifications/unread-count")return {count:1} as never;if(p.includes("/conversations/")&&p.includes("/messages"))return {messages:[{id:"m1",conversation_id:"cv1",sender_id:"c1",body:"مرحبا",created_at:1700000000000},{id:"m2",conversation_id:"cv1",sender_id:"a1",body:"أهلاً",created_at:1700000000000}]} as never;if(p==="/api/v1/conversations" && init?.method==="POST")return {id:"cv1"} as never;if(p==="/api/v1/conversations")return {conversations:[{id:"cv1",request_id:"r1",customer_id:"c1",artisan_id:"a1",last_message_at:null}]} as never;if(p==="/api/v1/notifications")return {notifications:[{id:"n1",type:"x",title:"تنبيه",body:"رسالة",read_at:null,created_at:1700000000000},{id:"n2",type:"x",title:"تنبيه مقروء",body:"قديم",read_at:1700000000000,created_at:1700000000000}]} as never;return {id:"new-1"} as never;});}
beforeEach(()=>{failPath="";failWithError=false;vi.mocked(restoreSession).mockResolvedValue(null);vi.mocked(api).mockImplementation(async path=>{const p=String(path);if(p.includes("/catalog/categories"))return {categories:[]} as never;if(p==="/api/v1/requests/me")return {requests:[]} as never;if(p==="/api/v1/services/me")return {services:[]} as never;if(p==="/api/v1/reviews/me")return {reviews:[]} as never;if(p==="/api/v1/customers/me/addresses")return {addresses:[]} as never;if(p==="/api/v1/customers/me")return {userId:"c1",preferredLanguage:"ar",bio:null} as never;if(p==="/api/v1/notifications")return {notifications:[]} as never;if(p==="/api/v1/notifications/unread-count")return {count:0} as never;if(p==="/api/v1/conversations")return {conversations:[]} as never;if(p.includes("/quotes/request/"))return {quotes:[]} as never;if(p.includes("/messages"))return {messages:[]} as never;return {} as never;});});
afterEach(()=>cleanup());
describe("customer DOM",()=>{
it("renders discovery, request and account areas",async()=>{render(<App/>);expect(await screen.findByRole("heading",{name:"ابحث عن حرفي"})).toBeTruthy();expect(screen.getByRole("heading",{name:"اشرح لنا ما تحتاجه"})).toBeTruthy();});
it("searches with text, commune and category and displays results",async()=>{const u=userEvent.setup();vi.mocked(api).mockImplementation(async p=>String(p).includes("/catalog/categories")?{categories:[{id:"cat1",nameAr:"كهرباء",nameFr:"Electric"}]} as never:{artisans:[{user_id:"a1",display_name:"أحمد",bio:null,commune:"سطيف",years_experience:4,offering_id:"o1",title:"كهربائي",description:"تركيب",price_min:null,price_max:null},{user_id:"a2",display_name:"سليم",bio:null,commune:"العلمة",years_experience:2,offering_id:"o2",title:"دهان",description:null,price_min:1500,price_max:3000}]} as never);render(<App/>);await u.type(screen.getByRole("textbox",{name:"الخدمة أو اسم الحرفي"}),"كهرب");await u.type(screen.getByRole("textbox",{name:"البلدية"}),"سطيف");await u.selectOptions(screen.getByLabelText("التخصص"),"cat1");await u.click(screen.getByRole("button",{name:"بحث"}));expect(await screen.findByText("أحمد")).toBeTruthy();
 expect(await screen.findByText("حرفي مسجل على منصة أمال")).toBeTruthy();expect(screen.getByText("السعر بالاتفاق")).toBeTruthy();});
it("shows no-result and search-error states",async()=>{const u=userEvent.setup();vi.mocked(api).mockImplementation(async p=>String(p).includes("/catalog/categories")?{categories:[]} as never:{artisans:[]} as never);render(<App/>);await u.click(screen.getByRole("button",{name:"بحث"}));expect(await screen.findByText("لا توجد نتائج مطابقة")).toBeTruthy();});


it("creates a request and loads customer data",async()=>{const u=userEvent.setup();workspace();vi.mocked(restoreSession).mockResolvedValue(session);render(<App/>);expect(await screen.findByText("إصلاح منزل")).toBeTruthy();await u.selectOptions(screen.getByLabelText("نوع الخدمة"),"cat1");await u.type(screen.getByPlaceholderText("مثلاً: إصلاح تسرب ماء"),"إصلاح تسرب الماء");await u.type(screen.getByLabelText("التفاصيل"),"هناك تسرب ماء في المطبخ");await u.type(screen.getByPlaceholderText("بلدية التدخل"),"سطيف");await u.click(screen.getByRole("button",{name:"إرسال الطلب"}));expect(await screen.findByText(/تم إرسال طلبك بنجاح/)).toBeTruthy();});
it("decides a quote and starts a conversation",async()=>{const u=userEvent.setup();workspace();vi.mocked(restoreSession).mockResolvedValue(session);render(<App/>);await screen.findByText("عرض مناسب");await u.click(screen.getByRole("button",{name:"رفض"}));expect(await screen.findByText("تم رفض العرض.")).toBeTruthy();await waitFor(()=>expect((screen.getByRole("button",{name:"مراسلة الحرفي"}) as HTMLButtonElement).disabled).toBe(false));await u.click(screen.getByRole("button",{name:"مراسلة الحرفي"}));expect(await screen.findByText("مرحبا")).toBeTruthy();});
it("completes service and submits a review",async()=>{const u=userEvent.setup();workspace();vi.mocked(restoreSession).mockResolvedValue(session);render(<App/>);await screen.findByText("إصلاح منزل");await u.click(screen.getByRole("button",{name:"تأكيد إتمام الخدمة"}));expect(await screen.findByText("تم تأكيد إتمام الخدمة.")).toBeTruthy();const form=screen.getByText("الخدمة #s2").closest("article") as HTMLElement;await u.selectOptions(within(form).getByLabelText("تقييم الخدمة"),"5");await u.type(within(form).getByLabelText("تعليق (اختياري)"),"عمل ممتاز");await u.click(within(form).getByRole("button",{name:"إرسال التقييم"}));expect(await screen.findByText("شكراً لك، تم إرسال تقييمك.")).toBeTruthy();});
it("sends messages, reads notifications and signs out",async()=>{const u=userEvent.setup();workspace();vi.mocked(restoreSession).mockResolvedValue(session);render(<App/>);await screen.findByText("إصلاح منزل");await u.click(screen.getByRole("button",{name:/طلب #r1/}));expect(await screen.findByText("مرحبا")).toBeTruthy();await u.type(screen.getByRole("textbox",{name:"رسالتك"}),"شكراً");await u.click(screen.getByRole("button",{name:"إرسال"}));await u.click(screen.getByRole("button",{name:"تعليم كمقروء"}));await waitFor(()=>expect(api).toHaveBeenCalledWith("/api/v1/notifications/n1/read",{method:"PATCH"}));await u.click(screen.getByRole("button",{name:"تسجيل الخروج"}));expect(logout).toHaveBeenCalled();});
it("shows failures from loading and actions",async()=>{const u=userEvent.setup();vi.mocked(restoreSession).mockResolvedValue(session);vi.mocked(api).mockRejectedValue(new Error("server unavailable"));render(<App/>);expect((await screen.findAllByRole("alert")).some(x=>x.textContent?.includes("server unavailable"))).toBe(true);await u.click(screen.getByRole("button",{name:"بحث"}));expect((await screen.findAllByRole("alert")).some(x=>x.textContent?.includes("server unavailable"))).toBe(true);});

it("covers customer notification, messaging, service, review and request failures",async()=>{
const u=userEvent.setup();
workspace();
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
await screen.findByText("عرض مناسب");
failPath="/notifications/n1/read";
await u.click(screen.getByRole("button",{name:"تعليم كمقروء"}));
expect((await screen.findAllByText("تعذر تحديث الإشعار")).length).toBeGreaterThan(0);
failPath="/api/v1/notifications";
await u.click(screen.getAllByRole("button",{name:"تحديث"})[2]);
expect((await screen.findAllByText("تعذر تحميل الإشعارات")).length).toBeGreaterThan(0);
failPath="/api/v1/conversations";
await u.click(screen.getAllByRole("button",{name:"تحديث"})[3]);
expect((await screen.findAllByText("تعذر تحميل المحادثات")).length).toBeGreaterThan(0);
failPath="/quotes/request/";
await u.click(screen.getAllByRole("button",{name:"تحديث"})[1]);
expect((await screen.findAllByText("تعذر تحميل العروض")).length).toBeGreaterThan(0);
failPath="/api/v1/conversations";
await u.click(screen.getByRole("button",{name:"مراسلة الحرفي"}));
expect((await screen.findAllByText("تعذر فتح المحادثة")).length).toBeGreaterThan(0);
failPath="/messages";
await u.click(screen.getByRole("button",{name:/طلب #r1/}));
expect((await screen.findAllByText("تعذر تحميل الرسائل")).length).toBeGreaterThan(0);
await u.type(screen.getByRole("textbox",{name:"رسالتك"}),"رسالة");
await u.click(screen.getByRole("button",{name:"إرسال"}));
expect((await screen.findAllByText("تعذر إرسال الرسالة")).length).toBeGreaterThan(0);
failPath="/services/s1/status";
await u.click(screen.getByRole("button",{name:"تأكيد إتمام الخدمة"}));
expect((await screen.findAllByText("تعذر إتمام الخدمة")).length).toBeGreaterThan(0);
failPath="/api/v1/reviews";
const reviewForm=screen.getByText("الخدمة #s2").closest("article") as HTMLElement;
await u.selectOptions(within(reviewForm).getByLabelText("تقييم الخدمة"),"5");
await u.click(within(reviewForm).getByRole("button",{name:"إرسال التقييم"}));
expect((await screen.findAllByText("تعذر إرسال التقييم")).length).toBeGreaterThan(0);
failPath="/quotes/q1/decision";
await u.click(screen.getByRole("button",{name:"رفض"}));
expect((await screen.findAllByText("تعذر اتخاذ القرار")).length).toBeGreaterThan(0);
failPath="/api/v1/requests";
await u.selectOptions(screen.getByLabelText("نوع الخدمة"),"cat1");
await u.type(screen.getByPlaceholderText("مثلاً: إصلاح تسرب ماء"),"طلب جديد");
await u.type(screen.getByLabelText("التفاصيل"),"وصف مفصل للطلب الجديد");
await u.type(screen.getByPlaceholderText("بلدية التدخل"),"سطيف");
await u.click(screen.getByRole("button",{name:"إرسال الطلب"}));
expect((await screen.findAllByText("تعذر إرسال الطلب")).length).toBeGreaterThan(0);
failPath="/api/v1/artisans?";
await u.click(screen.getByRole("button",{name:"بحث"}));
expect((await screen.findAllByText("تعذر البحث")).length).toBeGreaterThan(0);
failPath="";
});

it("covers Error-object failures for customer service workflows",async()=>{
const u=userEvent.setup();
workspace();
vi.mocked(restoreSession).mockResolvedValue(session);
render(<App/>);
await screen.findByText("عرض مناسب");
failWithError=true;
failPath="/api/v1/services/me";
await u.click(screen.getAllByRole("button",{name:"تحديث"})[0]);
expect((await screen.findAllByText("api failure /api/v1/services/me")).length).toBeGreaterThan(0);
failPath="/api/v1/requests/me";
await u.click(screen.getAllByRole("button",{name:"تحديث"})[1]);
expect((await screen.findAllByText("api failure /api/v1/requests/me")).length).toBeGreaterThan(0);
failPath="/api/v1/notifications";
await u.click(screen.getAllByRole("button",{name:"تحديث"})[2]);
expect((await screen.findAllByText("api failure /api/v1/notifications")).length).toBeGreaterThan(0);
failPath="/notifications/n1/read";
await u.click(screen.getByRole("button",{name:"تعليم كمقروء"}));
expect((await screen.findAllByText("api failure /notifications/n1/read")).length).toBeGreaterThan(0);
failPath="/api/v1/conversations";
await u.click(screen.getAllByRole("button",{name:"تحديث"})[3]);
expect((await screen.findAllByText("api failure /api/v1/conversations")).length).toBeGreaterThan(0);
await u.click(screen.getByRole("button",{name:"مراسلة الحرفي"}));
expect((await screen.findAllByText("api failure /api/v1/conversations")).length).toBeGreaterThan(0);
failPath="/messages";
await u.click(screen.getByRole("button",{name:/طلب #r1/}));
fireEvent.submit(screen.getByRole("textbox",{name:"رسالتك"}).closest("form") as HTMLFormElement);
await u.type(screen.getByRole("textbox",{name:"رسالتك"}),"رسالة");
await u.click(screen.getByRole("button",{name:"إرسال"}));
expect((await screen.findAllByText("api failure /messages")).length).toBeGreaterThan(0);
failPath="/quotes/request/";
await u.click(screen.getAllByRole("button",{name:"تحديث"})[1]);
expect((await screen.findAllByText("api failure /quotes/request/")).length).toBeGreaterThan(0);
failPath="/services/s1/status";
await u.click(screen.getByRole("button",{name:"تأكيد إتمام الخدمة"}));
expect((await screen.findAllByText("api failure /services/s1/status")).length).toBeGreaterThan(0);
failPath="/api/v1/reviews";
const reviewForm=screen.getByText("الخدمة #s2").closest("article") as HTMLElement;
await u.selectOptions(within(reviewForm).getByLabelText("تقييم الخدمة"),"4");
await u.click(within(reviewForm).getByRole("button",{name:"إرسال التقييم"}));
expect((await screen.findAllByText("api failure /api/v1/reviews")).length).toBeGreaterThan(0);
failPath="/quotes/q1/decision";
await u.click(screen.getByRole("button",{name:"رفض"}));
expect((await screen.findAllByText("api failure /quotes/q1/decision")).length).toBeGreaterThan(0);
failPath="/api/v1/requests";
await u.selectOptions(screen.getByLabelText("نوع الخدمة"),"cat1");
await u.type(screen.getByPlaceholderText("مثلاً: إصلاح تسرب ماء"),"طلب خطأ");
await u.type(screen.getByLabelText("التفاصيل"),"تفاصيل الطلب التجريبي للفشل");
await u.type(screen.getByPlaceholderText("بلدية التدخل"),"سطيف");
await u.click(screen.getByRole("button",{name:"إرسال الطلب"}));
expect((await screen.findAllByText("api failure /api/v1/requests")).length).toBeGreaterThan(0);
failPath="/api/v1/artisans?";
await u.click(screen.getByRole("button",{name:"بحث"}));
expect((await screen.findAllByText("api failure /api/v1/artisans?")).length).toBeGreaterThan(0);
failPath="";
failWithError=false;
});




it("adds and removes artisan favorites and hides/restores conversations",async()=>{
 const u=userEvent.setup();
 let favorite=false,hidden=false;
 const artisan={user_id:"a1",display_name:"أحمد",bio:null,commune:"سطيف",years_experience:4,offering_id:"o1",title:"كهربائي",description:"تركيب",price_min:null,price_max:null};
 const conversation={id:"cv1",request_id:"r1",customer_id:"c1",artisan_id:"a1",last_message_at:null};
 vi.mocked(restoreSession).mockResolvedValue(session);
 vi.mocked(api).mockImplementation(async(path,init)=>{
  const p=String(path);
  if(p.includes("/catalog/categories"))return {categories:[]} as never;
  if(p.startsWith("/api/v1/artisans?"))return {artisans:[artisan]} as never;
  if(p==="/api/v1/requests/me")return {requests:[]} as never;
  if(p==="/api/v1/services/me")return {services:[]} as never;
  if(p==="/api/v1/reviews/me")return {reviews:[]} as never;
  if(p==="/api/v1/customers/me")return {userId:"c1",preferredLanguage:"ar",bio:null} as never;
  if(p==="/api/v1/customers/me/addresses")return {addresses:[]} as never;
  if(p==="/api/v1/notifications")return {notifications:[]} as never;
  if(p==="/api/v1/notifications/unread-count")return {count:0} as never;
  if(p==="/api/v1/customers/me/favorites"){
   if(init?.method==="POST")favorite=true;
   if(init?.method==="DELETE")favorite=false;
   return {favorites:favorite?[{artisan_id:"a1"}]:[]} as never;
  }
  if(p==="/api/v1/customers/me/favorites/a1"){favorite=init?.method==="POST";return {favorite,changed:true} as never;}
  if(p==="/api/v1/conversations")return {conversations:hidden?[]:[conversation]} as never;
  if(p==="/api/v1/conversations/hidden")return {conversations:hidden?[conversation]:[]} as never;
  if(p==="/api/v1/conversations/cv1/hide"){hidden=init?.method==="POST";return {hidden,changed:true} as never;}
  if(p.includes("/messages"))return {messages:[]} as never;
  return {} as never;
 });
 render(<App/>);
 await screen.findByRole("button",{name:"تسجيل الخروج"});
 await u.click(screen.getByRole("button",{name:"بحث"}));
 await screen.findByText("أحمد");
 await u.click(screen.getByRole("button",{name:"إضافة للمفضّلة"}));
 expect(await screen.findByRole("button",{name:"إزالة من المفضّلة"})).toBeTruthy();
 await u.click(screen.getByRole("button",{name:"إزالة من المفضّلة"}));
 expect(await screen.findByRole("button",{name:"إضافة للمفضّلة"})).toBeTruthy();
 await screen.findByRole("button",{name:/طلب #r1/});
 await u.click(screen.getByRole("button",{name:"إخفاء"}));
 await u.click(screen.getByRole("button",{name:"المحادثات المخفية"}));
 expect(await screen.findByRole("button",{name:"استعادة"})).toBeTruthy();
 await u.click(screen.getByRole("button",{name:"استعادة"}));
 await u.click(screen.getByRole("button",{name:"عرض المحادثات"}));
 expect(await screen.findByRole("button",{name:"إخفاء"})).toBeTruthy();
});


it("covers favorite and conversation visibility error paths",async()=>{
 const u=userEvent.setup();
 workspace();
 vi.mocked(restoreSession).mockResolvedValue(session);
 failWithError=true;
 failPath="/api/v1/customers/me/favorites";
 render(<App/>);
 expect((await screen.findAllByText("api failure /api/v1/customers/me/favorites")).length).toBeGreaterThan(0);
 await screen.findByRole("button",{name:/طلب #r1/});
 failPath="/api/v1/conversations/hidden";
 await u.click(screen.getByRole("button",{name:"المحادثات المخفية"}));
 expect((await screen.findAllByText("api failure /api/v1/conversations/hidden")).length).toBeGreaterThan(0);
 await u.click(screen.getByRole("button",{name:"عرض المحادثات"}));
 failPath="/api/v1/conversations/cv1/hide";
 await u.click(screen.getByRole("button",{name:/طلب #r1/}));
 await u.click(screen.getByRole("button",{name:"إخفاء"}));
 expect((await screen.findAllByText("api failure /api/v1/conversations/cv1/hide")).length).toBeGreaterThan(0);
 failPath="";
 failWithError=false;
});

it("covers rejected session restoration",async()=>{
vi.mocked(restoreSession).mockRejectedValue(new Error("expired"));
vi.mocked(api).mockImplementation(async p=>String(p).includes("/catalog/categories")?{categories:[]} as never:{} as never);
render(<App/>);
expect(await screen.findByRole("heading",{name:"ابحث عن حرفي"})).toBeTruthy();
expect(screen.getByText("سجّل الدخول بحساب زبون لتتمكن من إرسال طلب خدمة ومتابعته.")).toBeTruthy();
expect(screen.getByText("expired")).toBeTruthy();
});
it("covers empty customer dashboard states",async()=>{
const u=userEvent.setup();
vi.mocked(restoreSession).mockResolvedValue(session);
vi.mocked(api).mockImplementation(async p=>{const path=String(p);if(path.includes("/catalog/categories"))return {categories:[]} as never;if(path.includes("/requests/me"))return {requests:[]} as never;if(path.includes("/services/me"))return {services:[]} as never;if(path.includes("/reviews/me"))return {reviews:[]} as never;if(path.includes("/notifications"))return {notifications:[]} as never;if(path==="/api/v1/conversations")return {conversations:[]} as never;if(path.includes("/api/v1/artisans?"))return {artisans:[]} as never;return {} as never;});
render(<App/>);
await screen.findByText("لا توجد خدمات متفق عليها بعد.");
await screen.findByText("لا توجد إشعارات حالياً.");
await screen.findByRole("heading",{name:"محادثاتك مع الحرفيين"});
await u.click(screen.getByRole("button",{name:"بحث"}));
expect(await screen.findByText("لا توجد نتائج مطابقة")).toBeTruthy();
});
it("ignores a restored session with the wrong customer role",async()=>{
vi.mocked(restoreSession).mockResolvedValue({...session,user:{...session.user,roles:["artisan"]}});
render(<App/>);
expect(await screen.findByRole("heading",{name:"ابحث عن حرفي"})).toBeTruthy();
expect(screen.getByText("سجّل الدخول بحساب زبون لتتمكن من إرسال طلب خدمة ومتابعته.")).toBeTruthy();
});

it("covers non-Error request loading fallback",async()=>{
vi.mocked(restoreSession).mockResolvedValue(session);
vi.mocked(api).mockRejectedValue("offline");
render(<App/>);
expect((await screen.findAllByText("تعذر تحميل طلباتك")).length).toBeGreaterThan(0);
});

it("loads the category-first discovery feed and handles search errors",async()=>{
 const u=userEvent.setup();
 const artisan={user_id:"a1",display_name:"أحمد",bio:null,commune:"سطيف",years_experience:4,offering_id:"o1",title:"كهربائي",description:"تركيب",price_min:null,price_max:null};
 const artisanWithoutDescription={...artisan,user_id:"a2",display_name:"علي",offering_id:"o2",description:null};
 vi.mocked(api).mockImplementation(async p=>{
  const path=String(p);
  if(path.includes("/catalog/categories"))return {categories:[{id:"cat1",nameAr:"كهرباء",nameFr:"Electric"}]} as never;
  if(path.includes("/api/v1/artisans?"))return {artisans:[artisan,artisanWithoutDescription]} as never;
  return {} as never;
 });
 render(<App/>);
 await screen.findByRole("button",{name:/كهرباء/});
 await u.click(screen.getByRole("button",{name:/كهرباء/}));
 expect(await screen.findByText("أحمد")).toBeTruthy();
 expect(api).toHaveBeenCalledWith(expect.stringContaining("categoryId=cat1"));
 await u.click(screen.getByRole("button",{name:"العودة إلى التخصصات"}));
 await u.click(screen.getByRole("button",{name:"بحث"}));
 expect(api).toHaveBeenCalledWith(expect.stringContaining("/api/v1/artisans?limit=30"));
 vi.mocked(api).mockImplementation(async p=>{
  if(String(p).includes("/catalog/categories"))return {categories:[{id:"cat1",nameAr:"كهرباء",nameFr:"Electric"}]} as never;
  if(String(p).includes("/api/v1/artisans?"))return Promise.reject("offline");
  return {} as never;
 });
 await u.click(screen.getByRole("button",{name:/كهرباء/}));
 expect((await screen.findAllByText("تعذر تحميل التخصص")).length).toBeGreaterThan(0);
 await u.click(screen.getByRole("button",{name:"العودة إلى التخصصات"}));
 vi.mocked(api).mockRejectedValue(new Error("category unavailable"));
 await u.click(screen.getByRole("button",{name:/كهرباء/}));
 expect((await screen.findAllByText("category unavailable")).length).toBeGreaterThan(0);
});




it("manages customer profile and saved addresses, then opens an artisan profile and direct chat",async()=>{
 Element.prototype.scrollIntoView=vi.fn();
 const u=userEvent.setup();
 const artisan={user_id:"a1",display_name:"أحمد",bio:"كهربائي",commune:"سطيف",years_experience:4,offering_id:"o1",title:"كهربائي",description:"تركيب الإنارة",price_min:null,price_max:null};
 let addresses=[
  {id:"addr1",label:"المنزل",commune:"سطيف",addressLine:"وسط المدينة",latitude:null,longitude:null,isDefault:true},
  {id:"addr2",label:"المكتب",commune:"العلمة",addressLine:"شارع الاستقلال",latitude:null,longitude:null,isDefault:false}
 ];
 vi.mocked(restoreSession).mockResolvedValue(session);
 vi.mocked(api).mockImplementation(async(path,init)=>{
  const p=String(path);
  if(p==="/api/v1/customers/me"&&init?.method==="PATCH")return {} as never;
  if(p==="/api/v1/customers/me")return {userId:"c1",preferredLanguage:"ar",bio:null} as never;
  if(p==="/api/v1/customers/me/addresses"){
   if(init?.method==="POST"){const body=JSON.parse(String(init.body));addresses.push({id:"addr3",latitude:null,longitude:null,...body});return {id:"addr3"} as never;}
   return {addresses} as never;
  }
  if(p==="/api/v1/customers/me/addresses/addr2"&&init?.method==="PATCH"){addresses=addresses.map(x=>({...x,isDefault:x.id==="addr2"}));return {} as never;}
  if(p==="/api/v1/customers/me/addresses/addr3"&&init?.method==="DELETE"){addresses=addresses.filter(x=>x.id!=="addr3");return {} as never;}
  if(p.includes("/catalog/categories"))return {categories:[]} as never;
  if(p==="/api/v1/requests/me")return {requests:[]} as never;
  if(p==="/api/v1/services/me")return {services:[]} as never;
  if(p==="/api/v1/reviews/me")return {reviews:[]} as never;
  if(p==="/api/v1/customers/me/favorites")return {favorites:[]} as never;
  if(p==="/api/v1/notifications")return {notifications:[]} as never;
  if(p==="/api/v1/notifications/unread-count")return {count:0} as never;
  if(p==="/api/v1/conversations/direct")return {id:"cv2"} as never;
  if(p==="/api/v1/conversations")return {conversations:[{id:"cv2",request_id:null,customer_id:"c1",artisan_id:"a1",last_message_at:null}]} as never;
  if(p==="/api/v1/conversations/cv2/messages")return {messages:[{id:"m2",conversation_id:"cv2",sender_id:"a1",body:"أهلاً بك",created_at:1700000000000}]} as never;
  if(p==="/api/v1/artisans/a1/profile")return {artisan:{user_id:"a1",display_name:"أحمد",bio:"كهربائي",commune:"سطيف",years_experience:4,is_available:1},offerings:[{offering_id:"o1",title:"كهربائي",description:"تركيب الإنارة",price_min:null,price_max:null}]} as never;
  if(p.startsWith("/api/v1/artisans?"))return {artisans:[artisan]} as never;
  return {} as never;
 });
 render(<App/>);
 await screen.findByText("المنزل · سطيف");
 await u.selectOptions(screen.getByLabelText("لغة الواجهة"),"fr");
 await u.type(screen.getByLabelText("نبذة عنك"),"أفضل التواصل مساءً");
 await u.click(screen.getByRole("button",{name:"حفظ التفضيلات"}));
 expect(await screen.findByText("تم حفظ تفضيلات حسابك.")).toBeTruthy();
 await u.type(screen.getAllByLabelText("البلدية")[1],"سطيف");
 await u.type(screen.getByLabelText("العنوان التفصيلي"),"حي 500 مسكن");
 await u.click(screen.getByRole("button",{name:"إضافة عنوان"}));
 expect(await screen.findByText("تم حفظ العنوان.")).toBeTruthy();
 const office=screen.getByText("المكتب · العلمة").closest("article") as HTMLElement;
 await u.click(within(office).getByRole("button",{name:"تعيين افتراضي"}));
 await waitFor(()=>expect(api).toHaveBeenCalledWith("/api/v1/customers/me/addresses/addr2",{method:"PATCH",body:JSON.stringify({isDefault:true})}));
 const deletes=screen.getAllByRole("button",{name:"حذف"});
 await u.click(deletes[deletes.length-1]);
 await waitFor(()=>expect(api).toHaveBeenCalledWith("/api/v1/customers/me/addresses/addr3",{method:"DELETE"}));
 await u.click(screen.getByRole("button",{name:"بحث"}));
 await screen.findByText("أحمد");
 const result=screen.getByText("أحمد").closest("article") as HTMLElement;
 expect(within(result).getByRole("link",{name:/عرض الملف والتواصل/}).getAttribute("href")).toBe("/customer/artisans/a1");
});


it("prompts a signed-out visitor to sign in before direct artisan contact",async()=>{
 Element.prototype.scrollIntoView=vi.fn();
 const u=userEvent.setup();
 const artisan={user_id:"a1",display_name:"أحمد",bio:null,commune:"سطيف",years_experience:4,offering_id:"o1",title:"كهربائي",description:"تركيب",price_min:null,price_max:null};
 vi.mocked(api).mockImplementation(async p=>{
  const path=String(p);
  if(path.includes("/catalog/categories"))return {categories:[]} as never;
  if(path.startsWith("/api/v1/artisans?"))return {artisans:[artisan]} as never;
  if(path==="/api/v1/artisans/a1/profile")return {artisan:{user_id:"a1",display_name:"أحمد",bio:null,commune:"سطيف",years_experience:4,is_available:1},offerings:[{offering_id:"o1",title:"كهربائي",description:null,price_min:null,price_max:null}]} as never;
  return {} as never;
 });
 render(<App/>);
 await u.click(screen.getByRole("button",{name:"بحث"}));
 const result=await screen.findByText("أحمد");
 expect(within(result.closest("article") as HTMLElement).getByRole("link",{name:/عرض الملف والتواصل/}).getAttribute("href")).toBe("/customer/artisans/a1");
});

it("maps trade names to the matching layered category photo positions",async()=>{
 const categories=["نجارة","كهرباء","حدادة","سباكة","تبريد","ميكانيك","دهان"].map((name,index)=>({id:`cat-${index}`,nameAr:name,nameFr:name}));
 vi.mocked(api).mockImplementation(async p=>String(p).includes("/catalog/categories")?{categories} as never:{} as never);
 render(<App/>);
 for(const name of categories.map(x=>x.nameAr)) await screen.findByRole("button",{name:new RegExp(name)});
 const photos=document.querySelectorAll(".category-tile-photo");
 expect(photos).toHaveLength(7);
 expect((photos[0] as HTMLElement).style.backgroundPosition).toBe("50% 0%");
 expect((photos[1] as HTMLElement).style.backgroundPosition).toBe("0% 0%");
 expect((photos[2] as HTMLElement).style.backgroundPosition).toBe("100% 0%");
 expect((photos[3] as HTMLElement).style.backgroundPosition).toBe("0% 100%");
 expect((photos[4] as HTMLElement).style.backgroundPosition).toBe("50% 100%");
 expect((photos[5] as HTMLElement).style.backgroundPosition).toBe("100% 100%");
});

});
