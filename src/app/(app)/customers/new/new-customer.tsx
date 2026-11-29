"use client";

import { useRouter } from "next/navigation";
import { CustomerForm } from "@/components/customer-form";

export function NewCustomer({ defaultStateCode }: { defaultStateCode: string }) {
  const router = useRouter();
  return (
    <CustomerForm
      customer={null}
      defaultStateCode={defaultStateCode}
      onSaved={(c) => router.push(`/customers/${c.id}`)}
    />
  );
}
