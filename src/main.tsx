import { Component, type ComponentChildren, render } from 'preact';
import { useRoute } from './router';
import { Host } from './views/Host';
import { Play } from './views/Play';
import { Screen } from './views/Screen';
import './style.css';

/** Fängt Darstellungsfehler ab, damit ein Fehler nie den ganzen Bildschirm leer lässt; nach kurzer Zeit wird neu gezeichnet. */
class Guard extends Component<{ children: ComponentChildren }, { err: boolean; n: number }> {
  state = { err: false, n: 0 };
  componentDidCatch(e: unknown) {
    console.error('Anzeige-Fehler', e);
    this.setState({ err: true });
    setTimeout(() => this.setState((s) => ({ err: false, n: s.n + 1 })), 1500);
  }
  render() {
    if (this.state.err) return <main class="screen"><p class="hint">Einen Moment …</p></main>;
    return <div key={this.state.n}>{this.props.children}</div>;
  }
}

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

render(<Guard><App /></Guard>, document.getElementById('app')!);
