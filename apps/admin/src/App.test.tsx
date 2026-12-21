import { describe,expect,it,vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";
vi.mock("@amal/ui",()=>({api:vi.fn(),authenticate:vi.fn(),logout:vi.fn(),restoreSession:vi.fn().mockResolvedValue(null)}));
describe("admin application",()=>{it("renders protected admin sign in",()=>{const html=renderToStaticMarkup(<App/>);expect(html).toContain("دخول المشرفين");expect(html).toContain("بوابة الإدارة");});});
