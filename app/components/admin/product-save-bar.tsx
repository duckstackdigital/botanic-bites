import type { Blocker } from "react-router";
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
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";

/** The one save area of an editor, kept within thumb reach, plus the leave-without-saving question. */
export function SaveBar({ dirty, blocker, children }: { dirty: boolean; blocker: Blocker; children: React.ReactNode }) {
  return (
    <>
      <div className="bg-background sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t px-4 py-3 sm:mx-0 sm:px-0 md:bottom-0">
        <p className="text-muted-foreground mr-auto text-sm" role="status">
          {dirty ? "Unsaved changes" : ""}
        </p>
        {children}
      </div>
      <AlertDialog open={blocker.state === "blocked"} onOpenChange={(open) => !open && blocker.reset?.()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>Your changes on this page will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={() => blocker.proceed?.()}>Leave page</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Lists every problem near the top, so an error far down the page is not missed. */
export function ErrorSummary({ errors }: { errors?: Record<string, string> }) {
  const messages = [...new Set(Object.values(errors ?? {}))];
  if (!messages.length) return null;
  return (
    <Alert variant="destructive">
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
