import { useEffect, useRef } from "react";
import type { Blocker } from "react-router";
import { Check } from "~/components/icons";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Spinner } from "~/components/ui/spinner";

type Props = {
  dirty: boolean;
  busy?: boolean;
  /** The last save worked. Shown until something changes again. */
  saved?: boolean;
  savedText?: React.ReactNode;
  /** How many fields need fixing. */
  problems?: number;
  /** Why saving has to wait, such as "Waiting for 1 photo". */
  waiting?: string;
  blocker: Blocker;
  children: React.ReactNode;
};

/**
 * The one save area of an editor, kept within thumb reach, plus the leave-without-saving question.
 * The bar never changes height: a button that moves gets tapped by mistake.
 */
export function SaveBar({ dirty, busy, saved, savedText = "Saved", problems = 0, waiting, blocker, children }: Props) {
  return (
    <>
      <div className="bg-background sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex items-center justify-end gap-2 border-t px-4 py-3 sm:mx-0 sm:px-0 md:bottom-0">
        <div role="status" className="text-muted-foreground mr-auto flex min-w-0 items-center gap-1.5 text-sm">
          {busy ? (
            <>
              <Spinner /> Saving
            </>
          ) : waiting ? (
            <>
              <Spinner /> {waiting}
            </>
          ) : problems > 0 ? (
            <span className="text-destructive">{problems} to fix</span>
          ) : dirty ? (
            <span>
              Unsaved<span className="max-sm:hidden"> changes</span>
            </span>
          ) : saved ? (
            <span className="text-success motion-safe:animate-in motion-safe:fade-in flex items-center gap-1.5 motion-safe:duration-200">
              <Check
                className="motion-safe:animate-in motion-safe:zoom-in-50 size-4 motion-safe:duration-200"
                aria-hidden
              />
              {savedText}
            </span>
          ) : null}
        </div>
        {children}
      </div>
      <AlertDialog open={blocker.state === "blocked"} onOpenChange={(open) => !open && blocker.reset?.()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>Your changes on this page will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          {/* The safe choice is the strong one, and the first one on phones. */}
          <AlertDialogFooter className="flex-col sm:flex-row-reverse sm:justify-start">
            <AlertDialogCancel variant="default">Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="outline" onClick={() => blocker.proceed?.()}>
              Leave without saving
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Lists every problem near the top and moves there, so an error far up the page is not missed. */
export function ErrorSummary({ errors }: { errors?: Record<string, string> }) {
  const ref = useRef<HTMLDivElement>(null);
  const messages = [...new Set(Object.values(errors ?? {}))];

  useEffect(() => {
    if (!errors || Object.keys(errors).length === 0) return;
    ref.current?.scrollIntoView({ block: "start" });
    ref.current?.focus({ preventScroll: true });
  }, [errors]);

  if (!messages.length) return null;
  return (
    <Alert ref={ref} variant="destructive" tabIndex={-1} className="scroll-mt-4">
      <AlertTitle>Not saved yet</AlertTitle>
      <AlertDescription>
        <ul>
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
