"use client";

import { useRouter } from "next/navigation";
import { generateRoomCode } from "../rules/roomCode";

export function CreateRoom() {
  const router = useRouter();

  return (
    <main>
      <h1>Leilão de Natal</h1>
      <p>Os convidados dão lances pelo celular.</p>
      <button type="button" onClick={() => router.push(`/v2/host/${generateRoomCode()}`)}>
        Criar leilão
      </button>
    </main>
  );
}
