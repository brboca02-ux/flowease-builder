import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CreativeCard } from "../CreativeCard";
import type { BatchSlotEvent } from "@/lib/acelera-api";

describe("CreativeCard - Render Regression", () => {
  it("Scenario 1: Should normalize imageUrl from different fields", async () => {
    const slot: any = {
      index: 0,
      status: "completed",
      media_url: "https://example.com/image.png"
    };
    
    render(<CreativeCard slot={slot} onPreview={() => {}} />);
    
    // Check if resolveImageUrl and isImageUrl logic allows rendering
    const img = screen.queryByRole("img");
    expect(img).toBeTruthy();
    expect(img?.getAttribute("src")).toBe("https://example.com/image.png");
  });

  it("Scenario 2: Should show error message when imageUrl is invalid but present", async () => {
    const slot: BatchSlotEvent = {
      index: 1,
      status: "completed",
      imageUrl: "not-an-image-url"
    };
    
    render(<CreativeCard slot={slot} onPreview={() => {}} />);
    
    // isImageUrl("not-an-image-url") should be false
    // It should fallback to error state if it's not a deterministic type
    expect(screen.queryByText(/Conteúdo Gerado/i)).toBeTruthy();
  });

  it("Scenario 3: Should render deterministic content if imageUrl is missing", async () => {
    const slot: BatchSlotEvent = {
      index: 2,
      status: "completed",
      resultContent: {
        type: "deterministic",
        headline: "TEST HEADLINE",
        content: "Test Content"
      }
    };
    
    render(<CreativeCard slot={slot} onPreview={() => {}} />);
    
    expect(screen.getByText("TEST HEADLINE")).toBeTruthy();
  });
});
