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
    render(<SupportCenter request={request as unknown as SupportRequest} />);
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
    render(<SupportCenter request={request as unknown as SupportRequest} admin />);
    await user.click(await screen.findByRole("button", { name: /مشكلة في الحساب/ }));
    expect(await screen.findByText("أحتاج مساعدة")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("حالة الطلب"), "closed");
    await waitFor(() => expect(request).toHaveBeenCalledWith(
      "/api/v1/admin/support/cases/" + supportCase.id + "/status",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ status: "closed" }) }),
    ));
  });
});
