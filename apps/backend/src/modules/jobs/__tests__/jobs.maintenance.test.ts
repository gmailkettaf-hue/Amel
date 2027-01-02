import {describe,expect,it,vi} from "vitest";
import {runJobsMaintenance} from "../jobs.maintenance";
describe("Jobs maintenance",()=>{it("deletes expired listings in a bounded batch",async()=>{
 const run=vi.fn().mockResolvedValue({success:true}),bind=vi.fn().mockReturnValue({run}),prepare=vi.fn().mockReturnValue({bind}),db={prepare} as unknown as D1Database,now=1800000000000;
 await runJobsMaintenance(db,now);expect(prepare.mock.calls[0][0]).toContain("expires_at<=?");expect(prepare.mock.calls[0][0]).toContain("LIMIT 500");expect(bind).toHaveBeenCalledWith(now);expect(run).toHaveBeenCalledOnce();
});});
