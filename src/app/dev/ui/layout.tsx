import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "UI kit (development)",
  robots: { index: false, follow: false },
};

/** Development-only routes: they return 404 in production builds. */
export default function DevLayout({ children }: LayoutProps<"/dev/ui">) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
