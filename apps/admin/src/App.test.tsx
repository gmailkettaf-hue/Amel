import { describe,expect,it,vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";
vi.mock("@amal/ui",()=>({api:vi.fn(),logout:vi.fn()}));
describe("admin application",()=>{it("renders the moderation dashboard",()=>{const html=renderToStaticMarkup(<App/>);expect(html).toContain("مركز المتابعة والإشراف");expect(html).toContain("بلاغات قيد المراجعة");});});
