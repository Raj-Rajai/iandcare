"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteRemovedAccessoryAction } from "@/server/actions/accessories";
import { deleteSoldMobileAction } from "@/server/actions/mobiles";

/** Trash button on the "Sold" mobiles and "Removed" accessories lists: deletes the item for good. */
export function DeleteForeverButton({ kind, id, name }: { kind: "mobile" | "accessory"; id: number; name: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      title={`Delete ${name} for good?`}
      description={
        kind === "mobile"
          ? "This sold phone is removed from the database completely. Bills it's on stay exactly as they are, but if one of those bills is cancelled later, the phone won't come back into stock. This can't be undone."
          : "This item and its stock history are removed from the database completely. Bills it's on stay exactly as they are, but if one of those bills is cancelled later, its quantity won't come back into stock. This can't be undone."
      }
      confirmLabel="Delete for good"
      variant="ghost"
      size="icon-sm"
      onConfirm={async () => {
        const res = kind === "mobile" ? await deleteSoldMobileAction(id) : await deleteRemovedAccessoryAction(id);
        if (!res.ok) {
          toast.error(res.error);
          return false;
        }
        toast.success(`${name} deleted`);
        router.refresh();
      }}
    >
      <Trash2 className="text-destructive" />
      <span className="sr-only">Delete {name}</span>
    </ConfirmButton>
  );
}
