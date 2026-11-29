"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { handleActionResult } from "@/lib/form-errors";
import { changePasswordSchema } from "@/lib/validation";
import { changePasswordAction } from "@/server/actions/auth";

type Values = z.infer<typeof changePasswordSchema>;

export function PasswordForm() {
  const form = useForm<Values>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current: "", password: "", confirm: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await changePasswordAction(values);
    if (handleActionResult(form, res)) {
      toast.success("Password changed");
      form.reset();
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-3" noValidate>
      <Field label="Current password" htmlFor="current" error={errors.current?.message}>
        <Input id="current" type="password" autoComplete="current-password" {...form.register("current")} />
      </Field>
      <Field label="New password" htmlFor="new-password" error={errors.password?.message}>
        <Input id="new-password" type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm-password" error={errors.confirm?.message}>
        <Input id="confirm-password" type="password" autoComplete="new-password" {...form.register("confirm")} />
      </Field>
      <Button type="submit" variant="outline" className="justify-self-start" disabled={isSubmitting}>
        Update password
      </Button>
    </form>
  );
}
