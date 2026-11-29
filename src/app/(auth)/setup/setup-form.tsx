"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Field } from "@/components/field";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INDIAN_STATES } from "@/lib/states";
import { setupSchema } from "@/lib/validation";
import { setupAction } from "@/server/actions/auth";

type Values = z.infer<typeof setupSchema>;

export function SetupForm() {
  const form = useForm<Values>({
    resolver: zodResolver(setupSchema),
    defaultValues: { shopName: "I&Care", stateCode: "", phone: "", password: "", confirm: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await setupAction(values);
    if (res && !res.ok) {
      Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof Values, { message: m }));
      toast.error(res.error);
    }
  });

  return (
    <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
      <Field label="Shop name" htmlFor="shopName" error={errors.shopName?.message} required>
        <Input id="shopName" aria-invalid={!!errors.shopName} {...form.register("shopName")} />
      </Field>
      <Field
        label="Shop's state"
        htmlFor="stateCode"
        error={errors.stateCode?.message}
        hint="Decides CGST + SGST vs IGST on bills"
        required
      >
        <NativeSelect id="stateCode" aria-invalid={!!errors.stateCode} {...form.register("stateCode")}>
          <option value="">Select state…</option>
          {INDIAN_STATES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Shop phone" htmlFor="phone" error={errors.phone?.message}>
        <Input id="phone" inputMode="tel" {...form.register("phone")} />
      </Field>
      <Field label="Owner password" htmlFor="password" error={errors.password?.message} hint="At least 6 characters" required>
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" error={errors.confirm?.message} required>
        <Input id="confirm" type="password" autoComplete="new-password" aria-invalid={!!errors.confirm} {...form.register("confirm")} />
      </Field>
      <Button type="submit" size="lg" disabled={isSubmitting}>
        {isSubmitting ? "Setting up…" : "Create shop"}
      </Button>
    </form>
  );
}
