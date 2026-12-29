import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Camera, Check, CircleAlert, RotateCcw, RotateCw } from 'lucide-react';
import { colors, errorMessage, faces, request } from './scan';

const clockwise = [6, 3, 0, 7, 4, 1, 8, 5, 2];

function rotate(side, turns) {
  for (let i = 0; i < turns; i++) side = clockwise.map(index => side[index]);
  return side;
}

function reviewData(captures) {
  const sides = {};
  const reviewed = {};
  const alternatives = [];
  for (const face of faces) {
    const capture = captures[face];
    sides[face] = capture.colors.map((color, index) => ({
      index,
      color: capture.edits[index] || color,
      uncertain: !capture.edits[index] && capture.uncertain.includes(index),
      alternative: !capture.edits[index] && capture.alternatives[index],
    }));
    reviewed[face] = sides[face].map(cell => cell.color);
    sides[face].forEach((cell, index) => {
      if (cell.alternative) alternatives.push({ face, index, color: cell.alternative });
    });
  }
  return { sides, payload: { faces: reviewed, alternatives, auto_align: true } };
}

// Ask only about a physical difference between the remaining valid layouts.
function OrientationCheck({ layouts, sides, onChoose }) {
  const first = layouts[0];
  const center = (position, view = first) => colors[sides[view[position].source][4].color];
  const differs = pos => layouts.some(view => view[pos].source !== first[pos].source);
  const position = ['Back', 'Right', 'Bottom', 'Left'].find(differs);
  const opposite = { Back: 'Front', Bottom: 'Top', Left: 'Right' };
  const choices = new Map();
  let prompt;
  if (opposite[position]) {
    prompt = 'Which center is opposite ' + center(opposite[position]).name.toLowerCase() + '?';
  } else {
    const face = position === 'Right' ? 'Front' :
      faces.find(pos => layouts.some(view => view[pos].turns !== first[pos].turns));
    const above = { Top: 'Back', Bottom: 'Front' }[face] || 'Top';
    prompt = `Hold ${center(face).name.toLowerCase()} in front and ${center(above).name.toLowerCase()} on top. Which view matches?`;
    for (const view of layouts) {
      const { source, turns } = view[face];
      const right = position === 'Right' ? center('Right', view) : null;
      const key = turns + '-' + (right?.name || '');
      if (!choices.has(key)) choices.set(key, { grid: rotate(sides[source], turns), right, matches: [] });
      choices.get(key).matches.push(view);
    }
  }
  if (!choices.size || choices.size > 4) {
    // Limit a single question to a handful of choices.
    choices.clear();
    if (position === 'Right') prompt = 'Hold white in front and ' + center('Top').name.toLowerCase() +
      ' on top. Which center is on the right?';
    for (const view of layouts) {
      const color = center(position, view);
      if (!choices.has(color.name)) choices.set(color.name, { right: color, matches: [] });
      choices.get(color.name).matches.push(view);
    }
  }
  return (
    <section className="orientation-check" aria-label="Check orientation">
      <p role="status">{prompt}</p>
      <div className="scan-row">
        {[...choices.entries()].map(([key, { grid, right, matches }]) => (
          <button key={key} className="scan-button" onClick={() => onChoose(matches)}>
            {grid && <span className="sticker-grid" role="img"
              aria-label={grid.map(cell => colors[cell.color].name).join(', ')}>
              {grid.map((cell, i) => <span key={i} style={{ background: colors[cell.color].hex }} />)}
            </span>}
            {right && <span><i style={{ background: right.hex }} />{right.name}{grid && ' on right'}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

const positions = ['top left', 'top middle', 'top right', 'middle left', 'center', 'middle right',
  'bottom left', 'bottom middle', 'bottom right'];

export default function ScanReview({ captures, initialFace, onChange, onRetake, onAccept, onConfirm, onReset, error }) {
  const [face, setFace] = useState(initialFace);
  const [selected, setSelected] = useState(null);
  const [viewTurns, setViewTurns] = useState(0);
  const [check, setCheck] = useState(null);
  const [retry, setRetry] = useState(0);
  const capture = captures[face];
  const { sides, payload } = useMemo(() => reviewData(captures), [captures]);
  const reviewed = payload.faces;
  const validation = check?.payload === payload ? check.result : null;
  const suggestions = validation?.suggestions || [];
  const options = validation?.layouts || [];
  const layout = options.length === 1 ? options[0] : null;
  // Keep edits, photos, uncertainty and rescan targets tied to the original
  // photo. Only the displayed grids and the solver input use cube coordinates.
  const entries = faces.map(position => {
    const { source, turns } = layout?.[position] || { source: position, turns: 0 };
    const name = layout ? position : colors[reviewed[source][4]].name;
    return { name, source, turns, cells: rotate(sides[source], turns) };
  });
  const active = entries.find(entry => entry.source === face);
  const editor = rotate(active.cells, viewTurns);

  function selectFace(source) {
    setFace(source);
    setSelected(null);
    setViewTurns(0);
  }

  function choose(matches) {
    setCheck({ payload, result: { ...validation, layouts: matches, chosen: true } });
    selectFace(matches[0].Front.source);
  }

  useEffect(() => {
    const controller = new AbortController();
    request('validate', payload, controller.signal).then(result => {
      if (result.valid && !result.layouts?.length) {
        throw new Error('Restart the backend to enable automatic face alignment, then retry.');
      }
      if (!controller.signal.aborted) setCheck({ payload, result });
    }).catch(err => {
      if (!controller.signal.aborted) setCheck({ payload, result: { failure: errorMessage(err) } });
    });
    return () => controller.abort();
  }, [payload, retry]);

  const all = Object.values(reviewed).flat();
  const counts = Object.keys(colors).map(code => [code, all.filter(color => color === code).length]);
  const uncertain = Object.values(sides).flat().some(cell => cell.uncertain);
  function applySuggestions() {
    onAccept(suggestions);
    selectFace(suggestions[0].face);
  }

  function edit(color) {
    onChange(face, { edits: { ...capture.edits, [selected]: color } });
    setSelected(null);
    setViewTurns(0);
  }

  return (
    <div className="scan-review">
      <div className="scan-heading">
        <p className="scan-label">Review scan</p>
        <h1>Do all six faces match your cube?</h1>
        <p className="scan-note">Select a face to compare it with the photo, correct a sticker or scan it again.</p>
      </div>
      {error && <div role="alert" className="scan-alert">{error}</div>}
      {options.length > 1 && <OrientationCheck layouts={options} sides={sides} onChoose={choose} />}
      {validation?.chosen && <button className="scan-link" onClick={() => {
        setCheck(null);
        setRetry(value => value + 1);
      }}>Change orientation</button>}
      <div className="review-layout">
        <section className="review-map">
          <div className="review-faces">
            {entries.map(({ name, source, cells }) => (
              <button key={source} onClick={() => selectFace(source)}
                aria-pressed={source === face} aria-label={'Review ' + name}>
                <div className="sticker-grid">
                  {cells.map(({ color, uncertain }, i) => (
                    <span key={i} style={{ background: colors[color].hex }}>{uncertain && <b>?</b>}</span>
                  ))}
                </div>
                {name}
              </button>
            ))}
          </div>
          <div className="color-totals">
            {counts.map(([code, count]) => (
              <span key={code} className={count !== 9 ? 'count-warning' : ''} aria-label={colors[code].name + ' ' + count}>
                <i style={{ background: colors[code].hex }} /> {count}
              </span>
            ))}
          </div>
          {uncertain && <p className="scan-note">Check the stickers marked with a question mark under good light.</p>}
        </section>

        <section className="face-editor">
          <div className="scan-row">
            <h2>{active.name} face</h2>
            <button className="scan-link" onClick={() => onRetake(face)}><Camera /> Rescan face</button>
          </div>
          <div className="compare-face">
            <div>
              <img src={capture.image} alt={active.name + ' capture'}
                style={{ transform: 'rotate(' + (active.turns + viewTurns) * 90 + 'deg)' }} />
              <p>{active.turns ? 'Auto-aligned photo' : 'Camera'}</p>
            </div>
            <div>
              <div className="sticker-grid">
                {editor.map(({ index, color, uncertain }, i) => (
                  <button key={index} onClick={() => setSelected(index)} aria-pressed={selected === index}
                    aria-label={active.name + ' sticker ' + (i + 1) + ', ' + colors[color].name}
                    style={{ background: colors[color].hex }}>
                    {selected === index ? <Check /> : uncertain && <b>?</b>}
                  </button>
                ))}
              </div>
              <p>Reviewed colors</p>
            </div>
          </div>
          <div className="scan-row">
            <p className="scan-note">{selected === null ? 'Tap a sticker to edit' : 'Choose its color'}</p>
            <button className="scan-link" onClick={() => {
              setViewTurns((viewTurns + 1) % 4);
              setSelected(null);
            }}><RotateCw /> Rotate view</button>
          </div>
          <div className="color-picker">
            {Object.entries(colors).map(([code, { name, hex }]) => (
              <button key={code} disabled={selected === null} title={name} aria-label={'Set to ' + name}
                onClick={() => edit(code)} style={{ background: hex }} />
            ))}
          </div>
        </section>
      </div>
      {!validation && <p role="status" className="scan-note">Checking the cube…</p>}
      {validation && !validation.valid && (
        <div role="alert" className="scan-alert review-check">
          <div>
            <p><CircleAlert size={18} /> {validation.failure || validation.message}</p>
            {suggestions.map(({ face, index, color }) => (
              <p key={face + index}>
                {colors[reviewed[face][4]].name}, {positions[face === active.source
                  ? editor.findIndex(cell => cell.index === index) : index]} · {colors[reviewed[face][index]].name} → {colors[color].name}
              </p>
            ))}
          </div>
          {suggestions.length > 0 && (
            <button className="scan-button" onClick={applySuggestions}>Apply suggested changes</button>
          )}
          {validation.failure && <button className="scan-button" onClick={() => {
            setCheck(null);
            setRetry(value => value + 1);
          }}>Retry check</button>}
        </div>
      )}
      <div className="review-footer">
        <button className="scan-link" onClick={onReset}><RotateCcw /> Start over</button>
        {layout && entries.some(entry => entry.cells.some(cell => cell.color !== entry.cells[4].color)) &&
          <p className="scan-note">Hold {colors[reviewed[layout.Front.source][4]].name.toLowerCase()} in front
          {' '}and {colors[reviewed[layout.Top.source][4]].name.toLowerCase()} on top.</p>}
        <button className="scan-button primary" disabled={!layout} onClick={() =>
          onConfirm(Object.fromEntries(entries.map(({ name, cells }) => [name, cells.map(cell => cell.color)])))}>
          Confirm &amp; solve <ArrowRight />
        </button>
      </div>
    </div>
  );
}
