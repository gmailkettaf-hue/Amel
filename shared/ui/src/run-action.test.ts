import { describe, expect, it, vi } from "vitest";
import { StaleSessionRequestError } from "./session";
import { runAction } from "./run-action";

describe("runAction", () => {
  it("runs a successful action and invokes success after the request", async () => {
    const setBusy = vi.fn();
    const setError = vi.fn();
    const onSuccess = vi.fn();
    const result = await runAction(async () => "saved", { fallbackError: "تعذر الحفظ", setBusy, setError, onSuccess });
    expect(result).toBe("saved");
    expect(setBusy.mock.calls).toEqual([[true], [false]]);
    expect(setError).toHaveBeenCalledWith("");
    expect(onSuccess).toHaveBeenCalledWith("saved");
  });

  it("reports failures, resets busy state, and skips the success callback", async () => {
    const setBusy = vi.fn();
    const setError = vi.fn();
    const onSuccess = vi.fn();
    const result = await runAction(async () => { throw new Error("network failure"); }, {
      fallbackError: "تعذر الحفظ", setBusy, setError, onSuccess,
    });
    expect(result).toBeUndefined();
    expect(setBusy.mock.calls).toEqual([[true], [false]]);
    expect(setError).toHaveBeenLastCalledWith("network failure");
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("uses the fallback message for non-Error failures", async () => {
    const setError = vi.fn();
    await runAction(async () => { throw { reason: "untrusted" }; }, {
      fallbackError: "تعذر الحفظ", setError,
    });
    expect(setError).toHaveBeenLastCalledWith("تعذر الحفظ");
  });

  it("reports a safe diagnostic when no UI error handler is provided", async () => {
    const error = new TypeError("sensitive request details");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await runAction(async () => { throw error; }, { fallbackError: "تعذر الحفظ" });
    expect(consoleError).toHaveBeenCalledWith("AMAL action failed:", "TypeError");
    expect(consoleError).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining("sensitive"));
    consoleError.mockRestore();
  });

  it("keeps stale-session failures silent", async () => {
    const setError = vi.fn();
    await runAction(async () => { throw new StaleSessionRequestError(); }, {
      fallbackError: "تعذر الحفظ", setError,
    });
    expect(setError).toHaveBeenCalledWith("");
  });

  it("does not touch UI state when the screen is already stale", async () => {
    const action = vi.fn().mockResolvedValue("saved");
    const setBusy = vi.fn();
    const setError = vi.fn();
    const onSuccess = vi.fn();
    await runAction(action, {
      fallbackError: "تعذر الحفظ",
      setBusy,
      setError,
      shouldUpdate: () => false,
      onSuccess,
    });
    expect(action).toHaveBeenCalledOnce();
    expect(setBusy).not.toHaveBeenCalled();
    expect(setError).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("does not update a screen after its lifecycle becomes stale", async () => {
    let current = true;
    const setBusy = vi.fn();
    const setError = vi.fn();
    const onSuccess = vi.fn();
    await runAction(async () => { current = false; return "saved"; }, {
      fallbackError: "تعذر الحفظ", setBusy, setError, shouldUpdate: () => current, onSuccess,
    });
    expect(onSuccess).not.toHaveBeenCalled();
    expect(setBusy).toHaveBeenCalledTimes(1);
    expect(setError).toHaveBeenCalledWith("");
  });
});
