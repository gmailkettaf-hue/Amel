import type { View } from "./types";

/** Navigates to a customer dashboard view and resets the scroll position. */
export function createCustomerNavigation(setView: (view: View) => void) {
  return (next: View): void => {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
}
