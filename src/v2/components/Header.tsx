export function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="app-header">
      <h1>Leilão de Natal</h1>
      {children}
    </header>
  );
}
