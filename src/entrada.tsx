import { Component, lazy, Suspense, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './base.css';
import { abrirDeNovo, useRota } from './util';

const Loja = lazy(() => import('./loja/Loja'));
const Painel = lazy(() => import('./painel/Painel'));

/** Nunca uma tela branca. Aba aberta antes de uma atualização pede arquivos que já não existem: a página abre de novo sozinha, uma vez. */
class Segura extends Component<{ children: ReactNode }, { quebrou: boolean }> {
  state = { quebrou: false };
  static getDerivedStateFromError() { return { quebrou: true }; }
  componentDidCatch() { abrirDeNovo(); }
  render() { return this.state.quebrou ? <main className="nao-abriu"><h1>A página não abriu</h1><button type="button" onClick={() => window.location.reload()}>Abrir de novo</button><a href={window.location.pathname.startsWith('/painel') ? '/painel' : '/'}>Voltar ao início</a></main> : this.props.children; }
}
function App() {
  const rota = useRota();
  return <Suspense fallback={null}>{/^\/painel(\/|$)/.test(rota) ? <Painel /> : <Loja />}</Suspense>;
}
createRoot(document.getElementById('raiz')!).render(<Segura><App /></Segura>);
