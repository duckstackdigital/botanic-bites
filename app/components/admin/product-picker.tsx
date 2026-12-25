import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus, X } from "~/components/icons";
import { StoredImage } from "~/components/stored-image";
import { Button } from "~/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "~/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { cn } from "~/lib/utils";

export type PickerItem = { id: string; title: string; image?: string | null; note?: string };

type Props = {
  items: PickerItem[];
  value: string[];
  onChange: (ids: string[]) => void;
  /** What is being picked, in the singular. */
  noun?: string;
  /** Turn on where the order is shown to shoppers. */
  reorder?: boolean;
};

export function ProductPicker({ items, value, onChange, noun = "product", reorder = false }: Props) {
  const [open, setOpen] = useState(false);
  const byId = new Map(items.map((item) => [item.id, item]));
  const selected = value.flatMap((id) => byId.get(id) ?? []);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  const swap = (from: number, to: number) => {
    const next = selected.map((item) => item.id);
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  };

  return (
    <div className="grid grid-cols-1 gap-3">
      {selected.length === 0 ? (
        <p className="text-muted-foreground text-sm">No {noun}s chosen yet.</p>
      ) : (
        <ol className="divide-y">
          {selected.map((item, index) => (
            <li key={item.id} className="flex items-center gap-2 py-2">
              {item.image !== undefined && (
                <StoredImage path={item.image} alt="" sizes="3rem" className="size-12 shrink-0 rounded-md" />
              )}
              {/* Whole names: on a phone the first word is often the same on every row. */}
              <span className="min-w-0 flex-1 break-words">{item.title}</span>
              <div className="flex shrink-0 sm:gap-2">
                {reorder && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={index === 0}
                      aria-label={`Move ${item.title} up`}
                      onClick={() => swap(index, index - 1)}
                    >
                      <ArrowUp aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={index === selected.length - 1}
                      aria-label={`Move ${item.title} down`}
                      onClick={() => swap(index, index + 1)}
                    >
                      <ArrowDown aria-hidden />
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${item.title}`}
                  onClick={() => toggle(item.id)}
                >
                  <X aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button type="button" variant="outline" className="justify-self-start">
            <Plus aria-hidden />
            Choose {noun}s
          </Button>
        </DialogTrigger>
        <DialogContent className="top-4 translate-y-0 gap-3 p-4 sm:top-[10vh]">
          <DialogHeader>
            <DialogTitle>Choose {noun}s</DialogTitle>
            <DialogDescription>{value.length} chosen</DialogDescription>
          </DialogHeader>
          <Command>
            <CommandInput placeholder={`Search ${noun}s`} />
            <CommandList className="max-h-[50svh]">
              <CommandEmpty>Nothing matches that search.</CommandEmpty>
              {items.map((item) => (
                <CommandItem
                  key={item.id}
                  value={`${item.title} ${item.id}`}
                  onSelect={() => toggle(item.id)}
                  className="min-h-11"
                >
                  <Check className={cn(!value.includes(item.id) && "invisible")} aria-hidden />
                  <span className="flex-1">{item.title}</span>
                  {item.note && <span className="text-muted-foreground text-xs">{item.note}</span>}
                  {value.includes(item.id) && <span className="sr-only">chosen</span>}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
          <Button type="button" onClick={() => setOpen(false)}>
            Done
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
