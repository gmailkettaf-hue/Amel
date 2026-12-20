import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";

describe("customer application shell", () => {
  it("renders the Arabic AMAL application shell", () => {
    const markup = renderToStaticMarkup(<App />);
    expect(markup).toContain("أمال");
    expect(markup).toContain("مساحة الزبون");
  });
});
