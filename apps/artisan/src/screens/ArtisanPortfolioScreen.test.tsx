import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ArtisanPortfolioScreen from "./ArtisanPortfolioScreen";
import type { PortfolioItem } from "../types";

const baseItem: PortfolioItem = {
  id: "portfolio-1",
  media_type: "image",
  media_url: "/artisans/a1/work.jpg",
  position: 1,
  status: "active",
  like_count: 0,
  comment_count: 0,
};

function renderScreen(portfolio: PortfolioItem[]) {
  return render(
    <ArtisanPortfolioScreen
      className="panel"
      portfolio={portfolio}
      busy={false}
      onRefresh={vi.fn()}
      onUpdate={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
}

describe("ArtisanPortfolioScreen media rendering", () => {
  it("renders safe same-origin portfolio paths", () => {
    const { container } = renderScreen([baseItem]);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/artisans/a1/work.jpg");
  });

  it("renders absolute HTTP media URLs", () => {
    const { container } = renderScreen([{ ...baseItem, media_url: "https://cdn.example/work.jpg" }]);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example/work.jpg");
  });

  it("does not render rejected media URLs", () => {
    const { container } = renderScreen([{ ...baseItem, media_url: "//attacker.example/work.jpg" }]);
    expect(screen.getByRole("img", { name: "الوسيط غير متاح" })).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
  });

  it("validates video URLs before rendering a video element", () => {
    const { container } = renderScreen([{ ...baseItem, media_type: "video", media_url: "/artisans/a1/work.mp4" }]);
    expect(container.querySelector("video")?.getAttribute("src")).toBe("/artisans/a1/work.mp4");
  });
});
