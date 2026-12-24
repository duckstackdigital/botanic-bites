/** Narrow centred column shared by the sign-in, register and reset pages. */
export function AuthPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="container-page max-w-md py-10 lg:py-16">
      <h1 className="text-3xl font-medium">{title}</h1>
      {intro && <p className="text-muted-foreground mt-2">{intro}</p>}
      <div className="mt-8 grid gap-5">{children}</div>
    </div>
  );
}
