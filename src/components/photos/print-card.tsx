"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect } from "react";

import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";

import { autoPrimary } from "./photo-parts";

/**
 * The A5 "Share the Memories" card (Stitch print preview), sized for paper.
 * The browser's print dialog opens once the page has drawn.
 */
export function PrintCard({
  url,
  eyebrow,
  title,
  details,
  body,
}: {
  url: string;
  eyebrow: string;
  title: string;
  details: string | null;
  body: string;
}) {
  useEffect(() => {
    const timer = setTimeout(() => window.print(), 600);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main
      data-theme="light"
      className="flex min-h-dvh flex-col items-center gap-6 bg-subtle py-8 print:block print:bg-white print:py-0"
    >
      <style>{"@page { size: A5 portrait; margin: 0; }"}</style>
      <button
        type="button"
        onClick={() => window.print()}
        className={cn(autoPrimary, "px-6 print:hidden")}
      >
        <Icon name="print" size={18} />
        Print card
      </button>
      <article className="flex aspect-[148/210] w-[148mm] max-w-full flex-col items-center justify-between border-[3px] border-primary bg-background p-[10mm] text-center outline outline-1 outline-offset-[-7mm] outline-primary/60 print:max-w-none">
        <div className="flex flex-col items-center gap-2 pt-[6mm]">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-fg-secondary">
            {eyebrow}
          </p>
          <h1 className="font-heading text-[26pt] font-semibold leading-tight text-fg">{title}</h1>
          {details && <p className="text-sm text-fg-secondary">{details}</p>}
        </div>
        <span className="rounded-lg bg-white p-[4mm]">
          <QRCodeSVG
            value={url}
            size={240}
            marginSize={0}
            fgColor="#2B2224"
            title="Scan to open the gallery"
          />
        </span>
        <p className="max-w-[100mm] pb-[6mm] text-[12pt] text-cocoa">{body}</p>
      </article>
    </main>
  );
}
