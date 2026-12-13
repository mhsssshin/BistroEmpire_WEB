// Bistro Empire — boot. T02: stage + engine + world stub. The SDK boot sequence (ARCHITECTURE §3) lands in T03.
import './style.css';
import { Engine, bindLifecycle } from './core/Engine';
import { Stage } from './core/Stage';
import { World } from './sim/World';
import { drawBlankVenue } from './ui/BlankVenue';

const q = new URLSearchParams(location.search);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = new Stage($('root'), $('frame'), $<HTMLCanvasElement>('stage'));
const world = new World(Number(q.get('seed')) || 1);
const engine = new Engine(
  { raf: (cb) => requestAnimationFrame(cb), now: () => performance.now() },
  {
    beforeFrame: () => { stage.check(); },
    tick: () => world.tick(),
    render: (alpha) => drawBlankVenue(stage.begin('#120d0a'), world, alpha, q.has('debug')),
  },
  q.has('manual'),
);
bindLifecycle(engine, window, document);
engine.start();
