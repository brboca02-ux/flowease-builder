import { supabase } from "../src/integrations/supabase/client";

async function debugAuth() {
  const { data: { session } } = await supabase.auth.getSession();
  console.log("Session exists:", !!session);
  console.log("Role:", session?.user?.role || "anon");
  
  const { data, error } = await supabase.from('trend_automation_runs').insert([{ 
    status: 'running', 
    sources_attempted: ['test'],
    trigger_type: 'manual'
  }]).select();
  
  if (error) {
    console.error("Insert Error:", error);
  } else {
    console.log("Insert Success:", data);
  }
}

debugAuth().catch(console.error);
