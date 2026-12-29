import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import SolutionGuide from './SolutionGuide';
import { buildSolution } from './solution';
import FaceCapture from './FaceCapture';
import ScanReview from './ScanReview';
import { errorMessage, faces, request } from './scan';
import './scanner.css';

export default function ScannerPage({ onBack }) {
  const [step, setStep] = useState('scan');
  const [face, setFace] = useState('Front');
  const [captures, setCaptures] = useState({});
  const [error, setError] = useState('');
  const [solution, setSolution] = useState(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  function resetScan() {
    setCaptures({});
    setFace('Front');
    setSolution(null);
    setError('');
    setStep('scan');
  }

  function undo() {
    const previous = faces[faces.indexOf(face) - 1];
    const next = { ...captures };
    delete next[previous];
    setCaptures(next);
    setFace(previous);
  }

  async function prepareReview(saved, firstFace) {
    setStep('calibrating');
    setError('');
    try {
      const samples = Object.fromEntries(faces.map(name => [name, saved[name].samples]));
      const result = await request('review', { faces: samples });
      const calibrated = {};
      for (const name of faces) {
        calibrated[name] = { ...saved[name], ...result.faces[name] };
      }
      setCaptures(calibrated);
      setFace(firstFace);
      setStep('review');
    } catch (err) {
      setError(errorMessage(err));
      setStep('retry');
    }
  }

  function capture({ previous, ...reading }) {
    // Until review, the face names are just stable photo slots in capture order.
    const saved = { ...captures, [face]: { ...reading, edits: {} } };
    const next = faces.find(name => !saved[name]);
    for (const [name, updated] of Object.entries(previous)) {
      saved[name] = { ...saved[name], ...updated };
    }
    setCaptures(saved);
    if (next) setFace(next);
    else prepareReview(saved, captures[face] ? face : 'Front');
  }

  function changeFace(name, changes) {
    setError('');
    setCaptures({ ...captures, [name]: { ...captures[name], ...changes } });
    setFace(name);
  }

  function acceptSuggestions(edits) {
    setError('');
    const updated = { ...captures };
    for (const { face, index, color } of edits) {
      const side = updated[face];
      updated[face] = { ...side, edits: { ...side.edits, [index]: color } };
    }
    setCaptures(updated);
    setFace(edits[0].face);
  }

  async function confirm(reviewed) {
    setStep('processing');
    setError('');
    try {
      const result = await request('solve', { faces: reviewed });
      if (typeof result.solution !== 'string') throw new Error('The solver returned an incomplete response.');
      const guide = buildSolution(reviewed, result.solution);
      setSolution(guide);
      setStep(guide.moves.length ? 'solve' : 'solved');
    } catch (err) {
      setError(errorMessage(err));
      setStep('review');
    }
  }

  if (step === 'solve') return <SolutionGuide solution={solution} onHome={onBack} />;

  return (
    <div className="scan-page min-h-screen text-white font-sans">
      <header className="scan-header">
        <div className="scan-row">
          <button onClick={onBack} className="scan-link"><ArrowLeft /> Back to home</button>
          <div className="scan-logo" role="img" aria-label="RubiQ"><i />RUBI<span>Q</span></div>
        </div>
      </header>
      <main className="scan-main">
        {step === 'scan' && (
          <FaceCapture face={face} captures={captures} onCapture={capture}
            onUndo={undo} onReset={resetScan} onCancel={() => setStep('review')} />
        )}
        {step === 'review' && (
          <ScanReview captures={captures} initialFace={face} onChange={changeFace}
            onAccept={acceptSuggestions}
            onRetake={name => { setFace(name); setStep('scan'); }}
            onConfirm={confirm} onReset={resetScan} error={error} />
        )}
        {(step === 'processing' || step === 'calibrating') && (
          <div className="scan-status" role="status">
            <div className="w-12 h-12 border-4 border-neutral-800 border-t-cyan-400 rounded-full animate-spin" />
            <h2>{step === 'calibrating' ? 'Matching colors across all six faces…' : 'Finding your solution…'}</h2>
          </div>
        )}
        {step === 'retry' && (
          <div className="scan-status">
            <p role="alert">{error}</p>
            <button className="scan-button" onClick={() => prepareReview(captures, face)}>Retry review</button>
          </div>
        )}
        {step === 'solved' && (
          <div className="scan-status">
            <CheckCircle2 size={42} className="text-cyan-400" />
            <h2>Your cube is already solved</h2>
            <button className="scan-button" onClick={resetScan}>Scan new cube</button>
            <button className="scan-link" onClick={() => setStep('review')}>Review faces</button>
          </div>
        )}
      </main>
    </div>
  );
}
