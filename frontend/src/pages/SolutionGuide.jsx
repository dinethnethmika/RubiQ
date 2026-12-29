import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, RotateCcw } from 'lucide-react';
import { colors, faces } from './scan';
import { drawCube } from './drawCube';
import './solution.css';

const ease = t => (1 - Math.cos(Math.PI * t)) / 2;

// A single clock drives both the cube and its progress. Don't race ahead
// when a tab was hidden or a frame took unusually long to render.
function animate(update) {
  let frame;
  let elapsed = 0;
  let last = null;
  function tick(now) {
    if (document.hidden) {
      last = null;
    } else {
      if (last !== null) elapsed += Math.min(90, now - last);
      last = now;
      if (update(elapsed)) return;
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

function playPreview(canvas, solution, bar, reduced, onMove, onEnd) {
  const { moves } = solution;
  const durations = moves.map(move => move.turns === 2 ? 490 : 340);
  let index = 0;
  let start = 350;
  drawCube(canvas, solution, 0);
  return animate(elapsed => {
    if (elapsed < start) return;
    if (index === moves.length) {
      if (elapsed < start + 1100) return;
      onEnd();
      return true;
    }
    if (elapsed >= start + durations[index]) {
      start += durations[index];
      index++;
      onMove(index);
      if (reduced || index === moves.length) drawCube(canvas, solution, index);
    }
    if (index === moves.length) {
      bar.style.transform = 'scaleX(1)';
    } else {
      const fraction = (elapsed - start) / durations[index];
      bar.style.transform = `scaleX(${(index + fraction) / moves.length})`;
      if (!reduced) drawCube(canvas, solution, index, ease(fraction));
    }
  });
}

function playMove(canvas, solution, index, reduced, onEnd) {
  const halfTurn = solution.moves[index].turns === 2;
  const quarter = 1300;
  const pause = 190;
  const duration = reduced ? 0 : halfTurn ? 2 * quarter + pause : quarter;
  drawCube(canvas, solution, index, 0, true);
  return animate(elapsed => {
    const time = elapsed - (reduced ? 450 : 700);
    if (time < 0) return;
    if (time >= duration) {
      onEnd();
      return true;
    }
    const second = time >= quarter + pause;
    const local = second ? time - quarter - pause : Math.min(time, quarter);
    const fraction = (Number(second) + ease(local / quarter)) / (halfTurn ? 2 : 1);
    drawCube(canvas, solution, index, fraction, true);
  });
}

function FaceStrip({ sides }) {
  return (
    <div className="solve-strip" role="group" aria-label="All six faces as the solution progresses">
      {faces.map(name => (
        <div key={name} className="solve-face" role="img"
          aria-label={name + ' ' + sides[name].map(code => colors[code].name).join(', ')}>
          {sides[name].map((code, i) => <i key={i} style={{ background: colors[code].hex }} />)}
        </div>
      ))}
    </div>
  );
}

function Grip({ sides }) {
  const front = colors[sides.Front[4]];
  const top = colors[sides.Top[4]];
  return (
    <div className="solve-grip" aria-label="Hold your cube by the center colors">
      <span><i style={{ background: front.hex }} />{front.name} in front</span>
      <span><i style={{ background: top.hex }} />{top.name} on top</span>
    </div>
  );
}

export default function SolutionGuide({ solution, onHome }) {
  const { moves, states } = solution;
  const total = moves.length;
  const canvas = useRef(null);
  const progress = useRef(null);
  const [phase, setPhase] = useState('preview');
  const [completed, setCompleted] = useState(0);
  const [index, setIndex] = useState(0);
  const preview = phase === 'preview';
  const busy = phase === 'playing';
  const after = phase === 'after';
  const finished = phase === 'finished';
  const move = moves[index];
  const last = index === total - 1;

  useLayoutEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (phase === 'preview') {
      return playPreview(canvas.current, solution, progress.current, reduced,
        setCompleted, () => setPhase('ready'));
    }
    if (phase === 'playing') {
      return playMove(canvas.current, solution, index, reduced, () => setPhase('after'));
    }
    // The guide always starts back at the reviewed cube, even after a replay.
    const ready = phase === 'ready';
    drawCube(canvas.current, solution, ready ? 0 : index + 1, 0, ready);
  }, [phase, index, solution]);

  function restart() {
    setIndex(0);
    setCompleted(0);
    setPhase('preview');
  }

  function back() {
    if (finished) setPhase('after');
    else if (index > 0) setIndex(index - 1);
    else setPhase('ready');
  }

  function advance() {
    if (finished) return restart();
    if (after && last) return setPhase('finished');
    if (after) setIndex(index + 1);
    setPhase('playing');
  }

  const action = finished ? 'Start again' : busy ? 'Turning…' : !after ? 'Show move' : last ? 'Finish' : 'Next';
  const label = preview ? 'Automatic solution preview' : finished ? 'Solved cube' :
    (after ? 'After the move. ' : '') + move.instruction + '. ' + move.detail;

  return (
    <div className="solve-page">
      <header className="solve-header">
        <button className="solve-logo" onClick={onHome} aria-label="Back to home" title="Back to home">
          RUBI<b>Q</b>
        </button>
        {!preview && <Grip sides={states[0].faces} />}
      </header>
      <main className="solve-layout" data-preview-end={preview && completed === total}>
        <div className="solve-scene">
          <canvas ref={canvas} width="1200" height="1200" role="img" aria-label={label} />
        </div>
        {preview ? (
          <section className="solve-summary" data-complete={completed === total}>
            <div className="solve-kicker">Solution preview</div>
            <h1 aria-live="polite">{completed === total ? 'Solved' : 'Solve'} in <strong>{total}</strong> {total === 1 ? 'move' : 'moves'}</h1>
            <div className="solve-track" role="progressbar" aria-label="Solution preview progress"
              aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed}>
              <i ref={progress} />
            </div>
            <FaceStrip sides={states[completed].faces} />
          </section>
        ) : (
          <section className="solve-info">
            <div aria-live="polite" aria-atomic="true">
              <div className="solve-kicker">
                <span>{finished ? 'All moves complete' : `Move ${index + 1} of ${total}`}</span>
                {after && <span className="solve-match">Match this view</span>}
              </div>
              <div className="solve-track" aria-hidden="true">
                <i style={{ width: (index + 1) / total * 100 + '%' }} />
              </div>
              <div className="solve-task">
                <h1>{finished ? 'Cube solved' : move.instruction}</h1>
                <p>{finished ? 'Each side should be one solid color.' : move.detail}</p>
              </div>
            </div>
            <div className="solve-actions">
              {phase === 'ready' ?
                <button onClick={restart}><RotateCcw />Preview</button> :
                <button disabled={busy} onClick={back}><ChevronLeft />Back</button>}
              {(after || busy) && (
                <button className="solve-replay" disabled={busy} onClick={() => setPhase('playing')}>
                  <RotateCcw />Replay
                </button>
              )}
              <button className="solve-main" disabled={busy} onClick={advance}>{action}<ArrowRight /></button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
