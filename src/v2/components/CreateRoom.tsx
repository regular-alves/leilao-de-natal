"use client";

import { useRouter } from "next/navigation";
import { generateRoomCode } from "../rules/roomCode";
import styles from "./CreateRoom.module.css";

export function CreateRoom() {
  const router = useRouter();

  return (
    <main className={styles.screen}>
      <h1>Leilão de Natal</h1>
      <p>Os convidados dão lances pelo celular.</p>
      <button type="button" className={styles.createButton} onClick={() => router.push(`/v2/host/${generateRoomCode()}`)}>
        Criar leilão
      </button>
    </main>
  );
}
