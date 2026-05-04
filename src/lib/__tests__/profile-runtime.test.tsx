 import { describe, it, expect, vi, beforeEach } from "vitest";
 import { renderHook, act } from "@testing-library/react";
 import { useUpsertContentProfile } from "../agenda-api";
 import { ProfilePayloadSchema, normalizeProfilePayload } from "../profile-schema";
 import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
 import React from "react";
 import { supabase } from "@/integrations/supabase/client";
 
 vi.mock("@/integrations/supabase/client", () => ({
   supabase: {
     rpc: vi.fn(),
     auth: {
       getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-123" } } })
     }
   }
 }));
 
 const queryClient = new QueryClient();
 const wrapper = ({ children }: { children: React.ReactNode }) => (
   <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
 );
 
 describe("Profile Runtime & Schema Validation", () => {
   beforeEach(() => {
     vi.clearAllMocks();
   });
 
   it("should normalize payload and remove obsolete fields", () => {
     const dirtyData = {
       company_name: "Test",
       voice_tone: "Funny", // Obsolete
       communication_tone: "Professional",
       site_url: "example.com", // Missing protocol
       monitored_keywords: "ai, tech" // String instead of array
     };
 
     const clean = normalizeProfilePayload(dirtyData);
     
     expect(clean.voice_tone).toBeUndefined();
     expect(clean.communication_tone).toBe("Professional");
     expect(clean.site_url).toBe("https://example.com");
     expect(clean.monitored_keywords).toEqual(["ai", "tech"]);
   });
 
   it("should block invalid communication_tone", () => {
     const result = ProfilePayloadSchema.safeParse({ communication_tone: "" });
     expect(result.success).toBe(false);
   });
 
   it("should block invalid site_url", () => {
     const result = ProfilePayloadSchema.safeParse({ site_url: "not-a-url" });
     expect(result.success).toBe(false);
   });
 
   it("should allow empty site_url", () => {
     const result = ProfilePayloadSchema.safeParse({ site_url: "" });
     expect(result.success).toBe(true);
   });
 
   it("should allow valid profile data", () => {
     const validData = {
       company_name: "Lovable Corp",
       niche: "AI Development",
       core_offer: "Building apps with agents",
       target_audience: "Developers and Founders",
       communication_tone: "Innovative",
       primary_cta: "Try Now",
       short_description: "The best way to build web apps with AI.",
       monitored_keywords: ["ai", "low-code"],
       services_list: ["web development"]
     };
     
     const result = ProfilePayloadSchema.safeParse(validData);
     expect(result.success).toBe(true);
   });
 });