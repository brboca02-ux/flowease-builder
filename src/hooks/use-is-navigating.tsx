import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";

/**
 * Returns true while the router is mid-navigation.
 * Use to disable buttons that would otherwise queue many redundant navigations.
 */
export function useIsNavigating(): boolean {
  const router = useRouter();
  const [isNavigating, setIsNavigating] = useState(false);

  useEffect(() => {
    const unsubBefore = router.subscribe("onBeforeNavigate", () => {
      setIsNavigating(true);
    });
    const unsubResolved = router.subscribe("onResolved", () => {
      setIsNavigating(false);
    });
    return () => {
      unsubBefore();
      unsubResolved();
    };
  }, [router]);

  return isNavigating;
}
