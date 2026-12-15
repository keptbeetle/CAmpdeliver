"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, MapPin, UtensilsCrossed } from "lucide-react";

import { cn } from "@acme/ui";

const sections = [
  { href: "/admin/canteens", label: "Canteens", icon: UtensilsCrossed },
  { href: "/admin/landmarks", label: "Landmarks", icon: MapPin },
  { href: "/admin/payments", label: "Orders", icon: ClipboardList },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="campus-admin text-foreground mx-auto w-full max-w-6xl">
      <nav
        aria-label="Campus administration"
        className="border-border bg-card mx-4 mt-4 flex flex-wrap gap-1 rounded-2xl border p-1 sm:mx-6"
      >
        {sections.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={cn(
              "focus-visible:outline-ring flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:transition-colors",
              pathname === href
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
