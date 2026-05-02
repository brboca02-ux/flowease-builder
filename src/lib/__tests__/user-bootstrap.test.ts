 import { describe, it, expect, vi, beforeEach } from "vitest";
 import { bootstrapUserProfile } from "../user-bootstrap";
 import { supabase } from "@/integrations/supabase/client";
 
 // Mock simplificado e reconfigurável
 vi.mock("@/integrations/supabase/client", () => {
   const mockFrom = vi.fn();
   return {
     supabase: {
       from: mockFrom,
       auth: {
         getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-123" } } })
       }
     }
   };
 });
 
 describe("user-bootstrap logic", () => {
   const mockUser = {
     id: "user-123",
     email: "test@example.com",
     user_metadata: { full_name: "Test User" }
   };
 
   beforeEach(() => {
     vi.clearAllMocks();
   });
 
   it("should create profiles and content profile with defaults", async () => {
     const mockMaybeSingle = vi.fn()
       .mockResolvedValueOnce({ data: { display_name: "Test User" }, error: null }) // profiles upsert
       .mockResolvedValueOnce({ data: { user_id: "user-123" }, error: null }); // content_profile upsert
 
     (supabase.from as any).mockReturnValue({
       upsert: vi.fn().mockReturnThis(),
       select: vi.fn().mockReturnThis(),
       eq: vi.fn().mockReturnThis(),
       maybeSingle: mockMaybeSingle
     });
 
     const result = await bootstrapUserProfile(mockUser as any);
 
     expect(result.success).toBe(true);
     expect(supabase.from).toHaveBeenCalledWith("profiles");
     expect(supabase.from).toHaveBeenCalledWith("user_content_profile");
   });
 
   it("should handle failures gracefully", async () => {
     const mockMaybeSingle = vi.fn().mockResolvedValueOnce({ data: null, error: { message: "DB Error" } });
 
     (supabase.from as any).mockReturnValue({
       upsert: vi.fn().mockReturnThis(),
       select: vi.fn().mockReturnThis(),
       maybeSingle: mockMaybeSingle
     });
 
     const result = await bootstrapUserProfile(mockUser as any);
 
     expect(result.success).toBe(false);
     expect(result.error).toBe("DB Error");
   });
 });