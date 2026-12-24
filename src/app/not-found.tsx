import type { Metadata } from "next";
import Link from "next/link";
import { Garland } from "../components/Garland";
import styles from "./not-found.module.css";

export const metadata: Metadata = {
  title: "Página não encontrada",
};

export default function NotFound() {
  return (
    <>
      <Garland />
      <main className={styles.screen}>
        <h1 className={styles.title}>Página não encontrada</h1>
        <Link className={styles.link} href="/">
          Ir para o leilão
        </Link>
      </main>
    </>
  );
}
