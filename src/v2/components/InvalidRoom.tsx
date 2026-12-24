import Link from "next/link";
import { Header } from "./Header";

export function InvalidRoom() {
  return (
    <>
      <Header />
      <main>
        <p>Código de sala inválido.</p>
        <Link href="/v2">Voltar para o início</Link>
      </main>
    </>
  );
}
