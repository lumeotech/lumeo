"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuArrowLeft } from "react-icons/lu";
import { BACK_KEY } from "@/lib/chain-list";

/** From a project back to the directory, as the visitor left it. */
export default function BackLink() {
  const [query, setQuery] = useState("");
  useEffect(() => { try { setQuery(sessionStorage.getItem(BACK_KEY) ?? ""); } catch { /* the default view */ } }, []);
  return <Link href={`/hub/robinhood${query}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><LuArrowLeft aria-hidden="true" className="size-4" />Robinhood Chain Hub</Link>;
}
