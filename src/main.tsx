import { render } from 'preact';
import { useRoute } from './router';
import { Host } from './views/Host';
import { Play } from './views/Play';
import { Screen } from './views/Screen';
import './style.css';

function App() {
  const route = useRoute();
  switch (route.view) {
    case 'host':
      return <Host />;
    case 'play':
      return <Play code={route.code} />;
    case 'screen':
      return <Screen code={route.code} />;
    default:
      return (
        <main class="screen">
          <img class="logo" src="./logo.png" alt="La Schickeria Games" />
          <a class="button" href="#/play">Mitspielen</a>
          <a class="button secondary" href="#/host">Spiel anlegen</a>
          <a class="button secondary" href="#/screen">Big Screen</a>
        </main>
      );
  }
}

render(<App />, document.getElementById('app')!);
