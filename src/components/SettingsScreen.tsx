import {
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { formatBRL } from "../format/format";
import {
  type BidValueError,
  MAX_BID_VALUE,
  parseBidValue,
  parseTotalSeconds,
  type Settings,
} from "../settings/settings";
import styles from "./SettingsScreen.module.css";

const BID_VALUE_MESSAGES: Record<BidValueError, string> = {
  notInteger: "Digite um número inteiro, só com algarismos.",
  zero: "O valor precisa ser maior que zero.",
  tooHigh: `O valor máximo é ${formatBRL(MAX_BID_VALUE)}.`,
  duplicate: "Esse valor já está na lista.",
};

const INVALID_TIME_MESSAGE = "Informe um tempo de 1 segundo a 99 minutos e 59 segundos.";

type Props = {
  settings: Settings;
  ended: boolean;
  onAddBidValue: (value: number) => void;
  onRemoveBidValue: (value: number) => void;
  onSetTotal: (seconds: number) => void;
  onRefuseTotal: () => void;
};

export function SettingsScreen({
  settings,
  ended,
  onAddBidValue,
  onRemoveBidValue,
  onSetTotal,
  onRefuseTotal,
}: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  // The screen only mounts when the operator opens it.
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <main className={styles.screen}>
      <h2 ref={titleRef} className={styles.title} tabIndex={-1}>
        Configurações
      </h2>
      <BidValues
        bidValues={settings.bidValues}
        onAdd={onAddBidValue}
        onRemove={onRemoveBidValue}
      />
      <TotalTime
        totalSeconds={settings.totalSeconds}
        ended={ended}
        onChange={onSetTotal}
        onRefuse={onRefuseTotal}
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
  const errorId = useId();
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
    <section className={styles.panel}>
      <div className={styles.heading}>
        <h3 id={titleId}>Valores de lance</h3>
        <p>Cada valor vira um botão na tela do leilão.</p>
      </div>
      <ul className={styles.values} aria-labelledby={titleId}>
        {bidValues.map((value) => (
          <li key={value} className={styles.value}>
            {formatBRL(value)}
            <button
              type="button"
              className={styles.remove}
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
      <p id={lastValueNoteId} className={styles.note}>{onlyOne && "Mantenha pelo menos um valor."}</p>
      <form className={styles.addForm} onSubmit={add}>
        <label className={`${styles.field} ${styles.newValue}`}>
          Novo valor (R$)
          <input
            ref={inputRef}
            type="text"
            className={styles.input}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ex.: 200"
            aria-invalid={error !== null}
            aria-describedby={errorId}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <button type="submit" className={styles.addButton}>Adicionar valor</button>
      </form>
      <p id={errorId} role="alert" className={styles.error}>{error && BID_VALUE_MESSAGES[error]}</p>
    </section>
  );
}

type TotalTimeProps = {
  totalSeconds: number;
  ended: boolean;
  onChange: (seconds: number) => void;
  onRefuse: () => void;
};

/** Keeps the focus in the field when the operator presses a label, so the pair is not left. */
function keepFocus(event: MouseEvent<HTMLLabelElement>) {
  if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
}

function TotalTime({ totalSeconds, ended, onChange, onRefuse }: TotalTimeProps) {
  // Null while nothing was typed: the fields then show the saved time.
  const [draft, setDraft] = useState<{ minutes: string; seconds: string } | null>(null);
  const [invalid, setInvalid] = useState(false);
  const errorId = useId();
  const shown = draft ?? {
    minutes: String(Math.floor(totalSeconds / 60)),
    seconds: String(totalSeconds % 60),
  };

  function apply() {
    if (!draft) return;
    const parsed = parseTotalSeconds(draft.minutes, draft.seconds);
    if (parsed.ok) onChange(parsed.value);
    else onRefuse();
    setInvalid(!parsed.ok);
    setDraft(null);
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) apply();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") apply();
  }

  const field = (name: "minutes" | "seconds", label: string) => (
    <label className={`${styles.field} ${styles.timeField}`} onMouseDown={keepFocus}>
      {label}
      <input
        type="text"
        className={`${styles.input} ${styles.timeInput}`}
        inputMode="numeric"
        autoComplete="off"
        value={shown[name]}
        aria-describedby={errorId}
        onChange={(event) => setDraft({ ...shown, [name]: event.target.value })}
        onKeyDown={handleKeyDown}
      />
    </label>
  );

  return (
    <section className={styles.panel}>
      <div className={styles.heading}>
        <h3>Tempo do temporizador</h3>
        <p>
          {ended
            ? "O novo tempo vale depois de resetar o leilão."
            : "Mudar o tempo reinicia a contagem."}
        </p>
      </div>
      <div className={styles.timeFields} onBlur={handleBlur}>
        {field("minutes", "Minutos")}
        {field("seconds", "Segundos")}
      </div>
      <p id={errorId} role="alert" className={styles.error}>{invalid && INVALID_TIME_MESSAGE}</p>
    </section>
  );
}
