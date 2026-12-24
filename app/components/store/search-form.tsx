import { Form } from "react-router";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";

export function SearchForm({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <search className="block w-full max-w-xl">
      <Form method="get" action="/search" className="flex gap-2">
        <Input
          key={defaultValue}
          type="search"
          name="q"
          defaultValue={defaultValue}
          placeholder="Search plants and supplies"
          aria-label="Search the shop"
          enterKeyHint="search"
          className="bg-card h-11"
        />
        <Button type="submit" className="h-11">
          Search
        </Button>
      </Form>
    </search>
  );
}
