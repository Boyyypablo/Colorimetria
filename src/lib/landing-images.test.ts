import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  LANDING_V3_IMAGES,
  V3_SPLIT_WINDOW_CALIBRATION,
} from "./landing-images";

describe("Landing V3 editorial assets & split-focus calibration", () => {
  it("resolves all 4 approved editorial PNGs inside public/landing/v3", () => {
    for (const urlPath of Object.values(LANDING_V3_IMAGES)) {
      expect(urlPath.startsWith("/landing/v3/")).toBe(true);
      const diskPath = path.join(process.cwd(), "public", urlPath);
      expect(fs.existsSync(diskPath)).toBe(true);
      expect(fs.statSync(diskPath).size).toBeGreaterThan(50_000);
    }
  });

  it("calibrates split-focus-editorial-1.png hairline inset bounds coherently", () => {
    const { width, height, x1, x2, y1, y2, insetStart, insetEnd } =
      V3_SPLIT_WINDOW_CALIBRATION;
    expect(width).toBe(864);
    expect(height).toBe(1152);
    expect(x1).toBe(172);
    expect(x2).toBe(638);
    expect(y1).toBe(40);
    expect(y2).toBe(920);
    expect(insetStart).toBe("inset(3.47% 80.09% 20.05% 19.91%)");
    expect(insetEnd).toBe("inset(3.47% 26.04% 20.05% 19.91%)");
  });
});
