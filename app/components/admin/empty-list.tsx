import { Inbox, type LucideIcon } from "lucide-react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";

type Props = { title: string; text?: React.ReactNode; icon?: LucideIcon; children?: React.ReactNode };

/** What every admin list shows when there is nothing in it. */
export function EmptyList({ title, text, icon: Icon = Inbox, children }: Props) {
  return (
    <Empty className="bg-card border border-solid">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {text && <EmptyDescription>{text}</EmptyDescription>}
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  );
}
