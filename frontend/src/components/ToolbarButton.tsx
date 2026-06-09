import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: ReactNode;
  label: string;
};

export function ToolbarButton({ icon, label, className = "", ...props }: Props) {
  return (
    <button
      title={label}
      aria-label={label}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/10 bg-white/5 text-ink transition hover:border-accent/60 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
      {...props}
    >
      {icon}
    </button>
  );
}
