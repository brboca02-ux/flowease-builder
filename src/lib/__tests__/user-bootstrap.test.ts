 import { describe, it, expect, vi, beforeEach } from "vitest";
 import { bootstrapUserProfile } from "../user-bootstrap";
 import { supabase } from "@/integrations/supabase/client";
 
 // Mock do supabase
 vi.mock("@/integrations/supabase/client", () => ({
   supabase: {
     from: vi.fn(() => ({
       upsert: vi.fn(() => ({
         select: vi.fn(() => ({
           maybeSingle: vi.fn()
         }))
       })),
       select: vi.fn(() => ({
         eq: vi.fn(() => ({
           maybeSingle: vi.fn()
         }))
       }))
     }))
   }
 }));
 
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
       .mockResolvedValueOnce({ data: { display_name: "Test User" }, error: null }) // content_profile upsert
 
     // Ajuste do mock para lidar com as chamadas sequenciais
     (supabase.from as any).mockImplementation(() => ({
       upsert: vi.fn().mockReturnThis(),
       select: vi.fn().mockReturnThis(),
       eq: vi.fn().mockReturnThis(),
       maybeSingle: mockMaybeSingle
     }));
 
     const result = await bootstrapUserProfile(mockUser as any);
 
     expect(result.success).toBe(true);
     expect(supabase.from).toHaveBeenCalledWith("profiles");
     expect(supabase.from).toHaveBeenCalledWith("user_content_profile");
   });
 
   it("should handle failures gracefully", async () => {
     const mockMaybeSingle = vi.fn().mockResolvedValueOnce({ data: null, error: { message: "DB Error" } });
 
     (supabase.from as any).mockImplementation(() => ({
       upsert: vi.fn().mockReturnThis(),
       select: vi.fn().mockReturnThis(),
       maybeSingle: mockMaybeSingle
     }));
 
     const result = await bootstrapUserProfile(mockUser as any);
 
     expect(result.success).toBe(false);
     expect(result.error).toBe("DB Error");
   });
 });