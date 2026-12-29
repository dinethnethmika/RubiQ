import { useEffect, useRef } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { colors } from './scan';

function Grid({ points, stickers, uncertain }) {
  const canvas = useRef(null);
  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    const size = canvas.current.width;
    const xy = index => points[index].map(value => value * size);
    ctx.clearRect(0, 0, size, size);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const i of [1, 2]) {
      ctx.moveTo(...xy(i));
      ctx.lineTo(...xy(12 + i));
      ctx.moveTo(...xy(4 * i));
      ctx.lineTo(...xy(4 * i + 3));
    }
    ctx.strokeStyle = '#ffffffad';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(...xy(0));
    for (const i of [3, 15, 12]) ctx.lineTo(...xy(i));
    ctx.closePath();
    ctx.strokeStyle = stickers ? '#ffd568' : '#ff7575';
    ctx.lineWidth = 5;
    ctx.stroke();
    stickers?.forEach((code, index) => {
      const next = Math.floor(index / 3) * 4 + index % 3;
      const [x, y] = xy(next);
      const [right, bottom] = xy(next + 5);
      ctx.beginPath();
      const markerX = x + (right - x) * 0.20;
      const markerY = y + (bottom - y) * 0.20;
      const check = uncertain.includes(index);
      ctx.arc(markerX, markerY, check ? 16 : 9, 0, Math.PI * 2);
      ctx.fillStyle = check ? '#151b21' : colors[code].hex;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (check) {
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'white';
        ctx.fillText('?', markerX, markerY + 8);
      }
    });
  }, [points, stickers, uncertain]);

  return <canvas aria-hidden="true" className="tracking-grid" ref={canvas} width={880} height={880} />;
}

export default function TrackingOverlay({ feedback }) {
  if (feedback.saved) {
    return (
      <div className="capture-success" role="status">
        <CheckCircle2 size={38} />
        <strong>{feedback.saved} face captured</strong>
        <p>{feedback.more ? 'Show any remaining center.' : 'Review your six faces'}</p>
      </div>
    );
  }
  if (feedback.grid) {
    return <Grid points={feedback.grid} stickers={feedback.colors} uncertain={feedback.uncertain} />;
  }
  return <div aria-hidden="true" className="search-corners" />;
}
