// Sem "use client" — ver money.tsx.
import { cn } from "@/lib/cn";
import type { ReactNode } from "react";

interface LedeProps {
  eyebrow?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  variant?: "hero" | "plain";
  className?: string;
  /** 2 quando a Lede abre uma vista dentro de uma página que já tem o seu h1. */
  nivel?: 1 | 2;
}

export function Lede({
  eyebrow,
  title,
  children,
  actions,
  variant = "hero",
  className,
  nivel = 1,
}: LedeProps) {
  const hero = variant === "hero";
  const Titulo = nivel === 1 ? "h1" : "h2";
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3",
        hero && "animate-rise items-end gap-6",
        className,
      )}
    >
      {/* Base de 16rem: com `flex-1` (base 0) o título nunca quebrava linha antes dos botões e,
          no telemóvel, ficava numa coluna estreita com o "Exportar" ao lado. */}
      <div className="min-w-0 flex-[1_1_16rem]">
        {eyebrow && (
          <p className="text-xs font-semibold text-tinta-2">{eyebrow}</p>
        )}
        <Titulo
          className={cn(
            "font-display font-bold text-tinta",
            hero
              ? "mt-1.5 text-[26px] leading-[1.2] tracking-[-0.02em] md:text-[30px]"
              : "text-xl tracking-tight md:text-2xl",
          )}
        >
          {title}
        </Titulo>
        {children && (
          <p
            className={cn(
              "mt-2 text-tinta-2",
              hero ? "max-w-[65ch] text-[15px] leading-relaxed text-pretty" : "text-[15px]",
            )}
          >
            {children}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
