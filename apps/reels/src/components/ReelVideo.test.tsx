import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import ReelVideo from "./ReelVideo";

type ObserverCallback = IntersectionObserverCallback;

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  readonly root = null;
  readonly rootMargin = "0px";
  readonly thresholds = [0, 0.65];
  private targets = new Set<Element>();

  constructor(private readonly callback: ObserverCallback) {
    MockIntersectionObserver.instances.push(this);
  }

  observe(target: Element) { this.targets.add(target); }
  unobserve(target: Element) { this.targets.delete(target); }
  disconnect() { this.targets.clear(); }
  takeRecords(): IntersectionObserverEntry[] { return []; }
  trigger(target: Element, ratio: number) {
    this.callback([{
      target,
      isIntersecting: ratio > 0,
      intersectionRatio: ratio,
    } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

afterEach(() => {
  cleanup();
  MockIntersectionObserver.instances = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ReelVideo playback", () => {
  it("starts muted playback only after most of the video is visible", async () => {
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));

    const activeVideoRef = { current: null as HTMLVideoElement | null };
    const { container } = render(
      <ReelVideo src="https://cdn.example/reel.mp4" reelId="01JGFJJ8M3V2X7K1W8Q9A0B2C3" title="Reel" activeVideoRef={activeVideoRef} onPlay={vi.fn()} />,
    );
    const video = container.querySelector("video")!;
    const observer = MockIntersectionObserver.instances[0]!;

    observer.trigger(video, 0.5);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();

    observer.trigger(video, 0.7);
    await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1));
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(activeVideoRef.current).toBe(video);
  });

  it("pauses when the video leaves the visibility threshold", () => {
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));

    const activeVideoRef = { current: null as HTMLVideoElement | null };
    const { container } = render(
      <ReelVideo src="https://cdn.example/reel.mp4" reelId="01JGFJJ8M3V2X7K1W8Q9A0B2C3" title="Reel" activeVideoRef={activeVideoRef} onPlay={vi.fn()} />,
    );
    const video = container.querySelector("video")!;
    const observer = MockIntersectionObserver.instances[0]!;
    observer.trigger(video, 0.8);
    observer.trigger(video, 0.1);

    expect(pause).toHaveBeenCalled();
    expect(activeVideoRef.current).toBeNull();
  });

  it("does not auto-play when reduced motion is requested", () => {
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));

    const activeVideoRef = { current: null as HTMLVideoElement | null };
    const { container } = render(
      <ReelVideo src="https://cdn.example/reel.mp4" reelId="01JGFJJ8M3V2X7K1W8Q9A0B2C3" title="Reel" activeVideoRef={activeVideoRef} onPlay={vi.fn()} />,
    );
    const video = container.querySelector("video")!;
    MockIntersectionObserver.instances[0]?.trigger(video, 1);

    expect(play).not.toHaveBeenCalled();
  });
});
