import { Garland } from "../../../../components/Garland";
import { HostApp } from "../../../../v2/components/HostApp";

export default async function Page({ params }: { params: Promise<{ sala: string }> }) {
  const { sala } = await params;

  return (
    <>
      <Garland />
      <HostApp sala={sala} />
    </>
  );
}
