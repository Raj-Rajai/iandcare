"use client";

import { useRouter } from "next/navigation";
import { CustomerForm, type CustomerFormData } from "@/components/customer-form";

export function EditCustomer({ customer }: { customer: CustomerFormData }) {
  const router = useRouter();
  return <CustomerForm customer={customer} onSaved={(c) => router.push(`/customers/${c.id}`)} />;
}
