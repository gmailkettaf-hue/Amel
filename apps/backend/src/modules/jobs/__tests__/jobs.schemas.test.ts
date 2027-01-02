import {describe,expect,it} from "vitest";
import {jobCreateSchema,jobListQuerySchema,jobUpdateSchema} from "../jobs.schemas";
const valid={title:"مطلوب كهربائي",description:"تركيب وصيانة تجهيزات كهربائية للمباني.",occupation:"كهربائي",requirements:"خبرة عملية والالتزام بمواعيد العمل.",wilaya:"سطيف",commune:"سطيف",workArrangement:"full_time"};
describe("Jobs schemas",()=>{
 it("accepts mandatory requirements",()=>expect(jobCreateSchema.parse(valid)).toEqual(valid));
 it("rejects salary and unknown fields",()=>expect(jobCreateSchema.safeParse({...valid,salary:50000}).success).toBe(false));
 it("requires requirements",()=>{const {requirements:_r,...rest}=valid;expect(jobCreateSchema.safeParse(rest).success).toBe(false);});
 it("bounds public filters",()=>{expect(jobListQuerySchema.parse({limit:"15"}).limit).toBe(15);expect(jobListQuerySchema.safeParse({limit:"1000"}).success).toBe(false);});
 it("accepts only the supported work arrangements",()=>expect(jobCreateSchema.safeParse({...valid,workArrangement:"seasonal"}).success).toBe(false));
 it("rejects empty updates",()=>expect(jobUpdateSchema.safeParse({}).success).toBe(false));
});
