import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SupportCenter } from "@amal/ui";
type SupportRequest = <T>(path: string, init?: RequestInit) => Promise<T>;

const supportCase = {
  id: "01ARZ3NDEKTSV4RRFFQ69G5FD1",
  subject: "مشكلة في الحساب",
  status: "pending_support" as const,
  latest_message: "أحتاج مساعدة",
  created_at: 1700000000000,
  updated_at: 1700000000000,
};
const message = {
  id: "01ARZ3NDEKTSV4RRFFQ69G5FD2",
  case_id: supportCase.id,
  sender_id: "customer-1",
  body: "رد الدعم الأول",
  created_at: 1700000000000,
};

afterEach(() => cleanup());

describe("SupportCenter", () => {
  it("lets a customer create a private case and read its message history", async () => {
    const user = userEvent.setup();
    const request = vi.fn(async <T,>(path: string, init?: RequestInit): Promise<T> => {
      if (path === "/api/v1/support/cases" && init?.method === "POST") return { id: supportCase.id } as T;
      if (path === "/api/v1/support/cases") return { cases: [supportCase] } as T;
      if (path.endsWith("/messages")) return { messages: [message] } as T;
      return {} as T;
    });
    render(<SupportCenter request={request as SupportRequest} />);
    await user.type(screen.getByLabelText("عنوان الطلب"), "مشكلة في الحساب");
    await user.type(screen.getByLabelText("اشرح المشكلة"), "أحتاج مساعدة");
    await user.click(screen.getByRole("button", { name: "إرسال إلى الدعم" }));
    expect(await screen.findByText("رد الدعم الأول")).toBeTruthy();
    expect(request).toHaveBeenCalledWith("/api/v1/support/cases", expect.objectContaining({ method: "POST" }));
    expect(request).toHaveBeenCalledWith("/api/v1/support/cases/" + supportCase.id + "/messages");
  });

  it("lets an admin read cases, reply, and change case status", async () => {
    const user = userEvent.setup();
    const request = vi.fn(async <T,>(path: string, _init?: RequestInit): Promise<T> => {
      if (path === "/api/v1/admin/support/cases") return { cases: [supportCase] } as T;
      if (path.endsWith("/messages")) return { messages: [message] } as T;
      return {} as T;
    });
    render(<SupportCenter request={request as SupportRequest} admin />);
    await user.click(await screen.findByRole("button", { name: /مشكلة في الحساب/ }));
    expect(await screen.findByText("أحتاج مساعدة")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("حالة الطلب"), "closed");
    await waitFor(() => expect(request).toHaveBeenCalledWith(
      "/api/v1/admin/support/cases/" + supportCase.id + "/status",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ status: "closed" }) }),
    ));
  });

  it("isolates customer data and pending responses when switching to the admin scope", async () => {
    const user = userEvent.setup();
    let resolveCustomerCases!: (value: { cases: typeof supportCase[] }) => void;
    const customerPending = new Promise<{ cases: typeof supportCase[] }>(resolve => { resolveCustomerCases = resolve; });
    const customerRequest = vi.fn(async <T,>(path: string): Promise<T> => {
      if (path === "/api/v1/support/cases") return customerPending as Promise<T>;
      return {} as T;
    });
    const adminCase = { ...supportCase, id: "01ARZ3NDEKTSV4RRFFQ69G5FD5", subject: "طلب الإدارة" };
    const adminRequest = vi.fn(async <T,>(path: string): Promise<T> => {
      if (path === "/api/v1/admin/support/cases") return { cases: [adminCase] } as T;
      return {} as T;
    });
    const view = render(<SupportCenter request={customerRequest as SupportRequest} />);
    await user.type(screen.getByLabelText("عنوان الطلب"), "مسودة خاصة بالعميل");
    await user.type(screen.getByLabelText("اشرح المشكلة"), "تفاصيل خاصة");
    view.rerender(<SupportCenter request={adminRequest as SupportRequest} admin />);

    expect(await screen.findByText("طلب الإدارة")).toBeTruthy();
    expect(screen.queryByLabelText("عنوان الطلب")).toBeNull();
    resolveCustomerCases({ cases: [{ ...supportCase, subject: "طلب العميل القديم" }] });
    await waitFor(() => expect(screen.queryByText("طلب العميل القديم")).toBeNull());
    expect(screen.getByText("طلب الإدارة")).toBeTruthy();
  });

  it("keeps the selected case messages when requests finish out of order", async () => {
    const user = userEvent.setup();
    const secondCase = { ...supportCase, id: "01ARZ3NDEKTSV4RRFFQ69G5FD3", subject: "طلب ثانٍ", status: "closed" as const };
    const secondMessage = { ...message, id: "01ARZ3NDEKTSV4RRFFQ69G5FD4", case_id: secondCase.id, body: "رسالة الطلب الثاني" };
    let resolveFirst!: (value: { messages: typeof message[] }) => void;
    let resolveSecond!: (value: { messages: typeof secondMessage[] }) => void;
    const firstPending = new Promise<{ messages: typeof message[] }>(resolve => { resolveFirst = resolve; });
    const secondPending = new Promise<{ messages: typeof secondMessage[] }>(resolve => { resolveSecond = resolve; });
    const request = vi.fn(async <T,>(path: string): Promise<T> => {
      if (path === "/api/v1/admin/support/cases") return { cases: [supportCase, secondCase] } as T;
      if (path.endsWith("/" + supportCase.id + "/messages")) return firstPending as Promise<T>;
      if (path.endsWith("/" + secondCase.id + "/messages")) return secondPending as Promise<T>;
      return {} as T;
    });
    render(<SupportCenter request={request as SupportRequest} admin />);
    await user.click(await screen.findByRole("button", { name: /مشكلة في الحساب/ }));
    await user.click(screen.getByRole("button", { name: /طلب ثانٍ/ }));
    expect((screen.getByLabelText("حالة الطلب") as HTMLSelectElement).value).toBe("closed");
    resolveSecond({ messages: [secondMessage] });
    expect(await screen.findByText("رسالة الطلب الثاني")).toBeTruthy();
    resolveFirst({ messages: [message] });
    await waitFor(() => expect(screen.queryByText("رد الدعم الأول")).toBeNull());
  });
});
