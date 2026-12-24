import { AuctionApp } from "../components/AuctionApp";
import { Garland } from "../components/Garland";

export default function Home() {
  return (
    <>
      <Garland />
      <header className="app-header">
        <h1>Leilão de Natal</h1>
      </header>
      <AuctionApp />
    </>
  );
}
