import { FAQS } from "./content";
import { Icon } from "@/components/icons";

/** Native <details> disclosure: keyboard and screen-reader support without JavaScript. */
export function Faq() {
  return (
    <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface">
      {FAQS.map((item, index) => (
        <details key={item.question} className="group" open={index === 0}>
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
            <span className="font-heading text-lg font-semibold text-fg sm:text-xl">
              {item.question}
            </span>
            <span className="flex shrink-0 text-fg-secondary group-open:hidden">
              <Icon name="plus" />
            </span>
            <span className="hidden shrink-0 text-fg-secondary group-open:flex">
              <Icon name="minus" />
            </span>
          </summary>
          <p className="px-5 pb-5 text-fg-secondary text-pretty sm:px-6">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
