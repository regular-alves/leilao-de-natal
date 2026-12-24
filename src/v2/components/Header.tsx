type Props = {
  /** Given by a screen that moves the focus to the title. */
  titleRef?: React.Ref<HTMLHeadingElement>;
  children?: React.ReactNode;
};

export function Header({ titleRef, children }: Props) {
  return (
    <header className="app-header">
      <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined}>
        Leilão de Natal
      </h1>
      {children}
    </header>
  );
}
