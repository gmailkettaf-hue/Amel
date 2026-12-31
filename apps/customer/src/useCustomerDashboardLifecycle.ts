import { useEffect, useRef } from "react";

/** Tracks dashboard mount state and invalidates in-flight request generations on unmount. */
export function useCustomerDashboardLifecycle() {
  const requestsLoadRef = useRef(0);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestsLoadRef.current += 1;
    };
  }, []);

  return { requestsLoadRef, mountedRef };
}
