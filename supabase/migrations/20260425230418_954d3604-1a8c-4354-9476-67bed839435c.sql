-- Set search_path for functions to prevent search path hijacking
ALTER FUNCTION public.is_admin() SET search_path = public;
ALTER FUNCTION public.get_system_health_dashboard() SET search_path = public;
