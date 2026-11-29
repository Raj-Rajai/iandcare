"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/confirm-button";
import { Button } from "@/components/ui/button";
import { deleteCustomerAction } from "@/server/actions/customers";

export function CustomerActions({ id, canDelete }: { id: number; canDelete: boolean }) {
  const router = useRouter();
  return (
    <>
      {canDelete && (
        <ConfirmButton
          title="Delete this customer?"
          description="This removes the customer and their saved Aadhaar details. It can't be undone."
          variant="ghost"
          onConfirm={async () => {
            const res = await deleteCustomerAction(id);
            if (!res.ok) {
              toast.error(res.error);
              return false;
            }
            toast.success("Customer deleted");
            router.push("/customers");
          }}
        >
          <Trash2 />
          Delete
        </ConfirmButton>
      )}
      <Button variant="outline" asChild>
        <Link href={`/customers/${id}/edit`}>
          <Pencil />
          Edit
        </Link>
      </Button>
    </>
  );
}
