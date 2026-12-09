import { useEffect, useState } from 'preact/hooks';
import QRCode from 'qrcode';

export function Screen({ code }: { code?: string }) {
  const [qr, setQr] = useState('');
  const joinUrl = code ? `${location.origin}${location.pathname}#/join/${code}` : '';

  useEffect(() => {
    if (joinUrl) QRCode.toDataURL(joinUrl, { margin: 1, width: 480 }).then(setQr);
  }, [joinUrl]);

  return (
    <main class="screen">
      <img class="logo small" src="./logo.jpg" alt="La Schickeria Games" />
      {code ? (
        <>
          {qr && <img class="qr" src={qr} alt={`QR-Code für Spiel ${code}`} width={240} height={240} />}
          <p class="code">{code}</p>
        </>
      ) : (
        <p>Code eingeben, um den Screen zu koppeln.</p>
      )}
    </main>
  );
}
