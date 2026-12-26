import { describe, expect, it } from "vitest";

import { LIVE_FROM_MS, LIVE_UNTIL_MS, livePhase } from "./live-stream";

const start = "2027-02-14T11:00:00.000Z";
const at = (offsetMs: number) => new Date(start).getTime() + offsetMs;

describe("livePhase", () => {
  it("is always playable without a ceremony time or before mounting", () => {
    expect(livePhase(null, Date.now())).toBe("anytime");
    expect(livePhase(start, null)).toBe("anytime");
  });

  it("goes soon, live from 30 minutes before, then the recording after 5 hours", () => {
    expect(livePhase(start, at(-LIVE_FROM_MS - 1))).toBe("soon");
    expect(livePhase(start, at(-LIVE_FROM_MS))).toBe("live");
    expect(livePhase(start, at(0))).toBe("live");
    expect(livePhase(start, at(LIVE_UNTIL_MS))).toBe("live");
    expect(livePhase(start, at(LIVE_UNTIL_MS + 1))).toBe("after");
  });
});
