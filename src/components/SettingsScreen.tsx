import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { formatBRL } from "../format/format";
import {
  type BidValueError,
  MAX_BID_VALUE,
  parseBidValue,
  type Settings,
} from "../settings/settings";

const BID_VALUE_MESSAGES: Record<BidValueError, string> = {
  notInteger: "Digite um número inteiro, só com algarismos.",
  zero: "O valor precisa ser maior que zero.",
  tooHigh: `O valor máximo é ${formatBRL(MAX_BID_VALUE)}.`,
  duplicate: "Esse valor já está na lista.",
};

type Props = {
  settings: Settings;
  onAddBidValue: (value: number) => void;
  onRemoveBidValue: (value: number) => void;
};

export function SettingsScreen({ settings, onAddBidValue, onRemoveBidValue }: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  // The screen only mounts when the operator opens it.
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <main>
      <h2 ref={titleRef} tabIndex={-1}>
        Configurações
      </h2>
      <BidValues
        bidValues={settings.bidValues}
        onAdd={onAddBidValue}
        onRemove={onRemoveBidValue}
      />
    </main>
  );
}

type BidValuesProps = {
  bidValues: number[];
  onAdd: (value: number) => void;
  onRemove: (value: number) => void;
};

function BidValues({ bidValues, onAdd, onRemove }: BidValuesProps) {
  const titleId = useId();
  const lastValueNoteId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<BidValueError | null>(null);
  const onlyOne = bidValues.length === 1;

  function add(event: FormEvent) {
    event.preventDefault();
    const parsed = parseBidValue(text, bidValues);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    onAdd(parsed.value);
    setText("");
    setError(null);
  }

  function remove(value: number) {
    onRemove(value);
    setError(null);
    inputRef.current?.focus();
  }

  return (
    <section>
      <div>
        <h3 id={titleId}>Valores de lance</h3>
        <p>Cada valor vira um botão na tela do leilão.</p>
      </div>
      <ul aria-labelledby={titleId}>
        {bidValues.map((value) => (
          <li key={value}>
            {formatBRL(value)}
            <button
              type="button"
              aria-label={`Remover ${formatBRL(value)}`}
              aria-describedby={onlyOne ? lastValueNoteId : undefined}
              disabled={onlyOne}
              onClick={() => remove(value)}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M3 3l10 10M13 3L3 13"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      <p id={lastValueNoteId}>{onlyOne && "Mantenha pelo menos um valor."}</p>
      <form onSubmit={add}>
        <label>
          Novo valor (R$)
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ex.: 200"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <button type="submit">Adicionar valor</button>
      </form>
      <p role="alert">{error && BID_VALUE_MESSAGES[error]}</p>
    </section>
  );
}
