import { describe,expect,it,vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";
vi.mock("@amal/ui",()=>({api:vi.fn(),authenticate:vi.fn(),clearSession:vi.fn(),getRefreshToken:vi.fn(),hasSession:vi.fn(),logout:vi.fn()}));
describe("customer application",()=>{it("renders the discovery and account experience in Arabic",()=>{const html=renderToStaticMarkup(<App/>);expect(html).toContain("ابحث عن حرفي");expect(html).toContain("مساحة الزبون");expect(html).toContain("اكتشف الخدمات");});});
