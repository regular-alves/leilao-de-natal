import Link from "next/link";
import styles from "./CreateRoom.module.css";
import { Header } from "./Header";

export function InvalidRoom() {
  return (
    <>
      <Header />
      <main className={styles.screen}>
        <p>Código de sala inválido.</p>
        <Link href="/v2">Voltar para o início</Link>
      </main>
    </>
  );
}
