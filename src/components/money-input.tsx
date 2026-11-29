import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const MoneyInput = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  function MoneyInput({ className, ...props }, ref) {
    return (
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
          ₹
        </span>
        <Input
          ref={ref}
          inputMode="decimal"
          autoComplete="off"
          className={cn("tabular pl-6", className)}
          {...props}
        />
      </div>
    );
  },
);
