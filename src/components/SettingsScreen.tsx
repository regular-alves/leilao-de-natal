import { useEffect, useRef } from "react";

export function SettingsScreen() {
  const titleRef = useRef<HTMLHeadingElement>(null);

  // The screen only mounts when the operator opens it.
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <main>
      <h2 ref={titleRef} tabIndex={-1}>
        Configurações
      </h2>
    </main>
  );
}
