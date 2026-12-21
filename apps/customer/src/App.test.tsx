import { describe,expect,it,vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";
vi.mock("@amal/ui",()=>({api:vi.fn().mockResolvedValue({categories:[]}),authenticate:vi.fn(),logout:vi.fn(),restoreSession:vi.fn().mockResolvedValue(null)}));
describe("customer application",()=>{it("renders discovery, request and account experiences in Arabic",()=>{const html=renderToStaticMarkup(<App/>);expect(html).toContain("ابحث عن حرفي");expect(html).toContain("اشرح لنا ما تحتاجه");expect(html).toContain("طلباتي");expect(html).toContain("مساحة الزبون");});});
