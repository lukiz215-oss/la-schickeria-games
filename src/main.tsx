import { Component, type ComponentChildren, render } from 'preact';
import { lazy, Suspense } from 'preact/compat';
import { useRoute } from './router';
import { Host } from './views/Host';
import { Play } from './views/Play';
import { Screen } from './views/Screen';
import './style.css';

const Saufomat = lazy(() => import('./saufomat/Saufomat').then((m) => ({ default: m.Saufomat })));
const Pfingsten = lazy(() => import('./pfingsten/Pfingsten').then((m) => ({ default: m.Pfingsten })));
const Editor = lazy(() => import('./pfingsten/Editor').then((m) => ({ default: m.Editor })));
const Demo = lazy(() => import('./demo/Demo').then((m) => ({ default: m.Demo })));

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
    case 'demo':
      return <Suspense fallback={<main class="screen"><p class="hint">Demo lädt …</p></main>}><Demo /></Suspense>;
    case 'saufomat':
      return <Suspense fallback={<main class="screen"><p class="hint">Saufomat lädt …</p></main>}><Saufomat /></Suspense>;
    case 'editor':
      return <Suspense fallback={<main class="screen"><p class="hint">Editor lädt …</p></main>}><Editor /></Suspense>;
    case 'pfingsten':
      return <Suspense fallback={<main class="screen"><p class="hint">Gildehausen lädt …</p></main>}><Pfingsten /></Suspense>;
    default:
      return (
        <main class="screen home">
          <img class="logo" src="./logo.png" alt="La Schickeria Games" />
          <div class="home-actions">
            <a class="btn gold" href="#/play">Mitspielen</a>
            <a class="btn grey" href="#/host">Spiel anlegen</a>
            <a class="btn grey" href="#/screen">Big Screen</a>
          </div>
          <a class="demo-teaser" href="#/demo">
            <span class="demo-play">▶</span>
            <span>
              <strong>Demo ansehen</strong>
              <small>So läuft ein Abend: Spiele, Glücksrad, Finale</small>
            </span>
          </a>
          <a class="demo-teaser saufomat-teaser" href="#/saufomat">
            <span class="demo-play">🎅</span>
            <span>
              <strong>Saufomat vom Weihnaxtmann</strong>
              <small>Hebel ziehen, Walze dreht, Anweisung gilt</small>
            </span>
          </a>
          <a class="demo-teaser pfingsten-teaser" href="#/gildehausen">
            <img class="demo-play pf-teaser-wappen" src="./gildehausen-wappen.svg" alt="" />
            <span>
              <strong>Gildehausen</strong>
              <small>Gildefest-Stadtspiel: lauf durch Wildeshausen und sammel Biere</small>
            </span>
          </a>
        </main>
      );
  }
}

render(<Guard><App /></Guard>, document.getElementById('app')!);
