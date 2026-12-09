export function Play({ code }: { code?: string }) {
  return (
    <main class="screen">
      <img class="logo small" src="./logo.jpg" alt="La Schickeria Games" />
      <h1>Mitspielen</h1>
      <p>{code ? `Spiel ${code}` : 'Code eingeben'}</p>
    </main>
  );
}
