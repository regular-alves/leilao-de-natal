import { QRCodeSVG } from "qrcode.react";

/** Sides in px, with the margin included. */
const LARGE = 280;
const SMALL = 144;

type Props = {
  room: string;
  /** Address of the screen of the guest. */
  address: string;
  /** While stopped, for who is still entering. */
  large: boolean;
};

/** Drawn in the browser: the address is sent to no one. */
export function RoomQrCode({ room, address, large }: Props) {
  return (
    <QRCodeSVG
      value={address}
      size={large ? LARGE : SMALL}
      level="M"
      marginSize={4}
      // Dark on white, whatever the colour of the page, for the cameras to read it.
      fgColor="#14231e"
      bgColor="#ffffff"
      title={`QR code para entrar na sala ${room}`}
    />
  );
}
