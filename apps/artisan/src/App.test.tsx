import { describe,expect,it,vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";
vi.mock("@amal/ui",()=>({api:vi.fn(),logout:vi.fn()}));
describe("artisan application",()=>{it("renders profile and service management",()=>{const html=renderToStaticMarkup(<App/>);expect(html).toContain("الملف المهني");expect(html).toContain("إضافة خدمة");expect(html).toContain("مساحة الحرفي");});});
