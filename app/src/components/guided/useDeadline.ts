import { useEffect, useState } from "react";

// Re-evaluate on return from a suspended tab, and re-arm long waits
// rather than overflowing the browser's signed 32-bit timer.
export function useDeadline(end: number | undefined) {
  const [,refresh] = useState(0);
  useEffect(()=>{
    if (end===undefined || !Number.isFinite(end)) return;
    let timer: ReturnType<typeof setTimeout>;
    const check=()=>refresh(n=>n+1);
    const schedule=()=>{
      const left=end-Date.now();
      if (left>0) timer=setTimeout(schedule,Math.min(2_147_483_647,left));
      else check();
    };
    schedule();
    window.addEventListener("pageshow",check);
    document.addEventListener("visibilitychange",check);
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener("pageshow",check);
      document.removeEventListener("visibilitychange",check);
    };
  },[end]);
}
