import { useEffect, useEffectEvent, useRef, useState } from 'react';
import Webcam from 'react-webcam';
import {
  ArrowLeft, CameraOff, Check, RotateCcw, ScanLine, Undo2, Volume2, VolumeX,
} from 'lucide-react';
import { colors, errorMessage, faces, request } from './scan';
import TrackingOverlay from './TrackingOverlay';

const readingsNeeded = 7;
const cameraOptions = { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } };

const centers = ['W', 'R', 'B', 'Y', 'O', 'G'];

function snapshot(video, canvas) {
  // Send the entire visible square. The user can move anywhere in the preview.
  const { videoWidth, videoHeight } = video;
  const side = Math.min(videoWidth, videoHeight);
  canvas.getContext('2d').drawImage(video,
    (videoWidth - side) / 2, (videoHeight - side) / 2, side, side,
    0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.93);
}

function consistent(samples, reference) {
  return samples.every((rgb, index) => {
    const other = reference[index];
    const peak = Math.max(...rgb);
    const baseline = Math.max(...other);
    // Permit exposure drift while requiring agreement on every sticker's color.
    return Math.abs(peak - baseline) < 58 &&
      rgb.every((value, channel) => Math.abs(value / peak - other[channel] / baseline) < 0.105);
  });
}

function bestReading(matches) {
  const best = matches.reduce((a, b) => a.quality > b.quality ? a : b);
  const samples = best.samples.map((rgb, index) => rgb.map((_, channel) => {
    const values = matches.map(frame => frame.samples[index][channel]).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  }));
  const uncertain = [];
  const labels = best.colors.map((initial, index) => {
    const votes = matches.map(frame => frame.colors[index]);
    const count = code => votes.filter(vote => vote === code).length;
    const winner = votes.reduce((a, b) => count(b) > count(a) ? b : a, initial);
    if (best.uncertain.includes(index) || count(winner) !== matches.length) uncertain.push(index);
    return winner;
  });
  return { image: best.photo, samples, colors: labels, uncertain, previous: best.previous };
}

function chime(context) {
  if (!context || context.state !== 'running') return;
  const tone = context.createOscillator();
  const volume = context.createGain();
  const now = context.currentTime;
  tone.frequency.value = 880;
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(0.075, now + 0.01);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  tone.connect(volume).connect(context.destination);
  tone.start(now);
  tone.stop(now + 0.23);
}

function Camera({ face, captures, onCapture, active, setFeedback }) {
  const next = captures[face] ? null : faces[faces.indexOf(face) + 1];
  const audio = useRef(null);
  const [muted, setMuted] = useState(() => sessionStorage.getItem('cubeScanMuted') === 'true');
  const webcam = useRef(null);
  const [cameraError, setCameraError] = useState(false);
  const turning = Boolean(active.more);
  const captured = useEffectEvent(onCapture);
  const notify = useEffectEvent(() => {
    if (!muted) chime(audio.current);
  });

  useEffect(() => {
    if (!window.AudioContext) return;
    const context = new AudioContext();
    audio.current = context;
    return () => { context.close(); };
  }, []);

  useEffect(() => {
    if (cameraError) return;
    if (turning) {
      const pause = setTimeout(() => setFeedback({}), 1100);
      return () => clearTimeout(pause);
    }
    const controller = new AbortController();
    const { signal } = controller;
    const previous = {};
    for (const [name, saved] of Object.entries(captures)) {
      if (name !== face) previous[name] = saved.samples;
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 480;
    // Count seven consistent observations in a rolling window of ten frames.
    // A missed detection from a small shake only consumes one slot.
    let readings = [];
    let lastGoodTime = 0;
    let timer;
    let lastTime = -1;

    function reset(message) {
      readings = [];
      setFeedback({ face, message, count: 0 });
    }

    async function read() {
      const video = webcam.current?.video;
      if (signal.aborted) return;
      if (document.hidden || !video?.videoWidth || video.readyState < 2 || video.currentTime === lastTime) {
        reset('Waiting for a live camera image…');
        timer = setTimeout(read, 450);
        return;
      }
      lastTime = video.currentTime;
      try {
        const frameTime = performance.now();
        const image = snapshot(video, canvas);
        const data = await request('scan', { image, previous, track: true }, signal);
        if (signal.aborted) return;
        if (document.hidden || data.duplicate) {
          const center = captures[data.duplicateFace]?.colors[4];
          reset(center ? colors[center].name + ' already saved. Show a different center.' :
            'Waiting for a live camera image…');
        } else {
          // A slow server response shouldn't count as a break in tracking.
          if (frameTime - lastGoodTime > 1050) readings = [];
          readings.push(data.valid ? data : null);
          if (readings.length > 10) readings.shift();
          const recent = readings.filter(Boolean);
          const latest = recent.at(-1);
          const matches = recent.filter(frame => consistent(frame.samples, latest.samples));
          if (data.valid) lastGoodTime = performance.now();
          if (data.valid && matches.length >= readingsNeeded) {
            const reading = bestReading(matches);
            setFeedback({ face: next || face, saved: colors[reading.colors[4]].name,
              more: Boolean(next), count: readingsNeeded, message: 'Capture complete' });
            notify();
            if (next) captured(reading);
            else timer = setTimeout(() => captured(reading), 850);
            return;
          }
          setFeedback({
            face, count: matches.length, grid: data.grid, colors: data.colors, uncertain: data.uncertain,
            message: data.valid ? 'Checking all nine colors…' : data.message,
          });
        }
      } catch (error) {
        if (signal.aborted) return;
        reset(errorMessage(error));
        timer = setTimeout(read, 1800);
        return;
      }
      timer = setTimeout(read, 165);
    }

    timer = setTimeout(read, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cameraError, captures, face, next, turning, setFeedback]);

  const progress = (active.count || 0) / readingsNeeded;
  return (
    <section className="camera-panel">
      {cameraError ? (
        <div className="camera-view camera-error">
          <CameraOff size={34} />
          <strong>Camera unavailable</strong>
          <p>Allow camera access in your browser and close other apps using the camera.</p>
          <button className="scan-button" onClick={() => setCameraError(false)}>Try again</button>
        </div>
      ) : (
        <>
          <div className="camera-view">
            <Webcam ref={webcam} audio={false} videoConstraints={cameraOptions}
              onUserMediaError={() => setCameraError(true)} className="camera-feed" />
            <TrackingOverlay feedback={active} />
            {window.AudioContext && (
              <button className="chime-toggle" aria-label={muted ? 'Enable capture sound' : 'Mute capture sound'}
                onClick={() => {
                  if (muted) audio.current?.resume();
                  sessionStorage.setItem('cubeScanMuted', String(!muted));
                  setMuted(!muted);
                }}>
                {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
            )}
          </div>
          <div className="reading-track" role="progressbar" aria-label="Stable readings"
            aria-valuenow={active.count || 0} aria-valuemin={0} aria-valuemax={readingsNeeded}>
            <div style={{ width: progress * 100 + '%' }} />
          </div>
          <div role="status" className="camera-message"
            data-phase={active.saved ? 'saved' : active.colors ? 'checking' : active.grid ? 'adjust' : 'search'}>
            <ScanLine size={19} />
            {active.message || 'Looking for the cube anywhere in the preview.'}
          </div>
        </>
      )}
    </section>
  );
}

export default function FaceCapture({ face, captures, onCapture, onUndo, onReset, onCancel }) {
  const [feedback, setFeedback] = useState({});
  const active = feedback.face === face ? feedback : {};
  const retake = captures[face];
  const saved = Object.values(captures);
  const byCenter = Object.fromEntries(saved.map(side => [side.colors[4], side]));
  const missing = centers.filter(code => !byCenter[code]);
  const current = retake?.colors[4] || active.colors?.[4];
  const target = retake?.colors[4] || (missing.length === 1 && missing[0]);
  return (
    <div className="scan-layout">
      <div className="scan-heading">
        <p className="scan-label">{retake ? 'Rescan' : 'Automatic scan'}</p>
        <h1>{target ? 'Show the ' + colors[target].name.toLowerCase() + ' center' : 'Scan in any order'}</h1>
        <div className="scan-direction">
          <ScanLine />
          <p>{target ? 'Keep all nine stickers visible. Any rotation is fine.' :
            'Show any unsaved face. We’ll line up the six faces automatically.'}</p>
        </div>
      </div>
      <Camera face={face} captures={captures} onCapture={onCapture} active={active} setFeedback={setFeedback} />
      <section className="scan-progress">
        <div className="scan-row">
          <h2>Face previews</h2>
          <span className="scan-count">{saved.length} / 6</span>
        </div>
        <div className="face-previews">
          {centers.map(code => (
            <div key={code} className={current === code ? 'current-face' : ''}>
              <div className="sticker-grid">
                {Array.from({ length: 9 }, (_, i) => (
                  <span key={i} style={{ background: colors[i === 4 ? code : byCenter[code]?.colors[i]]?.hex }}>
                    {byCenter[code]?.uncertain?.includes(i) && <b>?</b>}
                  </span>
                ))}
              </div>
              <span>{byCenter[code] && <Check size={14} />} {colors[code].name}</span>
            </div>
          ))}
        </div>
        <p className="scan-note" role="status">
          {retake ? 'Your previous scan is saved until a new face is captured.' :
            'Turn the whole cube without twisting any layers.'}
        </p>
        <div className="scan-row scan-actions">
          {retake ? (
            <button className="scan-button" onClick={onCancel}><ArrowLeft /> Back to review</button>
          ) : (
            <>
              <button className="scan-button" disabled={!saved.length} onClick={onUndo}><Undo2 /> Undo last</button>
              <button className="scan-link" disabled={!saved.length} onClick={onReset}><RotateCcw /> Start over</button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
