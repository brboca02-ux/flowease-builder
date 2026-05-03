 import { z } from 'zod';
 
 export const BlockedActionTypeSchema = z.enum([
   'generate_ia_post',
   'save_draft',
   'publish_now',
   'create_workflow',
   'generate_week_strategic'
 ]);
 
 export type BlockedActionType = z.infer<typeof BlockedActionTypeSchema>;
 
 // Schemas for action payloads to ensure validity and remove excess/sensitive data
 const GenerateIAPostPayloadSchema = z.object({
   referenceImageUrl: z.string().url().nullable().optional(),
   basePrompt: z.string().max(2000).optional(),
   productInfo: z.string().max(800).optional(),
   variations: z.array(z.string().max(200)).optional(),
   count: z.number().min(1).max(48).optional(),
   pain: z.string().max(500).optional(),
   offer: z.string().max(500).optional()
 });
 
 const UserIntentPayloadSchema = z.union([
   GenerateIAPostPayloadSchema,
   z.record(z.any()) // Fallback for other simple actions
 ]);
 
 export const UserIntentSchema = z.object({
   id: z.string().uuid(),
   type: BlockedActionTypeSchema,
   payload: UserIntentPayloadSchema,
   origin_route: z.string().startsWith('/'),
   requires_auth: z.boolean(),
   requires_validated_profile: z.boolean(),
   created_at: z.string().datetime()
 });
 
 export type UserIntent = z.infer<typeof UserIntentSchema>;
 
 const INTENT_STORAGE_KEY = 'autoflow_pending_intent';
 
 const INTENT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
 
 export function saveUserIntent(intent: Omit<UserIntent, 'id' | 'created_at'>) {
   try {
     // Pre-sanitize payload if it's a known type
     let cleanPayload = intent.payload;
     if (intent.type === 'generate_ia_post') {
       cleanPayload = GenerateIAPostPayloadSchema.parse(intent.payload);
     }
 
     const fullIntent: UserIntent = {
       ...intent,
       payload: cleanPayload,
       id: crypto.randomUUID(),
       created_at: new Date().toISOString()
     };
 
     // Final validation of the whole object
     UserIntentSchema.parse(fullIntent);
     
     localStorage.setItem(INTENT_STORAGE_KEY, JSON.stringify(fullIntent));
     return fullIntent;
   } catch (err) {
     console.error("[IntentTracking] Failed to save intent:", err);
     return null;
   }
 }
 
 export function getPendingIntent(): UserIntent | null {
   const saved = localStorage.getItem(INTENT_STORAGE_KEY);
   if (!saved) return null;
 
   try {
     const intent = JSON.parse(saved);
     
     // 1. Check expiration (TTL)
     const createdAt = new Date(intent.created_at).getTime();
     if (Date.now() - createdAt > INTENT_TTL_MS) {
       console.warn("[IntentTracking] Intent expired, clearing.");
       clearPendingIntent();
       return null;
     }
 
     // 2. Validate Schema
     const validated = UserIntentSchema.safeParse(intent);
     if (!validated.success) {
       console.warn("[IntentTracking] Invalid intent schema, clearing.", validated.error);
       clearPendingIntent();
       return null;
     }
 
     return validated.data;
   } catch (err) {
     console.error("[IntentTracking] Failed to retrieve intent:", err);
     clearPendingIntent();
     return null;
   }
 }
 
 export function clearPendingIntent() {
   localStorage.removeItem(INTENT_STORAGE_KEY);
 }