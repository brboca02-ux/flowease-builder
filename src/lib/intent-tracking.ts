 export type BlockedActionType = 
   | 'generate_ia_post' 
   | 'save_draft' 
   | 'publish_now' 
   | 'create_workflow'
   | 'generate_week_strategic';
 
 export interface UserIntent {
   id: string;
   type: BlockedActionType;
   payload: any;
   origin_route: string;
   requires_auth: boolean;
   requires_validated_profile: boolean;
   created_at: string;
 }
 
 const INTENT_STORAGE_KEY = 'autoflow_pending_intent';
 
 export function saveUserIntent(intent: Omit<UserIntent, 'id' | 'created_at'>) {
   const fullIntent: UserIntent = {
     ...intent,
     id: crypto.randomUUID(),
     created_at: new Date().toISOString()
   };
   localStorage.setItem(INTENT_STORAGE_KEY, JSON.stringify(fullIntent));
   return fullIntent;
 }
 
 export function getPendingIntent(): UserIntent | null {
   const saved = localStorage.getItem(INTENT_STORAGE_KEY);
   if (!saved) return null;
   try {
     return JSON.parse(saved);
   } catch {
     return null;
   }
 }
 
 export function clearPendingIntent() {
   localStorage.removeItem(INTENT_STORAGE_KEY);
 }