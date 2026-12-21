import { describe,expect,it,vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";
vi.mock("@amal/ui",()=>({api:vi.fn(),authenticate:vi.fn(),logout:vi.fn(),restoreSession:vi.fn().mockResolvedValue(null)}));
describe("artisan application",()=>{it("renders artisan authentication",()=>{const html=renderToStaticMarkup(<App/>);expect(html).toContain("مساحتك المهنية تبدأ هنا");expect(html).toContain("تسجيل حرفي");});});
