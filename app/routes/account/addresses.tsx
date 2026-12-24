import { useEffect, useRef, useState } from "react";
import { data, useFetcher } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { FormField } from "~/components/form-field";
import { SubmitButton } from "~/components/submit-button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select";
import { useFormErrors } from "~/hooks/use-form-errors";
import { getUser } from "~/lib/auth.server";
import { addressSchema, optionalPhone } from "~/lib/checkout";
import { PROVINCES } from "~/lib/constants";
import { sessionContext } from "~/lib/context.server";
import { type FieldErrors, parseForm } from "~/lib/forms.server";
import { type Db, must } from "~/lib/supabase.server";
import type { Route } from "./+types/addresses";

async function findCustomer(db: Db, userId: string) {
  return must(await db.from("customers").select("id, first_name, last_name, phone").eq("user_id", userId).single());
}

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(sessionContext);
  const customer = await findCustomer(db, getUser(context).id);
  const addresses = must(
    await db
      .from("addresses")
      .select("*")
      .eq("customer_id", customer.id)
      .order("is_default", { ascending: false })
      .order("created_at"),
  );
  const { id: _, ...person } = customer;
  return { addresses, person };
}

const name = (message: string) => z.string().trim().min(1, message).max(100);
const saveSchema = addressSchema.extend({
  id: z.union([z.uuid(), z.literal("")]),
  first_name: name("Enter a first name"),
  last_name: name("Enter a surname"),
  phone: optionalPhone,
});

type Result = { ok: boolean; message?: string; errors?: FieldErrors };

export async function action({ request, context }: Route.ActionArgs) {
  const { db } = context.get(sessionContext);
  const customerId = (await findCustomer(db, getUser(context).id)).id;
  const formData = await request.formData();
  const id = String(formData.get("id") ?? "");

  switch (formData.get("intent")) {
    case "delete":
      must({ ...(await db.from("addresses").delete().eq("id", id).eq("customer_id", customerId).select("id")) });
      return data<Result>({ ok: true, message: "Address deleted" });
    case "make-default": {
      // Clear the old default first: the database allows only one.
      await db.from("addresses").update({ is_default: false }).eq("customer_id", customerId);
      await db.from("addresses").update({ is_default: true }).eq("id", id).eq("customer_id", customerId);
      return data<Result>({ ok: true, message: "Default address changed" });
    }
    default: {
      const form = parseForm(saveSchema, formData);
      if (!form.ok) return data<Result>({ ok: false, errors: form.errors }, { status: 400 });
      const { id: addressId, ...address } = form.data;
      if (addressId) {
        must(
          await db
            .from("addresses")
            .update(address)
            .eq("id", addressId)
            .eq("customer_id", customerId)
            .select("id")
            .single(),
        );
      } else {
        const { count } = await db
          .from("addresses")
          .select("id", { count: "exact", head: true })
          .eq("customer_id", customerId);
        must(
          await db
            .from("addresses")
            .insert({ ...address, customer_id: customerId, is_default: !count })
            .select("id")
            .single(),
        );
      }
      return data<Result>({ ok: true, message: "Address saved" });
    }
  }
}

type Address = Route.ComponentProps["loaderData"]["addresses"][number];
type Person = Route.ComponentProps["loaderData"]["person"];

export default function Addresses({ loaderData }: Route.ComponentProps) {
  const { addresses, person } = loaderData;
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-medium">Addresses</h1>
        {editing !== "new" && addresses.length > 0 && (
          <Button variant="outline" onClick={() => setEditing("new")}>
            Add address
          </Button>
        )}
      </div>
      {(editing === "new" || addresses.length === 0) && (
        <AddressForm person={person} onDone={() => setEditing(null)} canCancel={addresses.length > 0} />
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        {addresses.map((address) =>
          editing === address.id ? (
            <li key={address.id} className="sm:col-span-2">
              <AddressForm address={address} onDone={() => setEditing(null)} canCancel />
            </li>
          ) : (
            <AddressCard key={address.id} address={address} onEdit={() => setEditing(address.id)} />
          ),
        )}
      </ul>
    </div>
  );
}

function AddressCard({ address, onEdit }: { address: Address; onEdit: () => void }) {
  const fetcher = useFetcher<Result>();
  useResultToast(fetcher.data);
  return (
    <li className="bg-card flex flex-col rounded-lg border p-5">
      {address.is_default && <p className="text-brand mb-1 text-sm font-bold">Used at checkout</p>}
      <address className="not-italic">
        {address.first_name} {address.last_name}
        {[address.line1, address.line2, address.suburb, address.city, `${address.province}, ${address.postal_code}`]
          .filter(Boolean)
          .map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
      </address>
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <Button variant="outline" size="sm" onClick={onEdit}>
          Edit
        </Button>
        {!address.is_default && (
          <fetcher.Form method="post">
            <input type="hidden" name="id" value={address.id} />
            <SubmitButton fetcher={fetcher} variant="ghost" size="sm" name="intent" value="make-default">
              Use at checkout
            </SubmitButton>
          </fetcher.Form>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="sm">
              Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this address?</AlertDialogTitle>
              <AlertDialogDescription>
                {address.line1} will be removed from your account. Past orders keep their address.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <fetcher.Form method="post">
                <input type="hidden" name="id" value={address.id} />
                <SubmitButton fetcher={fetcher} variant="destructive" name="intent" value="delete" className="w-full">
                  Delete address
                </SubmitButton>
              </fetcher.Form>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </li>
  );
}

type FormProps = {
  address?: Address;
  /** Fills in the name and phone of a new address. */
  person?: Person;
  onDone: () => void;
  canCancel: boolean;
};

function AddressForm({ address, person, onDone, canCancel }: FormProps) {
  const fetcher = useFetcher<Result>();
  const formRef = useRef<HTMLFormElement>(null);
  const { errors, onChange } = useFormErrors(fetcher.data?.errors);
  const who = address ?? person;
  useResultToast(fetcher.data);
  useEffect(() => {
    if (fetcher.data?.ok) onDone();
    if (fetcher.data?.errors) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [fetcher.data, onDone]);
  return (
    <fetcher.Form
      ref={formRef}
      method="post"
      noValidate
      onChange={onChange}
      className="bg-card grid gap-4 rounded-lg border p-5"
    >
      <h2 className="text-lg font-medium">{address ? "Edit address" : "Add an address"}</h2>
      <input type="hidden" name="id" value={address?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="First name"
          name="first_name"
          autoComplete="given-name"
          required
          defaultValue={who?.first_name}
          error={errors.first_name}
        />
        <FormField
          label="Surname"
          name="last_name"
          autoComplete="family-name"
          required
          defaultValue={who?.last_name}
          error={errors.last_name}
        />
      </div>
      <FormField
        label="Phone"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={who?.phone}
        error={errors.phone}
      />
      <FormField
        label="Street address"
        name="line1"
        autoComplete="address-line1"
        required
        defaultValue={address?.line1}
        error={errors.line1}
      />
      <FormField
        label="Complex, unit or building"
        name="line2"
        autoComplete="address-line2"
        defaultValue={address?.line2}
        error={errors.line2}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Suburb"
          name="suburb"
          autoComplete="address-level3"
          required
          defaultValue={address?.suburb}
          error={errors.suburb}
        />
        <FormField
          label="Town or city"
          name="city"
          autoComplete="address-level2"
          required
          defaultValue={address?.city}
          error={errors.city}
        />
      </div>
      <div className="grid grid-cols-[1fr_7rem] gap-4">
        <div className="grid content-start gap-1.5 *:data-[slot=native-select-wrapper]:w-full">
          <Label htmlFor="address-province">Province</Label>
          <NativeSelect
            id="address-province"
            name="province"
            autoComplete="address-level1"
            required
            defaultValue={address?.province ?? ""}
            aria-invalid={Boolean(errors.province)}
            aria-describedby={errors.province ? "address-province-error" : undefined}
            className="w-full"
          >
            <NativeSelectOption value="">Choose</NativeSelectOption>
            {PROVINCES.map((province) => (
              <NativeSelectOption key={province} value={province}>
                {province}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {errors.province && (
            <p id="address-province-error" role="alert" className="text-destructive text-sm">
              {errors.province}
            </p>
          )}
        </div>
        <FormField
          label="Postal code"
          name="postal_code"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={4}
          required
          defaultValue={address?.postal_code}
          error={errors.postal_code}
        />
      </div>
      <div className="flex gap-2">
        <SubmitButton fetcher={fetcher}>Save address</SubmitButton>
        {canCancel && (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </fetcher.Form>
  );
}

function useResultToast(result: Result | undefined) {
  useEffect(() => {
    if (result?.ok && result.message) toast.success(result.message);
  }, [result]);
}
