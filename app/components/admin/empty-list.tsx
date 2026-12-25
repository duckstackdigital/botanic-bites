import { SpotIcon, type SpotName } from "~/components/spot-icon";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";

type Props = { title: string; text?: React.ReactNode; icon?: SpotName; children?: React.ReactNode };

/** What every admin list shows when there is nothing in it. */
export function EmptyList({ title, text, icon = "inbox", children }: Props) {
  return (
    <Empty className="bg-card border border-solid">
      <EmptyHeader>
        <EmptyMedia>
          <SpotIcon name={icon} className="size-16" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {text && <EmptyDescription>{text}</EmptyDescription>}
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  );
}
