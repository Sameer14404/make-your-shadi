import { describe, expect, it } from "vitest";

import { youtubeVideoId } from "./schemas";

describe("youtubeVideoId", () => {
  it("reads watch, short, live, embed and shorts links", () => {
    for (const link of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=10",
      "https://youtu.be/dQw4w9WgXcQ?si=x",
      "https://www.youtube.com/live/dQw4w9WgXcQ",
      "https://youtube.com/embed/dQw4w9WgXcQ",
      "https://youtube.com/shorts/dQw4w9WgXcQ",
    ]) {
      expect(youtubeVideoId(link)).toBe("dQw4w9WgXcQ");
    }
  });

  it("refuses anything that isn't a YouTube video", () => {
    for (const link of [
      "javascript:alert(1)",
      "https://evil.test/watch?v=dQw4w9WgXcQ",
      "https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ",
      "https://www.youtube.com/channel/abc",
      "https://youtu.be/short",
      "not a link",
    ]) {
      expect(youtubeVideoId(link)).toBeNull();
    }
  });
});
