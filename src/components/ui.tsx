// Design system: shared UI primitives (server-safe — no hooks).
// Use these instead of hand-styled buttons or plain underlined links.

import Link from "next/link";
import { Globe, Smartphone, type LucideIcon } from "lucide-react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------- Form controls ----------

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 transition-colors hover:border-slate-400 focus:border-accent-500 focus:ring-2 focus:ring-accent-100 focus:outline-none aria-[invalid=true]:border-red-400 aria-[invalid=true]:focus:ring-red-100";

export const selectClass = `${inputClass} pr-8`;

// ---------- Buttons ----------

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dangerOutline";
type Size = "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent-600 text-white shadow-sm hover:bg-accent-700",
  secondary: "border border-slate-300 bg-white text-slate-700 shadow-sm hover:border-slate-400 hover:bg-slate-50",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  danger: "bg-red-600 text-white shadow-sm hover:bg-red-700",
  dangerOutline: "border border-slate-300 bg-white text-red-600 shadow-sm hover:border-red-300 hover:bg-red-50 hover:text-red-700",
};
const SIZES: Record<Size, string> = {
  sm: "gap-1.5 rounded-lg px-2.5 py-1.5 text-xs",
  md: "gap-2 rounded-lg px-3.5 py-2 text-sm",
};

/** Class string for a button (also used on <Link>/<a>). */
export function btn(variant: Variant = "secondary", size: Size = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    extra,
  );
}

/** Backward-compatible map used across the app. */
export const buttonClass = {
  primary: btn("primary"),
  secondary: btn("secondary"),
  ghost: btn("ghost"),
  danger: btn("danger"),
};

type ButtonProps = {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  className?: string;
  children?: React.ReactNode;
} & (
  | ({ href: string; download?: boolean } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">)
  | ({ href?: undefined } & React.ButtonHTMLAttributes<HTMLButtonElement>)
);

/** Button or link that looks like a button. `download` → plain <a>. */
export function Button({ variant = "secondary", size = "md", icon: Icon, className, children, ...rest }: ButtonProps) {
  const cls = btn(variant, size, className);
  const iconEl = Icon ? <Icon aria-hidden className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} /> : null;
  if ("href" in rest && rest.href !== undefined) {
    const { href, download, ...a } = rest;
    return download ? (
      <a href={href} download className={cls} {...a}>
        {iconEl}
        {children}
      </a>
    ) : (
      <Link href={href} className={cls} {...a}>
        {iconEl}
        {children}
      </Link>
    );
  }
  const { type = "button", ...b } = rest as React.ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={type} className={cls} {...b}>
      {iconEl}
      {children}
    </button>
  );
}

/**
 * Icon-only button with a tooltip (on hover AND keyboard focus) and an
 * accessible name. tone="danger" stays neutral until hover/focus.
 */
export function IconButton({
  label,
  icon: Icon,
  tone = "neutral",
  className,
  ...rest
}: { label: string; icon: LucideIcon; tone?: "neutral" | "danger" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <span className="group/tip relative inline-flex">
      <button
        type="button"
        aria-label={label}
        className={cx(
          "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors disabled:pointer-events-none disabled:opacity-40",
          tone === "danger"
            ? "hover:bg-red-50 hover:text-red-600 focus-visible:text-red-600"
            : "hover:bg-slate-100 hover:text-slate-700 focus-visible:text-slate-700",
          className,
        )}
        {...rest}
      >
        <Icon aria-hidden className="h-4 w-4" />
      </button>
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium whitespace-nowrap text-white opacity-0 shadow-pop transition-opacity group-hover/tip:opacity-100 group-has-[:focus-visible]/tip:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

// ---------- Badges ----------

export type BadgeTone = "gray" | "accent" | "red" | "orange" | "amber" | "sky" | "emerald" | "violet" | "outline";

const BADGE_TONES: Record<BadgeTone, string> = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200",
  accent: "bg-accent-50 text-accent-700 ring-accent-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  orange: "bg-orange-50 text-orange-700 ring-orange-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  outline: "bg-white text-slate-500 ring-slate-300 ring-dashed",
};

export function Badge({
  tone = "gray",
  icon: Icon,
  className,
  children,
}: {
  tone?: BadgeTone;
  icon?: LucideIcon;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        BADGE_TONES[tone],
        className,
      )}
    >
      {Icon && <Icon aria-hidden className="h-3 w-3" />}
      {children}
    </span>
  );
}

export function TypeBadge({ type }: { type: "WEB" | "MOBILE" }) {
  return type === "WEB" ? (
    <Badge tone="sky" icon={Globe}>
      Web
    </Badge>
  ) : (
    <Badge tone="violet" icon={Smartphone}>
      Mobile
    </Badge>
  );
}

// ---------- Layout ----------

export function Card({ className, children, as: As = "div" }: { className?: string; children: React.ReactNode; as?: "div" | "section" | "header" | "li" }) {
  return <As className={cx("rounded-xl border border-slate-200/80 bg-white shadow-card", className)}>{children}</As>;
}

export function CardHeader({
  title,
  subtitle,
  icon: Icon,
  actions,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent-50 text-accent-600">
            <Icon aria-hidden className="h-4 w-4" />
          </span>
        )}
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  breadcrumb,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumb?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      {breadcrumb && <div className="mb-2">{breadcrumb}</div>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Breadcrumb trail: items with href are links, the last one is the current page. */
export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          {i > 0 && <span aria-hidden className="text-slate-300">/</span>}
          {it.href ? (
            <Link href={it.href} className="rounded transition-colors hover:text-accent-700">
              {it.label}
            </Link>
          ) : (
            <span aria-current="page" className="font-medium text-slate-900">
              {it.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-accent-50 text-accent-600">
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      <p className="mt-3 font-medium text-slate-800">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Toggle chip for filters. */
export function chipClass(active: boolean) {
  return cx(
    "rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors",
    active ? "bg-accent-600 text-white ring-accent-600" : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50 hover:text-slate-900",
  );
}

// ---------- Field ----------

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}
