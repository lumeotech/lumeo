"use client";

import { useEffect, useState } from "react";

/** True after the first client render: animated players mount then, and the static SVG is shown before that. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}
