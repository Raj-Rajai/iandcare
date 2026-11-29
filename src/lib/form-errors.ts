import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import type { ActionResult } from "./action-result";

/** Show server-side validation errors on the matching fields, plus a toast. Returns true on success. */
export function handleActionResult<T extends FieldValues, R>(
  form: UseFormReturn<T>,
  res: ActionResult<R> | undefined,
): res is { ok: true; data: R } {
  if (!res) return false;
  if (res.ok) return true;
  for (const [field, message] of Object.entries(res.fieldErrors ?? {})) {
    form.setError(field as Path<T>, { message });
  }
  toast.error(res.error);
  return false;
}
