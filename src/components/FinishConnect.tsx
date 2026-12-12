"use client";

import { useEffect, useRef, useState } from "react";
import { finishConnect } from "@/lib/byok";

export default function FinishConnect() {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false); // the code works once, and React runs effects twice in development
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const search = location.search;
    history.replaceState(null, "", "/connect"); // the code doesn't stay in the address or the history
    finishConnect(search).then((back) => location.replace(back), (e: Error) => setError(e.message));
  }, []);
  return <p role={error ? "alert" : "status"} className="text-lg text-muted-foreground">{error ?? "One moment. Your key is saved in this browser only."}</p>;
}
