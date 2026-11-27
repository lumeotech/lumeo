"use client";

import { useState } from "react";
import Link from "next/link";
import { MenuIcon } from "lucide-react";
import { Wordmark } from "@/components/Chrome";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DocsSidebar, type DocNavGroup } from "./DocsParts";

/** Full-width docs bar: brand, a few links, and the docs navigation in a sheet on small screens. */
export default function DocsHeader({ groups }: { groups: DocNavGroup[] }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 bg-background/80 shadow-[0_1px_0_rgba(0,0,0,0.06)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-4 px-4 sm:px-6">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open docs menu"><MenuIcon /></Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 overflow-y-auto">
            <SheetHeader><SheetTitle>Docs</SheetTitle></SheetHeader>
            <div className="px-2 pb-6"><DocsSidebar groups={groups} onNavigate={() => setOpen(false)} /></div>
          </SheetContent>
        </Sheet>
        <Wordmark here="docs" />
        <nav className="ml-auto flex items-center gap-1" aria-label="Site">
          <Button variant="ghost" size="sm" className="hidden text-muted-foreground sm:inline-flex" asChild><Link href="/#how">How it works</Link></Button>
          <Button variant="ghost" size="sm" className="hidden text-muted-foreground sm:inline-flex" asChild><Link href="/#status">Status</Link></Button>
          <Button size="sm" className="rounded-full px-4" asChild><Link href="/">Back to site</Link></Button>
        </nav>
      </div>
    </header>
  );
}
