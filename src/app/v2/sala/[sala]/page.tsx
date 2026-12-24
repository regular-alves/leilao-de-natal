import { Garland } from "../../../../components/Garland";
import { GuestApp } from "../../../../v2/components/GuestApp";

export default async function Page({ params }: { params: Promise<{ sala: string }> }) {
  const { sala } = await params;

  return (
    <>
      <Garland />
      <GuestApp sala={sala} />
    </>
  );
}
